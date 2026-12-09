using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace MeshCrowd.Updates;

public sealed record GhAsset(string Name, string Url, long Size, string? Digest, string? UpdatedAt = null);
public sealed record GhRelease(string TagName, bool Draft, bool Prerelease, string HtmlUrl, IReadOnlyList<GhAsset> Assets)
{
    public static List<GhRelease> ParseList(JsonNode? node)
    {
        var list = new List<GhRelease>();
        if (node is not JsonArray arr) return list;
        foreach (var r in arr.OfType<JsonObject>())
        {
            var assets = (r["assets"] as JsonArray ?? []).OfType<JsonObject>()
                .Select(a => new GhAsset(a["name"]?.GetValue<string>() ?? "", a["browser_download_url"]?.GetValue<string>() ?? "", a["size"]?.GetValue<long>() ?? 0, a["digest"] is JsonValue d && d.TryGetValue<string>(out var s) ? s : null, a["updated_at"] is JsonValue u && u.TryGetValue<string>(out var us) ? us : null)).ToList();
            list.Add(new GhRelease(r["tag_name"]?.GetValue<string>() ?? "", r["draft"]?.GetValue<bool>() ?? false, r["prerelease"]?.GetValue<bool>() ?? false, r["html_url"]?.GetValue<string>() ?? "", assets));
        }
        return list;
    }
}

public sealed record AssetInfo(string Name, string Url, long Size, string? Sha256);
public sealed record Candidate(string Version, string Tag, bool Prerelease, AssetInfo Asset, string PageUrl, string? UpdatedAt = null);
public sealed record IgnoredUpdate(string Version, string? Sha256);
public sealed record DecideInput(string InstalledVersion, string? InstalledSha256, IgnoredUpdate? Ignored, Candidate Candidate, bool Manual, string? InstalledUpdatedAt = null);
public enum UpdateAction { None, Prompt, Baseline }
public sealed record Decision(UpdateAction Action, string Reason);

// Pure update logic, mirrors electron/updateCheck.js; scripts/updater-vectors.json keeps both honest.
public static class UpdateDecision
{
    private static readonly Regex DigestRx = new("^sha256:([0-9a-f]{64})$", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static Candidate? PickCandidate(IReadOnlyList<GhRelease> releases, Regex assetPattern)
    {
        Candidate? best = null;
        foreach (var r in releases)
        {
            if (r.Draft || Versioning.Parse(r.TagName) == null) continue;
            var asset = r.Assets.FirstOrDefault(a => assetPattern.IsMatch(a.Name));
            if (asset == null) continue;
            var version = r.TagName.StartsWith('v') ? r.TagName[1..] : r.TagName;
            if (best != null && Versioning.Compare(version, best.Version) <= 0) continue;
            var m = asset.Digest == null ? null : DigestRx.Match(asset.Digest);
            best = new Candidate(version, r.TagName, r.Prerelease, new AssetInfo(asset.Name, asset.Url, asset.Size, m is { Success: true } ? m.Groups[1].Value.ToLowerInvariant() : null), r.HtmlUrl, IsIso(asset.UpdatedAt) ? asset.UpdatedAt : null);
        }
        return best;
    }

    private static readonly Regex IsoRx = new(@"^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$", RegexOptions.Compiled);
    // GitHub's own asset timestamps (UTC, fixed format, so they compare as strings): never the local clock.
    private static bool IsIso(string? s) => s != null && IsoRx.IsMatch(s);

    public static Decision Decide(DecideInput i)
    {
        var cmp = Versioning.Compare(i.Candidate.Version, i.InstalledVersion);
        if (cmp < 0) return new(UpdateAction.None, "older");
        if (cmp == 0)
        {
            if (i.Candidate.Asset.Sha256 == null) return new(UpdateAction.None, "no-digest");
            if (i.InstalledSha256 == null) return new(UpdateAction.Baseline, "first-run");
            if (i.InstalledSha256 == i.Candidate.Asset.Sha256) return new(UpdateAction.None, "up-to-date");
            if (IsIso(i.Candidate.UpdatedAt) && IsIso(i.InstalledUpdatedAt) && string.CompareOrdinal(i.Candidate.UpdatedAt, i.InstalledUpdatedAt) <= 0) return new(UpdateAction.None, "not-newer");
        }
        if (!i.Manual && i.Ignored != null && i.Ignored.Version == i.Candidate.Version && i.Ignored.Sha256 == i.Candidate.Asset.Sha256) return new(UpdateAction.None, "ignored");
        return new(UpdateAction.Prompt, cmp > 0 ? "newer" : "rebuilt");
    }

    public static TimeSpan NextDelay(Func<double> random) => TimeSpan.FromMilliseconds(Math.Round(2 * 3600000 + random() * 3600000));
}
