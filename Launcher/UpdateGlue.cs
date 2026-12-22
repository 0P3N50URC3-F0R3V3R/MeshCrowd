using System.Diagnostics;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using MeshCrowd.Updates;

namespace MeshCrowd.Launcher;

// Checks GitHub for a newer server package and, on request, hands the swap to update-server.exe. The server keeps
// running while the prompt is open and while the package downloads; it is stopped only right before the swap.
public static class UpdateGlue
{
    private const string Repo = "0P3N50URC3-F0R3V3R/MeshCrowd";

    private sealed class StoreState : IUpdateState
    {
        private static JsonStore S => App.Settings.Store;
        public bool Enabled { get { lock (S) return App.Settings.Bool("updateChecks"); } set { lock (S) { S.Set("updateChecks", value); S.Save(); } } }
        public string? InstalledSha256 { get { lock (S) return S.Get("updateInstalledSha256")?.ToString(); } set { lock (S) { S.Set("updateInstalledSha256", value); S.Save(); } } }
        public string? InstalledAt { get { lock (S) return S.Get("updateInstalledAt")?.ToString(); } set { lock (S) { S.Set("updateInstalledAt", value); S.Save(); } } }
        public long LastCheck { get { lock (S) return S.Get("updateLastCheck") is JsonValue v && v.TryGetValue<long>(out var l) ? l : 0; } set { lock (S) { S.Set("updateLastCheck", value); S.Save(); } } }
        public IgnoredUpdate? Ignored
        {
            get { lock (S) return S.Get("updateIgnored") is JsonObject o && o["version"] is JsonValue v ? new IgnoredUpdate(v.GetValue<string>(), o["sha256"] is JsonValue s ? s.GetValue<string>() : null) : null; }
            set { lock (S) { S.Set("updateIgnored", value == null ? null : new JsonObject { ["version"] = value.Version, ["sha256"] = value.Sha256 }); S.Save(); } }
        }
    }

    private static UpdateService? _service;
    private static StoreState? _state;
    private static HttpClient? _http;
    private static Candidate? _last;
    private static bool _updating;

    public static string? Version { get; private set; }

    public static string UpdaterExe => Path.Combine(Paths.Root, "update-server.exe");

    // The swap target is the folder Launcher.exe lives in. A launcher run with --root elsewhere (a dev checkout) must never overwrite it.
    public static bool CanSelfUpdate => File.Exists(UpdaterExe) && string.Equals(Path.GetFullPath(Paths.Root).TrimEnd('\\'), Path.GetFullPath(Path.GetDirectoryName(Paths.ExePath)!).TrimEnd('\\'), StringComparison.OrdinalIgnoreCase);

    public static void Start()
    {
        try { Version = File.ReadAllText(Path.Combine(Paths.Root, "VERSION")).Trim(); } catch { return; }
        if (Versioning.Parse(Version) == null) { Version = null; return; }
        _state = new StoreState();
        _http = new HttpClient();
        var api = Environment.GetEnvironmentVariable("MESHCROWD_UPDATE_API");
        var first = int.TryParse(Environment.GetEnvironmentVariable("MESHCROWD_UPDATE_FIRST_DELAY_MS"), out var ms) && ms > 0 ? TimeSpan.FromMilliseconds(ms) : TimeSpan.FromSeconds(60);
        _service = new UpdateService(_http, new UpdateOptions(Version, new Regex(@"^MeshCrowd-Portable-Server-.*\.zip$"), Repo, Path.Combine(Path.GetTempPath(), "meshcrowd-update"), OnPrompt)
        { ApiBase = string.IsNullOrEmpty(api) ? "https://api.github.com" : api, FirstDelay = first }, _state);
        _service.Start();
        App.Settings.Changed += () => { if (App.Settings.Bool("updateChecks")) _service.Start(); else _service.Stop(); };
    }

    public static DateTimeOffset? RetryAt { get; private set; }

