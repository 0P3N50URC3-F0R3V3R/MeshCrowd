using System.Diagnostics;
using System.Reflection;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using MeshCrowd.Updates;

namespace MeshCrowd.Client;

// Update check, prompt and install for the C# client. Core logic is shared with the Launcher and updater (Updater/Shared).
public sealed class UpdateGlue : IDisposable
{
    private const string Repo = "0P3N50URC3-F0R3V3R/MeshCrowd";

    private sealed class ConfigState(AppConfig cfg) : IUpdateState
    {
        public bool Enabled { get { lock (cfg) return cfg.GetBool("updateChecks", true); } set { lock (cfg) { cfg.Set("updateChecks", value); cfg.Save(); } } }
        public string? InstalledSha256 { get { lock (cfg) return cfg.GetString("updateInstalledSha256"); } set { lock (cfg) { cfg.Set("updateInstalledSha256", value); cfg.Save(); } } }
        public string? InstalledAt { get { lock (cfg) return cfg.GetString("updateInstalledAt"); } set { lock (cfg) { cfg.Set("updateInstalledAt", value); cfg.Save(); } } }
        public long LastCheck { get { lock (cfg) return cfg.Data["updateLastCheck"] is JsonValue v && v.TryGetValue<long>(out var l) ? l : 0; } set { lock (cfg) { cfg.Set("updateLastCheck", value); cfg.Save(); } } }
        public IgnoredUpdate? Ignored
        {
            get { lock (cfg) return cfg.Data["updateIgnored"] is JsonObject o && o["version"] is JsonValue v ? new IgnoredUpdate(v.GetValue<string>(), o["sha256"] is JsonValue s ? s.GetValue<string>() : null) : null; }
            set { lock (cfg) { cfg.Set("updateIgnored", value == null ? null : new JsonObject { ["version"] = value.Version, ["sha256"] = value.Sha256 }); cfg.Save(); } }
        }
    }

    private readonly MainForm _form;
    private readonly AppConfig _cfg;
    private readonly ConfigState _state;
    private readonly UpdateService _service;
    private readonly string _version;
    private readonly string _installDir = Path.GetDirectoryName(Environment.ProcessPath)!;
    private readonly HttpClient _http = new();
    private Candidate? _last;
    private Candidate? _pending;
    private bool _callActive;
    private bool _updating;

    public UpdateGlue(MainForm form, AppConfig cfg)
    {
        _form = form; _cfg = cfg; _state = new ConfigState(cfg);
        var v = typeof(UpdateGlue).Assembly.GetName().Version!;
        _version = $"{v.Major}.{v.Minor}";
        var api = Environment.GetEnvironmentVariable("MESHCROWD_UPDATE_API");
        var first = int.TryParse(Environment.GetEnvironmentVariable("MESHCROWD_UPDATE_FIRST_DELAY_MS"), out var ms) && ms > 0 ? TimeSpan.FromMilliseconds(ms) : TimeSpan.FromSeconds(60);
        _service = new UpdateService(_http, new UpdateOptions(_version, new Regex(@"^MeshCrowd-WindowsDotnet-.*\.zip$"), Repo, Path.Combine(Path.GetTempPath(), "meshcrowd-update"), OnPrompt)
        { ApiBase = string.IsNullOrEmpty(api) ? "https://api.github.com" : api, FirstDelay = first }, _state);
    }

    private string UpdaterExe => Path.Combine(_installDir, "updater.exe");

    public void Start() => _service.Start();
    public void Dispose() { _service.Dispose(); _http.Dispose(); }

    public void SetCallActive(bool on)
    {
        _callActive = on;
        if (!on && _pending is { } c) { _pending = null; ShowPrompt(c); }
    }

    public JsonNode Get() => new JsonObject { ["supported"] = true, ["version"] = _version, ["enabled"] = _state.Enabled, ["lastCheck"] = _state.LastCheck };

