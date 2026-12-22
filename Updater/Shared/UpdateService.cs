using System.Security.Cryptography;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace MeshCrowd.Updates;

public interface IUpdateState
{
    bool Enabled { get; set; }
    IgnoredUpdate? Ignored { get; set; }
    string? InstalledSha256 { get; set; }
    string? InstalledAt { get; set; }
    long LastCheck { get; set; }
}

public sealed record UpdateOptions(string Version, Regex AssetPattern, string Repo, string TempDir, Action<Candidate> OnPrompt)
{
    public string ApiBase { get; init; } = "https://api.github.com";
    public TimeSpan ApiTimeout { get; init; } = TimeSpan.FromSeconds(10);
    public TimeSpan Stall { get; init; } = TimeSpan.FromSeconds(30);
    public TimeSpan FirstDelay { get; init; } = TimeSpan.FromSeconds(60);
    public Func<DateTimeOffset> Now { get; init; } = () => DateTimeOffset.UtcNow;
    public Func<double> Random { get; init; } = () => System.Random.Shared.NextDouble();
}

public sealed record CheckResult(string Status, Candidate? Candidate, DateTimeOffset? RetryAt = null);

// GitHub allows 60 unauthenticated calls an hour per address; once they are spent it says when the window reopens.
public sealed class RateLimitedException(DateTimeOffset resetAt) : Exception("rate limited") { public DateTimeOffset ResetAt { get; } = resetAt; }

public sealed class UpdateException(string code) : Exception(code) { public string Code { get; } = code; }

// Checks GitHub releases on a schedule. Every failure becomes Status "error"; nothing here throws into the app.
public sealed class UpdateService(HttpClient http, UpdateOptions opt, IUpdateState state) : IDisposable
{
    private readonly object _gate = new();
    private readonly HashSet<string> _prompted = [];
    private Task<CheckResult>? _inflight;
    private string? _etag;
    private List<GhRelease>? _cached;
    private DateTimeOffset? _limitedUntil;
    private CancellationTokenSource? _loop;

