package com.meshcrowd.app

import org.json.JSONArray
import kotlin.random.Random

// Pure update logic, mirrors electron/updateCheck.js; scripts/updater-vectors.json keeps the copies honest.
object UpdateCheck {
    val UNIVERSAL_APK = Regex("""^MeshCrowd-.*-universal\.apk$""")

    val PRIVATE_APK = Regex("""^MeshCrowd-.*-private\.apk$""")

    data class Parsed(val major: Int, val minor: Int, val pre: String?)
    data class GhAsset(val name: String, val url: String, val size: Long, val digest: String?, val updatedAt: String? = null)
    data class GhRelease(val tag: String, val draft: Boolean, val prerelease: Boolean, val htmlUrl: String, val assets: List<GhAsset>)
    data class AssetInfo(val name: String, val url: String, val size: Long, val sha256: String?)
    data class Candidate(val version: String, val tag: String, val prerelease: Boolean, val asset: AssetInfo, val pageUrl: String, val updatedAt: String? = null)
    data class Ignored(val version: String, val sha256: String?)
    data class DecideInput(val installedVersion: String, val installedSha256: String?, val ignored: Ignored?, val candidate: Candidate, val manual: Boolean, val installedUpdatedAt: String? = null)
    data class Decision(val action: String, val reason: String)

    private val TAG = Regex("""^v?(\d+)\.(\d+)(?:-([0-9A-Za-z][0-9A-Za-z.-]*))?$""")
    private val ISO = Regex("""^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$""")
    private val DIGEST = Regex("^sha256:([0-9a-f]{64})$", RegexOption.IGNORE_CASE)

    fun parseTag(tag: String?): Parsed? {
        val m = TAG.matchEntire(tag ?: return null) ?: return null
        return Parsed(m.groupValues[1].toInt(), m.groupValues[2].toInt(), m.groupValues[3].ifEmpty { null })
    }

    fun compareVersions(a: String, b: String): Int {
        val x = parseTag(a) ?: throw IllegalArgumentException("unparseable version: $a")
        val y = parseTag(b) ?: throw IllegalArgumentException("unparseable version: $b")
        if (x.major != y.major) return if (x.major < y.major) -1 else 1
        if (x.minor != y.minor) return if (x.minor < y.minor) -1 else 1
        if (x.pre == y.pre) return 0
        if (x.pre == null) return 1
        if (y.pre == null) return -1
        return if (x.pre < y.pre) -1 else 1
    }

    fun parseReleases(json: String): List<GhRelease> {
        val arr = JSONArray(json)
        return (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }.map { r ->
            val assets = r.optJSONArray("assets") ?: JSONArray()
            GhRelease(
                r.optString("tag_name"), r.optBoolean("draft"), r.optBoolean("prerelease"), r.optString("html_url"),
                (0 until assets.length()).mapNotNull { assets.optJSONObject(it) }.map { a ->
                    GhAsset(a.optString("name"), a.optString("browser_download_url"), a.optLong("size"), if (a.isNull("digest")) null else a.optString("digest"), if (a.isNull("updated_at")) null else a.optString("updated_at"))
                },
            )
        }
    }

    fun pickCandidate(releases: List<GhRelease>, pattern: Regex): Candidate? {
        var best: Candidate? = null
        for (r in releases) {
            if (r.draft || parseTag(r.tag) == null) continue
            val asset = r.assets.firstOrNull { pattern.matches(it.name) } ?: continue
            val version = r.tag.removePrefix("v")
            if (best != null && compareVersions(version, best.version) <= 0) continue
            val sha = asset.digest?.let { DIGEST.matchEntire(it)?.groupValues?.get(1)?.lowercase() }
            best = Candidate(version, r.tag, r.prerelease, AssetInfo(asset.name, asset.url, asset.size, sha), r.htmlUrl, asset.updatedAt?.takeIf { ISO.matches(it) })
        }
        return best
    }

    // Gitea releases carry no digest: a "<asset>.sha256" file in the same release holds it (sha256sum output).
    fun checksumAsset(releases: List<GhRelease>, c: Candidate): GhAsset? =
        releases.firstOrNull { it.tag == c.tag }?.assets?.firstOrNull { it.name == c.asset.name + ".sha256" }

    fun parseChecksum(text: String): String? = Regex("""^\s*([0-9a-fA-F]{64})(\s|$)""").find(text)?.groupValues?.get(1)?.lowercase()

    fun decide(i: DecideInput): Decision {
        val cmp = compareVersions(i.candidate.version, i.installedVersion)
        if (cmp < 0) return Decision("none", "older")
        if (cmp == 0) {
            if (i.candidate.asset.sha256 == null) return Decision("none", "no-digest")
            if (i.installedSha256 == null) return Decision("baseline", "first-run")
            if (i.installedSha256 == i.candidate.asset.sha256) return Decision("none", "up-to-date")
            val cu = i.candidate.updatedAt
            val iu = i.installedUpdatedAt
            if (cu != null && iu != null && ISO.matches(cu) && ISO.matches(iu) && cu <= iu) return Decision("none", "not-newer")
        }
        val ig = i.ignored
        if (!i.manual && ig != null && ig.version == i.candidate.version && ig.sha256 == i.candidate.asset.sha256) return Decision("none", "ignored")
        return Decision("prompt", if (cmp > 0) "newer" else "rebuilt")
    }

    // An offer outlives the installer being opened (the user may cancel it), and ends once that build is the running one.
    fun stillOffered(c: Candidate, installedVersion: String, installedSha256: String?): Boolean {
        val cmp = compareVersions(c.version, installedVersion)
        return cmp > 0 || (cmp == 0 && c.asset.sha256 != installedSha256)
    }

    fun nextDelayMs(random: () -> Double): Long = Math.round(2 * 3_600_000 + random() * 3_600_000)
    fun nextDelayMs(random: Random): Long = nextDelayMs { random.nextDouble() }
}