    public JsonNode Set(JsonObject? s)
    {
        if (s?["enabled"] is not JsonValue v || !v.TryGetValue<bool>(out var on)) return new JsonObject { ["ok"] = false };
        _state.Enabled = on;
        if (on) _service.Start(); else _service.Stop();
        return new JsonObject { ["ok"] = true };
    }

    public async Task<JsonNode?> CheckAsync()
    {
        var res = await _service.CheckNowAsync(true).ConfigureAwait(false);
        if (res.Candidate != null) _last = res.Candidate;
        return new JsonObject
        {
            ["status"] = res.Status,
            ["retryAt"] = res.RetryAt?.ToUnixTimeMilliseconds(),
            ["candidate"] = res.Candidate == null ? null : new JsonObject { ["version"] = res.Candidate.Version, ["prerelease"] = res.Candidate.Prerelease },
        };
    }

    // The install always uses the candidate this process found itself, never one named by a page.
    public JsonNode Apply() { var c = _last; if (c != null) _ = ApplyAsync(c); return new JsonObject { ["ok"] = c != null }; }

    private void OnPrompt(Candidate c)
    {
        _last = c;
        if (_callActive) _pending = c; else ShowPrompt(c);
    }

    // A dialog with no owner on its own thread: chat, calls and the message loop keep running while it is open.
    private void ShowPrompt(Candidate c)
    {
        var t = new Thread(() =>
        {
            var update = new TaskDialogButton("Update / Frissítés");
            var later = new TaskDialogButton("Not now / Most nem");
            var ignore = new TaskDialogButton("Ignore this version / Kihagyom");
            var page = new TaskDialogPage
            {
                Caption = "MeshCrowd", Heading = $"MeshCrowd {c.Version}{(c.Prerelease ? " (pre-release)" : "")} is available.",
                Text = "Update now? The client will close, update and start again. Your data is kept.", Icon = TaskDialogIcon.Information, AllowCancel = true,
                Buttons = { update, later, ignore }, DefaultButton = update,
            };
            var r = TaskDialog.ShowDialog(page);
            if (r == update) _ = ApplyAsync(c);
            else if (r == ignore) _state.Ignored = new IgnoredUpdate(c.Version, c.Asset.Sha256);
        }) { IsBackground = true };
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
    }

    private async Task ApplyAsync(Candidate c)
    {
        if (_updating) return;
        // Without the updater beside the exe (a bare single-file download) or without a digest, the release page is the way.
        if (c.Asset.Sha256 == null || !File.Exists(UpdaterExe)) { Native.OpenExternal(c.PageUrl); return; }
        _updating = true;
        var window = new ProgressWindow(ProgressWindow.Hungarian ? "MeshCrowd frissítése" : "Updating MeshCrowd", ProgressWindow.Hungarian ? "A frissítés letöltése…" : "Downloading the update…", hideable: true);
        try
        {
            var zip = await _service.DownloadAsync(c, window).ConfigureAwait(false);
            window.Close();
            var temp = Path.Combine(Path.GetTempPath(), "meshcrowd-update");
            Directory.CreateDirectory(temp);
            var copy = Path.Combine(temp, $"updater-{Guid.NewGuid():N}.exe");
            File.Copy(UpdaterExe, copy, true);
            var psi = new ProcessStartInfo(copy) { UseShellExecute = false, CreateNoWindow = true };
            foreach (var a in new[] { "--pid", Environment.ProcessId.ToString(), "--zip", zip, "--target", _installDir, "--restart", Path.GetFileName(Environment.ProcessPath)!, "--keep", "data",
                "--set-config", Path.Combine(_cfgDir(), "dismesh-client-config.json"), "--set-key", "updateInstalledSha256", "--set-value", c.Asset.Sha256 }) psi.ArgumentList.Add(a);
            Process.Start(psi);
            _form.BeginInvoke(_form.Quit);
        }
        catch
        {
            window.Close();
            _updating = false;
            _form.BeginInvoke(() => MessageBox.Show("The update could not be downloaded or verified. Nothing was changed.", "MeshCrowd", MessageBoxButtons.OK, MessageBoxIcon.Error));
        }
    }

    private string _cfgDir() => _form.DataDir;
}
