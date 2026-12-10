using System.Diagnostics;
using MeshCrowd.Updates;

namespace MeshCrowd.Updater;

public static class Program
{
    public static int Main(string[] args)
    {
        if (args.Length >= 1 && args[0] == "selftest") return SelfTest.Run(args.Length > 1 ? args[1] : "");
        var a = Args.Parse(args);
        if (a == null) { Console.Error.WriteLine("usage: --pid <n> --zip <path> --target <dir> --restart <exe> [--keep data] [--restart-args <s>] [--set-config <json> --set-key <k> --set-value <v>]"); return 64; }
        var log = new Log(Path.Combine(Path.GetTempPath(), "meshcrowd-update.log"), Path.Combine(a.Target, "data", "update.log"));
        log.Write($"update start: zip={a.Zip} target={a.Target} pid={a.Pid}");
        var server = Path.GetFileNameWithoutExtension(Environment.ProcessPath ?? "").StartsWith("update-server", StringComparison.OrdinalIgnoreCase);
        var text = UpdaterText.For(ProgressWindow.Hungarian, server);
        var window = new ProgressWindow(text.Title, text.Waiting);
        window.Step(text.Waiting);
        if (!WaitForExit(a.Pid, TimeSpan.FromSeconds(60)))
        {
            log.Write("the program did not exit in 60 s; nothing changed");
            window.Hold(text.StillRunning);
            return 3;
        }
        var backup = Path.Combine(Path.GetTempPath(), "meshcrowd-update-backup", Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(a.Target)))[..12]);
        window.Step(text.Installing);
        SwapResult result;
        try { result = Swap.Apply(new SwapRequest(a.Zip, a.Target, a.Keep, backup, window)); }
        catch (Exception e) { result = new SwapResult(SwapOutcome.RolledBack, "unexpected: " + e); }
        log.Write($"swap: {result.Outcome} {result.Message}");
        if (result.Outcome == SwapOutcome.Ok && a.SetConfig != null && a.SetKey != null)
        {
            try { ConfigPatch.Set(a.SetConfig, a.SetKey, a.SetValue ?? ""); } catch (Exception e) { log.Write("config patch failed: " + e.Message); }
        }
        window.Step(text.Starting);
        var started = false;
        try { Restart(a); started = true; log.Write("restarted " + a.Restart); } catch (Exception e) { log.Write("restart failed: " + e.Message); }
        if (result.Outcome == SwapOutcome.RestoreFailed) window.Hold(text.Broken);
        else if (result.Outcome != SwapOutcome.Ok) window.Hold(text.Failed);
        else if (!started) window.Hold(text.NotStarted);
        else window.Close();
        return result.Outcome switch { SwapOutcome.Ok => 0, SwapOutcome.Refused => 2, SwapOutcome.RolledBack => 3, _ => 4 };
    }

    // True when the process is gone (or never existed) within the timeout.
    public static bool WaitForExit(int pid, TimeSpan timeout)
    {
        try { using var p = Process.GetProcessById(pid); return p.WaitForExit(timeout); }
        catch (ArgumentException) { return true; }
    }

    private static void Restart(Args a)
    {
        var exe = Path.Combine(a.Target, a.Restart);
        using var p = Process.Start(new ProcessStartInfo(exe, a.RestartArgs ?? "") { WorkingDirectory = a.Target, UseShellExecute = true });
        // The window stays until the program can show its own.
        try { p?.WaitForInputIdle(15000); } catch (InvalidOperationException) { /* already gone, or no UI */ }
    }
}

public sealed record UpdaterText(string Title, string Waiting, string Installing, string Starting, string StillRunning, string Failed, string Broken, string NotStarted)
{
    public static UpdaterText For(bool hungarian, bool server) => hungarian
        ? new(server ? "MeshCrowd szerver frissítése" : "MeshCrowd frissítése",
            server ? "Várakozás a szerver leállására…" : "Várakozás a MeshCrowd bezárására…",
            "A frissítés telepítése…", server ? "A szerver indítása…" : "A MeshCrowd indítása…",
            "A program nem zárult be, ezért semmi sem változott.",
            "A frissítés nem sikerült. Az előző verzió visszaállt.",
            "A frissítés nem sikerült, és a programot nem lehetett helyreállítani. Részletek: data\\update.log",
            "A frissítés települt, de a programot nem sikerült elindítani. Indítsd el kézzel.")
        : new(server ? "Updating the MeshCrowd server" : "Updating MeshCrowd",
            server ? "Waiting for the server to stop…" : "Waiting for MeshCrowd to close…",
            "Installing the update…", server ? "Starting the server…" : "Starting MeshCrowd…",
            "The program did not close, so nothing was changed.",
            "The update failed. The previous version was restored.",
            "The update failed and the program could not be restored. See data\\update.log",
            "The update was installed, but the program could not be started. Start it manually.");
}

public sealed record Args(int Pid, string Zip, string Target, string Restart, string[] Keep, string? RestartArgs, string? SetConfig, string? SetKey, string? SetValue)
{
    public static Args? Parse(string[] argv)
    {
        var m = new Dictionary<string, string>();
        for (var i = 0; i + 1 < argv.Length; i += 2) { if (!argv[i].StartsWith("--")) return null; m[argv[i][2..]] = argv[i + 1]; }
        if (!m.TryGetValue("pid", out var pid) || !int.TryParse(pid, out var p) || !m.TryGetValue("zip", out var zip) || !m.TryGetValue("target", out var target) || !m.TryGetValue("restart", out var restart)) return null;
        return new Args(p, zip, Path.GetFullPath(target), restart, (m.GetValueOrDefault("keep") ?? "data").Split(',', StringSplitOptions.RemoveEmptyEntries), m.GetValueOrDefault("restart-args"), m.GetValueOrDefault("set-config"), m.GetValueOrDefault("set-key"), m.GetValueOrDefault("set-value"));
    }
}

public sealed class Log(params string[] paths)
{
    public void Write(string line)
    {
        foreach (var p in paths)
        {
            try { if (p == paths[0] || Directory.Exists(Path.GetDirectoryName(p))) File.AppendAllText(p, $"{DateTime.Now:s} {line}{Environment.NewLine}"); } catch { }
        }
    }
}