    public Task<CheckResult> CheckNowAsync(bool manual = false, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_inflight is { IsCompleted: false }) return _inflight;
            return _inflight = RunCheck(manual, ct);
        }
    }

    private async Task<CheckResult> RunCheck(bool manual, CancellationToken ct)
    {
        if (_limitedUntil is { } until && opt.Now() < until) return new("rate-limited", null, until);
        try
        {
            var releases = await FetchReleases(ct).ConfigureAwait(false);
            state.LastCheck = opt.Now().ToUnixTimeMilliseconds();
            var candidate = UpdateDecision.PickCandidate(releases, opt.AssetPattern);
            if (candidate == null) return new("up-to-date", null);
            var d = UpdateDecision.Decide(new DecideInput(opt.Version, state.InstalledSha256, state.Ignored, candidate, manual, state.InstalledAt));
            if (d.Action == UpdateAction.Baseline) { state.InstalledSha256 = candidate.Asset.Sha256; state.InstalledAt = candidate.UpdatedAt; return new("up-to-date", null); }
            if (d.Action == UpdateAction.None)
            {
                if (d.Reason == "up-to-date" && candidate.UpdatedAt != null && state.InstalledAt != candidate.UpdatedAt) state.InstalledAt = candidate.UpdatedAt;
                return new("up-to-date", null);
            }
            if (!manual && _prompted.Add($"{candidate.Version}:{candidate.Asset.Sha256}"))
            {
                try { opt.OnPrompt(candidate); } catch { /* the host's problem */ }
            }
            return new("available", candidate);
        }
        catch (RateLimitedException e) { _limitedUntil = e.ResetAt; return new("rate-limited", null, e.ResetAt); }
        catch { return new("error", null); }
    }

    private async Task<List<GhRelease>> FetchReleases(CancellationToken ct)
    {
        using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        cts.CancelAfter(opt.ApiTimeout);
        using var req = new HttpRequestMessage(HttpMethod.Get, $"{opt.ApiBase}/repos/{opt.Repo}/releases?per_page=30");
        req.Headers.TryAddWithoutValidation("Accept", "application/vnd.github+json");
        req.Headers.TryAddWithoutValidation("User-Agent", "MeshCrowd-Updater");
        if (_etag != null && _cached != null) req.Headers.TryAddWithoutValidation("If-None-Match", _etag);
        using var res = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token).ConfigureAwait(false);
        if ((int)res.StatusCode == 304 && _cached != null) return _cached;
        if ((int)res.StatusCode is 403 or 429 && res.Headers.TryGetValues("x-ratelimit-remaining", out var left) && left.FirstOrDefault() == "0"
            && res.Headers.TryGetValues("x-ratelimit-reset", out var reset) && long.TryParse(reset.FirstOrDefault(), out var unix))
            throw new RateLimitedException(DateTimeOffset.FromUnixTimeSeconds(unix));
        if (!res.IsSuccessStatusCode) throw new HttpRequestException($"HTTP {(int)res.StatusCode}");
        var body = JsonNode.Parse(await res.Content.ReadAsStringAsync(cts.Token).ConfigureAwait(false));
        if (body is not JsonArray) throw new FormatException("unexpected body");
        _cached = GhRelease.ParseList(body);
        _etag = res.Headers.ETag?.ToString();
        return _cached;
    }

    public async Task<string> DownloadAsync(Candidate c, IProgress<double>? progress = null, CancellationToken ct = default)
    {
        if (c.Asset.Sha256 == null) throw new UpdateException("NO_DIGEST");
        Directory.CreateDirectory(opt.TempDir);
        var file = Path.Combine(opt.TempDir, Path.GetFileName(c.Asset.Name));
        try
        {
            using var head = CancellationTokenSource.CreateLinkedTokenSource(ct);
            head.CancelAfter(opt.ApiTimeout);
            using var req = new HttpRequestMessage(HttpMethod.Get, c.Asset.Url);
            req.Headers.TryAddWithoutValidation("User-Agent", "MeshCrowd-Updater");
            using var res = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, head.Token).ConfigureAwait(false);
            if (!res.IsSuccessStatusCode) throw new HttpRequestException($"HTTP {(int)res.StatusCode}");
            await using var src = await res.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
            using var hash = IncrementalHash.CreateHash(HashAlgorithmName.SHA256);
            await using (var dst = new FileStream(file, FileMode.Create, FileAccess.Write, FileShare.None))
            {
                var buf = new byte[81920];
                long got = 0;
                for (;;)
                {
                    using var step = CancellationTokenSource.CreateLinkedTokenSource(ct);
                    step.CancelAfter(opt.Stall);
                    int n;
                    try { n = await src.ReadAsync(buf, step.Token).ConfigureAwait(false); }
                    catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new UpdateException("STALLED"); }
                    if (n == 0) break;
                    hash.AppendData(buf, 0, n);
                    await dst.WriteAsync(buf.AsMemory(0, n), ct).ConfigureAwait(false);
                    got += n;
                    if (c.Asset.Size > 0) progress?.Report((double)got / c.Asset.Size);
                }
            }
            if (!string.Equals(Convert.ToHexString(hash.GetHashAndReset()), c.Asset.Sha256, StringComparison.OrdinalIgnoreCase)) throw new UpdateException("HASH_MISMATCH");
            return file;
        }
        catch
        {
            try { File.Delete(file); } catch { /* already gone */ }
            throw;
        }
    }

    public void Start()
    {
        if (_loop != null || !state.Enabled) return;
        var cts = _loop = new CancellationTokenSource();
        _ = Task.Run(async () =>
        {
            try
            {
                await Task.Delay(opt.FirstDelay, cts.Token).ConfigureAwait(false);
                for (;;)
                {
                    if (state.Enabled) await CheckNowAsync(false, cts.Token).ConfigureAwait(false);
                    await Task.Delay(UpdateDecision.NextDelay(opt.Random), cts.Token).ConfigureAwait(false);
                }
            }
            catch (OperationCanceledException) { }
        });
    }

    public void Stop() { _loop?.Cancel(); _loop = null; }
    public void Dispose() => Stop();
}
