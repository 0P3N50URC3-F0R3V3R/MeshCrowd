using System.IO.Compression;

namespace MeshCrowd.Updater;

public enum SwapOutcome { Ok, Refused, RolledBack, RestoreFailed }

public sealed record SwapRequest(string ZipPath, string TargetDir, string[] Keep, string BackupDir, IProgress<double>? Progress = null);

public sealed record SwapResult(SwapOutcome Outcome, string Message);

// Replaces files in TargetDir with the zip's contents. Entries are validated before anything is touched, files that are
// about to be overwritten are copied to BackupDir first, and any failure puts the originals back.
public static class Swap
{
    public static SwapResult Apply(SwapRequest req)
    {
        List<(string Rel, ZipArchiveEntry Entry)> plan;
        ZipArchive zip;
        try { zip = ZipFile.OpenRead(req.ZipPath); }
        catch (Exception e) when (e is InvalidDataException or IOException or UnauthorizedAccessException) { return new SwapResult(SwapOutcome.Refused, "the zip cannot be read: " + e.Message); }
        using var _ = zip;
        try { plan = Plan(zip, req); }
        catch (RefusedException e) { return new SwapResult(SwapOutcome.Refused, e.Message); }
        catch (InvalidDataException e) { return new SwapResult(SwapOutcome.Refused, "the zip is damaged: " + e.Message); }

        if (Directory.Exists(req.BackupDir)) Directory.Delete(req.BackupDir, true);
        Directory.CreateDirectory(req.BackupDir);
        var created = new List<string>();
        var overwritten = new List<string>();
        try
        {
            // Both passes by bytes: one large exe takes as long as thousands of script files.
            long done = 0;
            var total = plan.Sum(p => p.Entry.Length + (File.Exists(Path.Combine(req.TargetDir, p.Rel)) ? new FileInfo(Path.Combine(req.TargetDir, p.Rel)).Length : 0));
            void Advance(long bytes) { done += bytes; if (total > 0) req.Progress?.Report(Math.Min(1, (double)done / total)); }
            foreach (var (rel, _) in plan)
            {
                var dest = Path.Combine(req.TargetDir, rel);
                if (!File.Exists(dest)) continue;
                var bak = Path.Combine(req.BackupDir, rel);
                Directory.CreateDirectory(Path.GetDirectoryName(bak)!);
                File.Copy(dest, bak, true);
                Advance(new FileInfo(bak).Length);
            }
            foreach (var (rel, entry) in plan)
            {
                var dest = Path.Combine(req.TargetDir, rel);
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                if (File.Exists(dest)) overwritten.Add(rel); else created.Add(rel);
                var before = done;
                Retry(() =>
                {
                    done = before;
                    using var s = entry.Open();
                    using var f = new FileStream(dest, FileMode.Create, FileAccess.Write, FileShare.None);
                    var buffer = new byte[1 << 20];
                    for (int n; (n = s.Read(buffer, 0, buffer.Length)) > 0;) { f.Write(buffer, 0, n); Advance(n); }
                });
            }
            return new SwapResult(SwapOutcome.Ok, $"{plan.Count} files");
        }
        catch (Exception e)
        {
            try
            {
                foreach (var rel in created) { var p = Path.Combine(req.TargetDir, rel); if (File.Exists(p)) File.Delete(p); }
                foreach (var rel in overwritten) File.Copy(Path.Combine(req.BackupDir, rel), Path.Combine(req.TargetDir, rel), true);
                return new SwapResult(SwapOutcome.RolledBack, e.Message);
            }
            catch (Exception r) { return new SwapResult(SwapOutcome.RestoreFailed, $"{e.Message}; restore failed: {r.Message}"); }
        }
    }

    // A just-extracted exe is often held for a moment by antivirus.
    private static void Retry(Action a)
    {
        for (var i = 0; ; i++)
        {
            try { a(); return; }
            catch (IOException) when (i < 4) { Thread.Sleep(300); }
        }
    }

    private static List<(string, ZipArchiveEntry)> Plan(ZipArchive zip, SwapRequest req)
    {
        var files = zip.Entries.Where(e => !e.FullName.EndsWith('/') && !e.FullName.EndsWith('\\')).Select(e => (Name: e.FullName.Replace('\\', '/'), Entry: e)).ToList();
        if (files.Count == 0) throw new RefusedException("the zip is empty");
        var tops = files.Select(f => f.Name.Contains('/') ? f.Name[..f.Name.IndexOf('/')] : null).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        string? strip = null;
        if (tops.Count == 1 && tops[0] != null) strip = tops[0];
        else if (tops.Any(t => t != null)) throw new RefusedException("the zip must hold one top folder, or only loose files");

        var root = Path.GetFullPath(req.TargetDir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
        var result = new List<(string, ZipArchiveEntry)>();
        foreach (var (name, entry) in files)
        {
            var rel = strip == null ? name : name[(strip.Length + 1)..];
            if (rel.Length == 0 || rel.Contains('\0') || rel.StartsWith('/') || rel.Contains(':') || rel.Split('/').Any(p => p == ".." || p.Length == 0))
                throw new RefusedException($"unsafe path in zip: {name}");
            var full = Path.GetFullPath(Path.Combine(req.TargetDir, rel));
            if (!full.StartsWith(root, StringComparison.OrdinalIgnoreCase)) throw new RefusedException($"unsafe path in zip: {name}");
            var first = rel.Split('/')[0];
            if (req.Keep.Any(k => string.Equals(k, first, StringComparison.OrdinalIgnoreCase))) continue;
            result.Add((rel.Replace('/', Path.DirectorySeparatorChar), entry));
        }
        return result;
    }

    private sealed class RefusedException(string message) : Exception(message);
}
