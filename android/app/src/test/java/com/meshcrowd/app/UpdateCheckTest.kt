package com.meshcrowd.app

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

// The cases live in scripts/updater-vectors.json, shared with the JS and C# copies of this logic.
class UpdateCheckTest {
    private val vectors = JSONObject(File("../../scripts/updater-vectors.json").readText())

    private fun JSONObject.strOrNull(key: String): String? = if (isNull(key)) null else getString(key)

    private fun candidateOf(o: JSONObject) = UpdateCheck.Candidate(
        o.getString("version"), o.getString("tag"), o.getBoolean("prerelease"),
        UpdateCheck.AssetInfo(o.getJSONObject("asset").getString("name"), o.getJSONObject("asset").getString("url"), o.getJSONObject("asset").getLong("size"), o.getJSONObject("asset").strOrNull("sha256")),
        o.getString("pageUrl"), o.strOrNull("updatedAt"),
    )

    @Test fun compareVersions() {
        val arr = vectors.getJSONArray("compare")
        for (i in 0 until arr.length()) {
            val c = arr.getJSONObject(i)
            assertEquals("${c.getString("a")} vs ${c.getString("b")}", c.getInt("expect"), UpdateCheck.compareVersions(c.getString("a"), c.getString("b")))
        }
    }

    @Test fun parseTag() {
        val arr = vectors.getJSONArray("parse")
        for (i in 0 until arr.length()) {
            val c = arr.getJSONObject(i)
            assertEquals(c.getString("tag"), c.getBoolean("expect"), UpdateCheck.parseTag(c.getString("tag")) != null)
        }
    }

    @Test fun pickCandidate() {
        val arr = vectors.getJSONArray("pick")
        for (i in 0 until arr.length()) {
            val c = arr.getJSONObject(i)
            val got = UpdateCheck.pickCandidate(UpdateCheck.parseReleases(c.getJSONArray("releases").toString()), Regex(c.getString("pattern")))
            if (c.isNull("expect")) assertNull(c.getString("name"), got) else assertEquals(c.getString("name"), candidateOf(c.getJSONObject("expect")), got)
        }
    }

    @Test fun decide() {
        val arr = vectors.getJSONArray("decide")
        for (i in 0 until arr.length()) {
            val c = arr.getJSONObject(i)
            val inp = c.getJSONObject("input")
            val ig = if (inp.isNull("ignored")) null else UpdateCheck.Ignored(inp.getJSONObject("ignored").getString("version"), inp.getJSONObject("ignored").strOrNull("sha256"))
            val d = UpdateCheck.decide(UpdateCheck.DecideInput(inp.getString("installedVersion"), inp.strOrNull("installedSha256"), ig, candidateOf(inp.getJSONObject("candidate")), inp.getBoolean("manual"), inp.strOrNull("installedUpdatedAt")))
            assertEquals(c.getString("name"), c.getJSONObject("expect").getString("action"), d.action)
        }
    }

    @Test fun nextDelaySpansTwoToThreeHours() {
        assertEquals(7_200_000L, UpdateCheck.nextDelayMs { 0.0 })
        assertEquals(10_800_000L, UpdateCheck.nextDelayMs { 1.0 })
        assertTrue(UpdateCheck.nextDelayMs { Random.nextDouble() } in 7_200_000L..10_800_000L)
    }

    private fun giteaRelease() = UpdateCheck.parseReleases(JSONArray().put(JSONObject().put("tag_name", "v3.33").put("draft", false).put("prerelease", false).put("html_url", "x")
        .put("assets", JSONArray()
            .put(JSONObject().put("name", "MeshCrowd-3-33-private.apk").put("browser_download_url", "https://g/a.apk").put("size", 1))
            .put(JSONObject().put("name", "MeshCrowd-3-33-private.apk.sha256").put("browser_download_url", "https://g/a.sha256").put("size", 1)))).toString())

    @Test fun giteaAssetWithoutDigestHasASidecarChecksum() {
        val releases = giteaRelease()
        val c = UpdateCheck.pickCandidate(releases, UpdateCheck.PRIVATE_APK)!!
        assertNull(c.asset.sha256)
        assertEquals("https://g/a.sha256", UpdateCheck.checksumAsset(releases, c)?.url)
    }

    @Test fun checksumFileIsParsedLikeSha256sumOutput() {
        val hex = "a".repeat(64)
        assertEquals(hex, UpdateCheck.parseChecksum("$hex  MeshCrowd-3-33-private.apk" + "\n"))
        assertEquals(hex, UpdateCheck.parseChecksum(hex.uppercase()))
        assertNull(UpdateCheck.parseChecksum("not a hash"))
        assertNull(UpdateCheck.parseChecksum(""))
    }

    @Test fun privateApkNeverMatchesTheUniversalPattern() {
        val releases = UpdateCheck.parseReleases(JSONArray().put(JSONObject().put("tag_name", "v3.33").put("draft", false).put("prerelease", false).put("html_url", "x")
            .put("assets", JSONArray().put(JSONObject().put("name", "MeshCrowd-3-33-private.apk").put("browser_download_url", "u").put("size", 1).put("digest", JSONObject.NULL)))).toString())
        assertNull(UpdateCheck.pickCandidate(releases, UpdateCheck.UNIVERSAL_APK))
    }

    @Test fun anOfferLastsUntilThatBuildIsRunning() {
        val c = UpdateCheck.Candidate("3.35", "v3.35", false, UpdateCheck.AssetInfo("a", "u", 1, "new"), "p")
        assertTrue(UpdateCheck.stillOffered(c, "3.34", "new"))
        assertTrue(UpdateCheck.stillOffered(c, "3.35", "old"))
        assertTrue(!UpdateCheck.stillOffered(c, "3.35", "new"))
        assertTrue(!UpdateCheck.stillOffered(c, "3.36", "old"))
    }
}
