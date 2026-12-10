using System.IO.Compression;
using System.Security.Cryptography;

namespace MeshCrowd.Updater;

// `updater selftest <vectors.json>`: runs every check below and exits 0 only if all pass.
public static partial class SelfTest
{
    private static readonly List<(string Name, Action Body)> Tests = [];

    public static int Run(string vectorsPath)
    {
        Tests.Clear();
        Register(vectorsPath);
        RegisterUpdates(vectorsPath);
        var failed = 0;
        foreach (var (name, body) in Tests)
        {
            try { body(); Console.WriteLine($"PASS {name}"); }
            catch (Exception e) { failed++; Console.WriteLine($"FAIL {name}: {e.Message}"); }
        }
        Console.WriteLine(failed == 0 ? $"all {Tests.Count} passed" : $"{failed} of {Tests.Count} failed");
        return failed == 0 ? 0 : 1;
    }

    private sealed class Sink(List<double> seen) : IProgress<double>
    {
        public void Report(double value) => seen.Add(value);
    }

    private static void Check(bool ok, string what) { if (!ok) throw new Exception(what); }
    private static void T(string name, Action body) => Tests.Add((name, body));

    private static string Temp()
    {
        var d = Path.Combine(Path.GetTempPath(), "updater-selftest-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(d);
        return d;
    }

    private static string MakeZip(string dir, params (string Name, string Content)[] entries)
    {
        var path = Path.Combine(dir, "u.zip");
        using var z = ZipFile.Open(path, ZipArchiveMode.Create);
        foreach (var (n, c) in entries)
        {
            using var w = new StreamWriter(z.CreateEntry(n).Open());
            w.Write(c);
        }
        return path;
    }

    private static string Snapshot(string dir) => string.Join("|", Directory.EnumerateFiles(dir, "*", SearchOption.AllDirectories)
        .OrderBy(p => p, StringComparer.Ordinal).Select(p => Path.GetRelativePath(dir, p) + ":" + Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(p)))));

    private static SwapResult Do(string root, string zip, string[]? keep = null, string? target = null)
        => Swap.Apply(new SwapRequest(zip, target ?? Path.Combine(root, "app"), keep ?? ["data"], Path.Combine(root, "bak")));

    private static string App(string root, params (string Rel, string Content)[] files)
    {
        var app = Path.Combine(root, "app");
        foreach (var (rel, c) in files)
        {
            var p = Path.Combine(app, rel.Replace('/', Path.DirectorySeparatorChar));
            Directory.CreateDirectory(Path.GetDirectoryName(p)!);
            File.WriteAllText(p, c);
        }
        return app;
    }

    private static void Register(string vectorsPath)
    {
        T("swap replaces changed files and adds new ones", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old"), ("keep.txt", "same"));
            var r = Do(d, MakeZip(d, ("Client/a.txt", "new"), ("Client/sub/b.txt", "added")));
            Check(r.Outcome == SwapOutcome.Ok, r.Message);
            Check(File.ReadAllText(Path.Combine(app, "a.txt")) == "new", "a.txt not replaced");
            Check(File.ReadAllText(Path.Combine(app, "sub", "b.txt")) == "added", "b.txt not added");
            Check(File.ReadAllText(Path.Combine(app, "keep.txt")) == "same", "untouched file changed");
        });
        T("swap reports rising progress that ends at 1", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old"));
            var seen = new List<double>();
            var r = Swap.Apply(new SwapRequest(MakeZip(d, ("C/a.txt", "new"), ("C/b.txt", "added")), app, ["data"], Path.Combine(d, "bak"), new Sink(seen)));
            Check(r.Outcome == SwapOutcome.Ok, r.Message);
            Check(seen.Count > 0 && seen[^1] == 1, "did not end at 1: " + string.Join(",", seen));
            Check(seen.SequenceEqual(seen.OrderBy(x => x)), "went backwards: " + string.Join(",", seen));
        });
        T("data/ is untouched even when the zip has entries under it", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old"), ("data/x.txt", "mine"), ("data/cfg.json", "{}"));
            var r = Do(d, MakeZip(d, ("Client/a.txt", "new"), ("Client/data/x.txt", "theirs"), ("Client/data/extra.txt", "theirs")));
            Check(r.Outcome == SwapOutcome.Ok, r.Message);
            Check(File.ReadAllText(Path.Combine(app, "data", "x.txt")) == "mine", "data file overwritten");
            Check(!File.Exists(Path.Combine(app, "data", "extra.txt")), "data got a new file");
        });
        T("a parent-directory entry is refused and nothing changes", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old"));
            var before = Snapshot(app);
            var r = Do(d, MakeZip(d, ("Client/a.txt", "new"), ("Client/../../evil.txt", "x")));
            Check(r.Outcome == SwapOutcome.Refused, "not refused: " + r.Outcome);
            Check(Snapshot(app) == before, "target changed");
            Check(!File.Exists(Path.Combine(d, "evil.txt")), "file escaped");
            Check(File.ReadAllText(Path.Combine(app, "a.txt")) == "old", "target changed");
        });
        T("an absolute or drive path is refused", () =>
        {
            foreach (var evil in new[] { "/evil.txt", "C:/evil.txt", "Client/C:/evil.txt" })
            {
                var d = Temp(); var app = App(d, ("a.txt", "old"));
                var r = Do(d, MakeZip(d, ("Client/a.txt", "new"), (evil, "x")));
                Check(r.Outcome == SwapOutcome.Refused, evil + " not refused: " + r.Outcome);
                Check(File.ReadAllText(Path.Combine(app, "a.txt")) == "old", "target changed for " + evil);
            }
        });
        T("two top-level folders are refused", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old"));
            var r = Do(d, MakeZip(d, ("One/a.txt", "new"), ("Two/b.txt", "x")));
            Check(r.Outcome == SwapOutcome.Refused, "not refused");
            Check(File.ReadAllText(Path.Combine(app, "a.txt")) == "old", "target changed");
        });
        T("loose files in a one-file zip are swapped in place", () =>
        {
            var d = Temp(); var app = App(d, ("MeshCrowd-WindowsDotnet.exe", "old"), ("data/c.json", "mine"));
            var r = Do(d, MakeZip(d, ("MeshCrowd-WindowsDotnet.exe", "new")));
            Check(r.Outcome == SwapOutcome.Ok, r.Message);
            Check(File.ReadAllText(Path.Combine(app, "MeshCrowd-WindowsDotnet.exe")) == "new", "exe not replaced");
            Check(File.ReadAllText(Path.Combine(app, "data", "c.json")) == "mine", "data changed");
        });
        T("a server-shaped zip replaces Launcher.exe and keeps data byte-identical", () =>
        {
            var d = Temp(); var app = App(d, ("Launcher.exe", "old"), ("VERSION", "3.32"), ("data/dismesh.db", "DB"), ("server/x.js", "1"));
            var dataBefore = Snapshot(Path.Combine(app, "data"));
            var r = Do(d, MakeZip(d, ("MeshCrowd-Portable-Server/Launcher.exe", "new"), ("MeshCrowd-Portable-Server/VERSION", "3.33"), ("MeshCrowd-Portable-Server/server/x.js", "2"), ("MeshCrowd-Portable-Server/data/", "")));
            Check(r.Outcome == SwapOutcome.Ok, r.Message);
            Check(File.ReadAllText(Path.Combine(app, "Launcher.exe")) == "new" && File.ReadAllText(Path.Combine(app, "VERSION")) == "3.33", "files not replaced");
            Check(Snapshot(Path.Combine(app, "data")) == dataBefore, "data changed");
        });
        T("a failure mid-extract restores originals and removes new files", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old-a"), ("z.txt", "old-z"));
            var locked = Path.Combine(app, "z.txt");
            using var hold = new FileStream(locked, FileMode.Open, FileAccess.Read, FileShare.None);
            var r = Do(d, MakeZip(d, ("C/a.txt", "new-a"), ("C/new.txt", "n"), ("C/z.txt", "new-z")));
            hold.Dispose();
            Check(r.Outcome == SwapOutcome.RolledBack, "outcome " + r.Outcome + " " + r.Message);
            Check(File.ReadAllText(Path.Combine(app, "a.txt")) == "old-a", "a.txt not restored");
            Check(!File.Exists(Path.Combine(app, "new.txt")), "new.txt left behind");
            Check(File.ReadAllText(locked) == "old-z", "z.txt changed");
        });
        T("a corrupt zip is refused and nothing changes", () =>
        {
            var d = Temp(); var app = App(d, ("a.txt", "old"));
            var bad = Path.Combine(d, "u.zip");
            File.WriteAllText(bad, "this is not a zip");
            var r = Do(d, bad);
            Check(r.Outcome == SwapOutcome.Refused, "outcome " + r.Outcome);
            Check(File.ReadAllText(Path.Combine(app, "a.txt")) == "old", "target changed");
            var r2 = Do(d, Path.Combine(d, "missing.zip"));
            Check(r2.Outcome == SwapOutcome.Refused, "missing zip outcome " + r2.Outcome);
        });
        T("waiting for a pid that never exits times out", () =>
        {
            Check(!Program.WaitForExit(Environment.ProcessId, TimeSpan.FromMilliseconds(300)), "reported exit");
            Check(Program.WaitForExit(int.MaxValue - 7, TimeSpan.FromMilliseconds(300)), "missing pid should count as exited");
        });
        T("--set-config writes the key and keeps the others", () =>
        {
            var d = Temp(); var p = Path.Combine(d, "cfg.json");
            File.WriteAllText(p, "{\"serverUrl\":\"https://x\",\"closeToTray\":true}");
            ConfigPatch.Set(p, "updateInstalledSha256", "abc");
            var s = File.ReadAllText(p);
            Check(s.Contains("\"serverUrl\"") && s.Contains("closeToTray") && s.Contains("updateInstalledSha256") && s.Contains("abc"), s);
        });
    }
}