    public static async Task<(string Status, Candidate? Candidate)> CheckNowAsync()
    {
        if (_service == null) return ("error", null);
        var r = await _service.CheckNowAsync(true).ConfigureAwait(false);
        if (r.Candidate != null) _last = r.Candidate;
        RetryAt = r.RetryAt;
        return (r.Status, r.Candidate);
    }

    public static void ShowPrompt(Candidate c)
    {
        _last = c;
        // Own thread, no owner window: the launcher UI and the supervised server are never held up by the dialog.
        var t = new Thread(() =>
        {
            var users = App.Host.Stats?.Users ?? 0;
            var update = new TaskDialogButton("Update");
            var later = new TaskDialogButton("Not now");
            var ignore = new TaskDialogButton("Ignore this version");
            var page = new TaskDialogPage
            {
                Caption = "MeshCrowd update", Heading = $"MeshCrowd server {c.Version}{(c.Prerelease ? " (pre-release)" : "")} is available.",
                Text = "Update now? The package is downloaded while the server keeps running; the server is then stopped, updated and started again. Your data is kept."
                    + (users > 0 ? $"\n\n{users} user(s) are online and will be disconnected briefly." : "")
                    + (CanSelfUpdate && c.Asset.Sha256 != null ? "" : "\n\nThis launcher cannot update itself here, so Update opens the release page."),
                Icon = TaskDialogIcon.Information, AllowCancel = true, Buttons = { update, later, ignore }, DefaultButton = update,
            };
            var r = TaskDialog.ShowDialog(page);
            if (r == update) _ = ApplyAsync(c);
            else if (r == ignore && _state != null) _state.Ignored = new IgnoredUpdate(c.Version, c.Asset.Sha256);
        }) { IsBackground = true };
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
    }

    private static void OnPrompt(Candidate c) => ShowPrompt(c);

    public static async Task ApplyAsync(Candidate? c)
    {
        c ??= _last;
        if (c == null || _updating || _service == null) return;
        if (c.Asset.Sha256 == null || !CanSelfUpdate) { Process.Start(new ProcessStartInfo(c.PageUrl) { UseShellExecute = true }); return; }
        _updating = true;
        var window = new ProgressWindow(ProgressWindow.Hungarian ? "MeshCrowd szerver frissítése" : "Updating the MeshCrowd server", ProgressWindow.Hungarian ? "A frissítés letöltése…" : "Downloading the update…", hideable: true);
        try
        {
            var zip = await _service.DownloadAsync(c, window).ConfigureAwait(false);
            window.Close();
            var temp = Path.Combine(Path.GetTempPath(), "meshcrowd-update");
            Directory.CreateDirectory(temp);
            var copy = Path.Combine(temp, $"update-server-{Guid.NewGuid():N}.exe");
            File.Copy(UpdaterExe, copy, true);
            var psi = new ProcessStartInfo(copy) { UseShellExecute = false, CreateNoWindow = true };
            var forwarded = string.Join(" ", Environment.GetCommandLineArgs().Skip(1).Select(a => a.Contains(' ') ? $"\"{a}\"" : a));
            var args = new List<string> { "--pid", Environment.ProcessId.ToString(), "--zip", zip, "--target", Paths.Root, "--restart", Path.GetFileName(Paths.ExePath), "--keep", "data",
                "--set-config", Paths.LauncherSettings, "--set-key", "updateInstalledSha256", "--set-value", c.Asset.Sha256 };
            if (forwarded.Length > 0) { args.Add("--restart-args"); args.Add(forwarded); }
            foreach (var a in args) psi.ArgumentList.Add(a);
            Process.Start(psi);
            App.Main.BeginInvoke(async () => await App.Main.ExitForUpdateAsync());
        }
        catch
        {
            window.Close();
            _updating = false;
            App.Main.BeginInvoke(() => Dlg.Info(App.Main, "Update failed", "The update could not be downloaded or verified. Nothing was changed."));
        }
    }
}
