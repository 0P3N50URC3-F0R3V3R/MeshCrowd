using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using MeshCrowd.Updates;

namespace MeshCrowd.Updater;

// Vector-driven and service checks for the shared update core (Updater/Shared).
public static partial class SelfTest
{
    private sealed class State : IUpdateState
    {
        public bool Enabled { get; set; } = true;
        public IgnoredUpdate? Ignored { get; set; }
        public string? InstalledSha256 { get; set; }
        public string? InstalledAt { get; set; }
        public long LastCheck { get; set; }
    }

    private sealed class Stub(Func<HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> fn) : HttpMessageHandler
    {
        public readonly List<HttpRequestMessage> Calls = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct) { Calls.Add(r); return fn(r, ct); }
    }

    private sealed class StallStream : Stream
    {
        private readonly byte[] _first; private bool _gave;
        public StallStream(byte[] first) { _first = first; }
        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken ct = default)
        {
            if (!_gave) { _gave = true; _first.CopyTo(buffer); return _first.Length; }
            await Task.Delay(Timeout.Infinite, ct);
            return 0;
        }
        public override bool CanRead => true; public override bool CanSeek => false; public override bool CanWrite => false; public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() { } public override int Read(byte[] b, int o, int c) => throw new NotSupportedException();
        public override long Seek(long o, SeekOrigin s) => throw new NotSupportedException(); public override void SetLength(long v) => throw new NotSupportedException(); public override void Write(byte[] b, int o, int c) => throw new NotSupportedException();
    }

    private static readonly byte[] Body = Encoding.UTF8.GetBytes("zip-bytes-zip-bytes");
    private static readonly string BodySha = Convert.ToHexString(SHA256.HashData(Body)).ToLowerInvariant();

    private static string ReleasesJson(string tag, string? digest) => new JsonArray(new JsonObject
    {
        ["tag_name"] = tag, ["draft"] = false, ["prerelease"] = false, ["html_url"] = "https://github.com/o/r/releases/tag/" + tag,
        ["assets"] = new JsonArray(new JsonObject { ["name"] = "MeshCrowd-Client-Portable-3-33.zip", ["browser_download_url"] = "https://dl.example/a.zip", ["size"] = Body.Length, ["digest"] = digest }),
    }).ToJsonString();

    private static HttpResponseMessage Json(HttpStatusCode code, string body, string? etag = null)
    {
        var r = new HttpResponseMessage(code) { Content = new StringContent(body, Encoding.UTF8, "application/json") };
        if (etag != null) r.Headers.TryAddWithoutValidation("ETag", etag);
        return r;
    }

    private static UpdateService Svc(Stub stub, State st, List<Candidate> prompts, string temp, TimeSpan? first = null)
        => new(new HttpClient(stub), new UpdateOptions("3.32", new Regex(@"^MeshCrowd-Client-Portable-.*\.zip$"), "o/r", temp, prompts.Add)
        { ApiTimeout = TimeSpan.FromMilliseconds(150), Stall = TimeSpan.FromMilliseconds(150), FirstDelay = first ?? TimeSpan.FromMilliseconds(5), Random = () => 0, Now = () => DateTimeOffset.FromUnixTimeMilliseconds(1000) }, st);

    private static Candidate Cand(string? sha) => new("3.33", "v3.33", false, new AssetInfo("MeshCrowd-Client-Portable-3-33.zip", "https://dl.example/a.zip", Body.Length, sha), "x");

    private static T Wait<T>(Task<T> t) { if (!t.Wait(5000)) throw new Exception("timed out"); return t.Result; }

    private static void RegisterUpdates(string vectorsPath)
    {
        if (File.Exists(vectorsPath))
        {
            var v = JsonNode.Parse(File.ReadAllText(vectorsPath))!;
            T("vectors: compare", () => { foreach (var c in v["compare"]!.AsArray()) Check(Versioning.Compare(c!["a"]!.GetValue<string>(), c["b"]!.GetValue<string>()) == c["expect"]!.GetValue<int>(), $"compare {c["a"]} {c["b"]}"); });
            T("vectors: parse", () => { foreach (var c in v["parse"]!.AsArray()) Check((Versioning.Parse(c!["tag"]!.GetValue<string>()) != null) == c["expect"]!.GetValue<bool>(), $"parse {c["tag"]}"); });
            T("vectors: pick", () =>
            {
                foreach (var c in v["pick"]!.AsArray())
                {
                    var got = UpdateDecision.PickCandidate(GhRelease.ParseList(c!["releases"]), new Regex(c["pattern"]!.GetValue<string>()));
                    var expect = c["expect"];
                    if (expect == null) { Check(got == null, "pick " + c["name"] + " expected null"); continue; }
                    Check(got != null, "pick " + c["name"] + " got null");
                    var g = got!;
                    Check(g.Version == expect["version"]!.GetValue<string>() && g.Tag == expect["tag"]!.GetValue<string>() && g.Prerelease == expect["prerelease"]!.GetValue<bool>()
                          && g.Asset.Name == expect["asset"]!["name"]!.GetValue<string>() && g.Asset.Url == expect["asset"]!["url"]!.GetValue<string>()
                          && g.Asset.Sha256 == (expect["asset"]!["sha256"] is JsonValue s ? s.GetValue<string>() : null) && g.PageUrl == expect["pageUrl"]!.GetValue<string>(), "pick " + c["name"]);
                }
            });
            T("vectors: decide", () =>
            {
                foreach (var c in v["decide"]!.AsArray())
                {
                    var i = c!["input"]!; var cd = i["candidate"]!;
                    var cand = new Candidate(cd["version"]!.GetValue<string>(), cd["tag"]!.GetValue<string>(), cd["prerelease"]!.GetValue<bool>(),
                        new AssetInfo(cd["asset"]!["name"]!.GetValue<string>(), cd["asset"]!["url"]!.GetValue<string>(), cd["asset"]!["size"]!.GetValue<long>(), cd["asset"]!["sha256"] is JsonValue sv ? sv.GetValue<string>() : null), cd["pageUrl"]!.GetValue<string>(), cd["updatedAt"] is JsonValue uv ? uv.GetValue<string>() : null);
                    var ig = i["ignored"] is JsonObject o ? new IgnoredUpdate(o["version"]!.GetValue<string>(), o["sha256"] is JsonValue ov ? ov.GetValue<string>() : null) : null;
                    var d = UpdateDecision.Decide(new DecideInput(i["installedVersion"]!.GetValue<string>(), i["installedSha256"] is JsonValue iv ? iv.GetValue<string>() : null, ig, cand, i["manual"]!.GetValue<bool>(), i["installedUpdatedAt"] is JsonValue iu ? iu.GetValue<string>() : null));
                    Check(d.Action.ToString().Equals(c["expect"]!["action"]!.GetValue<string>(), StringComparison.OrdinalIgnoreCase), $"decide {c["name"]}: got {d.Action}");
                }
            });
        }
        T("service: next delay spans 2 to 3 hours", () => { Check(UpdateDecision.NextDelay(() => 0) == TimeSpan.FromHours(2) && UpdateDecision.NextDelay(() => 1) == TimeSpan.FromHours(3), "range"); });
        T("service: network failure is a silent error", () =>
        {
            var p = new List<Candidate>(); using var s = Svc(new Stub((_, _) => throw new HttpRequestException("down")), new State(), p, Temp());
            Check(Wait(s.CheckNowAsync()).Status == "error" && p.Count == 0, "status");
        });
        T("service: 403 and 429 are errors", () =>
        {
            foreach (var code in new[] { HttpStatusCode.Forbidden, HttpStatusCode.TooManyRequests })
            { using var s = Svc(new Stub((_, _) => Task.FromResult(Json(code, "<html>"))), new State(), [], Temp()); Check(Wait(s.CheckNowAsync()).Status == "error", code.ToString()); }
        });
        T("service: an exhausted rate limit says when to try again and spends no further call", () =>
        {
            var calls = 0;
            using var s = Svc(new Stub((_, _) => { calls++; var r = Json(HttpStatusCode.Forbidden, "{}"); r.Headers.Add("x-ratelimit-remaining", "0"); r.Headers.Add("x-ratelimit-reset", DateTimeOffset.UtcNow.AddMinutes(10).ToUnixTimeSeconds().ToString()); return Task.FromResult(r); }), new State(), [], Temp());
            var first = Wait(s.CheckNowAsync());
            var second = Wait(s.CheckNowAsync());
            Check(first.Status == "rate-limited" && first.RetryAt != null && second.Status == "rate-limited" && calls == 1, "limited");
        });
        T("service: a request that never answers settles within the timeout", () =>
        {
            using var s = Svc(new Stub(async (_, ct) => { await Task.Delay(Timeout.Infinite, ct); return null!; }), new State(), [], Temp());
            var t0 = DateTime.UtcNow;
            Check(Wait(s.CheckNowAsync()).Status == "error" && (DateTime.UtcNow - t0).TotalSeconds < 2, "timeout");
        });
        T("service: a newer release prompts once and records the check time", () =>
        {
            var p = new List<Candidate>(); var st = new State(); using var s = Svc(new Stub((_, _) => Task.FromResult(Json(HttpStatusCode.OK, ReleasesJson("v3.33", "sha256:" + BodySha), "\"1\""))), st, p, Temp());
            Check(Wait(s.CheckNowAsync()).Status == "available" && p.Count == 1 && st.LastCheck == 1000, "first");
            Wait(s.CheckNowAsync()); Check(p.Count == 1, "re-prompted");
        });
        T("service: 304 reuses the cache and sends If-None-Match", () =>
        {
            var n = 0; var stub = new Stub((_, _) => Task.FromResult(++n == 1 ? Json(HttpStatusCode.OK, ReleasesJson("v3.33", "sha256:" + BodySha), "\"1\"") : new HttpResponseMessage(HttpStatusCode.NotModified)));
            using var s = Svc(stub, new State(), [], Temp());
            Wait(s.CheckNowAsync()); var r = Wait(s.CheckNowAsync());
            Check(r.Status == "available" && stub.Calls[1].Headers.TryGetValues("If-None-Match", out var vals) && vals.Contains("\"1\""), "304");
        });
        T("service: equal version with no recorded hash records a baseline silently", () =>
        {
            var p = new List<Candidate>(); var st = new State(); using var s = Svc(new Stub((_, _) => Task.FromResult(Json(HttpStatusCode.OK, ReleasesJson("v3.32", "sha256:" + BodySha)))), st, p, Temp());
            Check(Wait(s.CheckNowAsync()).Status == "up-to-date" && st.InstalledSha256 == BodySha && p.Count == 0, "baseline");
        });
        T("service: two simultaneous checks make one request", () =>
        {
            var stub = new Stub(async (_, _) => { await Task.Delay(50); return Json(HttpStatusCode.OK, "[]"); }); using var s = Svc(stub, new State(), [], Temp());
            Task.WaitAll(s.CheckNowAsync(), s.CheckNowAsync()); Check(stub.Calls.Count == 1, "calls " + stub.Calls.Count);
        });
        T("service: start with checks disabled schedules nothing", () =>
        {
            var stub = new Stub((_, _) => Task.FromResult(Json(HttpStatusCode.OK, "[]"))); using var s = Svc(stub, new State { Enabled = false }, [], Temp());
            s.Start(); Thread.Sleep(80); s.Stop(); Check(stub.Calls.Count == 0, "called");
        });
        T("service: start runs the first check after the first delay", () =>
        {
            var stub = new Stub((_, _) => Task.FromResult(Json(HttpStatusCode.OK, "[]"))); using var s = Svc(stub, new State(), [], Temp());
            s.Start(); Thread.Sleep(120); s.Stop(); Check(stub.Calls.Count == 1, "calls " + stub.Calls.Count);
        });
        T("download: a matching digest returns the file", () =>
        {
            var tmp = Temp(); using var s = Svc(new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Body) })), new State(), [], tmp);
            var f = Wait(s.DownloadAsync(Cand(BodySha))); Check(File.ReadAllBytes(f).SequenceEqual(Body), "bytes");
        });
        T("download: a digest mismatch rejects and leaves no file", () =>
        {
            var tmp = Temp(); using var s = Svc(new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Body) })), new State(), [], tmp);
            var ex = Assert(() => Wait(s.DownloadAsync(Cand(new string('0', 64)))));
            Check(ex is UpdateException { Code: "HASH_MISMATCH" } && Directory.GetFiles(tmp).Length == 0, "mismatch " + ex);
        });
        T("download: a stalled body rejects and cleans up", () =>
        {
            var tmp = Temp(); using var s = Svc(new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StreamContent(new StallStream(Body)) })), new State(), [], tmp);
            var ex = Assert(() => Wait(s.DownloadAsync(Cand(BodySha))));
            Check(ex is UpdateException { Code: "STALLED" } && Directory.GetFiles(tmp).Length == 0, "stall " + ex);
        });
        T("download: no digest cannot be installed in-app", () =>
        {
            using var s = Svc(new Stub((_, _) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new ByteArrayContent(Body) })), new State(), [], Temp());
            var ex = Assert(() => Wait(s.DownloadAsync(Cand(null)))); Check(ex is UpdateException { Code: "NO_DIGEST" }, "code " + ex);
        });
    }

    private static Exception Assert(Action a)
    {
        try { a(); } catch (AggregateException e) { return e.InnerException ?? e; } catch (Exception e) { return e; }
        throw new Exception("expected an exception");
    }
}
