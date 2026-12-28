package com.meshcrowd.app

import androidx.appcompat.app.AlertDialog
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.widget.Toast
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.FileProvider
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

// Opt-in update check against GitHub releases. Network trouble is always a silent skip; nothing installs without the user pressing Update, then Android's own installer.
object UpdateManager {
    private const val GITHUB_REPO = "0P3N50URC3-F0R3V3R/MeshCrowd"
    private val repo get() = BuildConfig.UPDATE_REPO.ifEmpty { GITHUB_REPO }
    private val pattern get() = if (BuildConfig.UPDATE_PRIVATE) UpdateCheck.PRIVATE_APK else UpdateCheck.UNIVERSAL_APK
    private const val WORK = "update-check"
    private const val NOTIF_ID = 7301
    @Volatile private var busy = false

    class CheckResult(val status: String, val candidate: UpdateCheck.Candidate?)

    fun schedule(context: Context) {
        val work = WorkManager.getInstance(context)
        if (!SettingsStore(context).updateChecks) { work.cancelUniqueWork(WORK); return }
        // Repeat 3 h with a 1 h flex window: runs 2 to 3 h after the previous run.
        val req = PeriodicWorkRequestBuilder<UpdateWorker>(3, TimeUnit.HOURS, 1, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()).build()
        work.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    // Debug builds only: lets a local fake releases server stand in for GitHub in tests.
    private fun apiBase(context: Context): String =
        (if (BuildConfig.DEBUG) SettingsStore(context).updateApiBase else null) ?: BuildConfig.UPDATE_API.ifEmpty { "https://api.github.com" }

    // The token (private build, read-only Gitea user) goes only to the host that issued it, never along a redirect to another host.
    private fun open(context: Context, url: String, timeoutMs: Int): java.net.HttpURLConnection {
        val conn = Net.open(url, null, timeoutMs = timeoutMs)
        if (BuildConfig.UPDATE_TOKEN.isNotEmpty() && java.net.URL(url).host == java.net.URL(apiBase(context)).host) conn.setRequestProperty("Authorization", "token ${BuildConfig.UPDATE_TOKEN}")
        return conn
    }

    private fun lastInstall(context: Context) = context.packageManager.getPackageInfo(context.packageName, 0).lastUpdateTime

    // The handed-over build counts as installed only once the package has actually changed.
    private fun settle(context: Context, settings: SettingsStore) {
        val (sha, before) = settings.updateInstalling?.split(' ') ?: return
        if (before == lastInstall(context).toString()) return
        settings.updateInstalledSha256 = sha
        settings.updateInstalling = null
    }

    fun check(context: Context, manual: Boolean): CheckResult {
        val settings = SettingsStore(context)
        settle(context, settings)
        return try {
            val conn = open(context, "${apiBase(context)}/repos/$repo/releases?per_page=30", 10_000)
            conn.setRequestProperty("Accept", "application/vnd.github+json")
            val body = try { if (conn.responseCode != 200) return CheckResult("error", null); conn.inputStream.bufferedReader().use { it.readText() } } finally { conn.disconnect() }
            settings.updateLastCheck = System.currentTimeMillis()
            val releases = UpdateCheck.parseReleases(body)
            var c = UpdateCheck.pickCandidate(releases, pattern) ?: return CheckResult("none", null)
            if (c.asset.sha256 == null) UpdateCheck.checksumAsset(releases, c)?.let { side -> fetchChecksum(context, side.url)?.let { c = c.copy(asset = c.asset.copy(sha256 = it)) } }
            val d = UpdateCheck.decide(UpdateCheck.DecideInput(BuildConfig.VERSION_NAME, settings.updateInstalledSha256, settings.updateIgnored, c, manual, settings.updateInstalledAt))
            when (d.action) {
                "baseline" -> { settings.updateInstalledSha256 = c.asset.sha256; settings.updateInstalledAt = c.updatedAt; CheckResult("up-to-date", null) }
                "prompt" -> { settings.updatePending = pendingJson(c); CheckResult("available", c) }
                else -> { if (d.reason == "up-to-date" && c.updatedAt != null && settings.updateInstalledAt != c.updatedAt) settings.updateInstalledAt = c.updatedAt; if (d.reason != "ignored") settings.updatePending = null; CheckResult(if (d.reason == "no-digest" || d.reason == "ignored") "none" else "up-to-date", null) }
            }
        } catch (_: Exception) { CheckResult("error", null) }
    }

    private fun fetchChecksum(context: Context, url: String): String? = try {
        val conn = open(context, url, 10_000)
        try { if (conn.responseCode == 200) UpdateCheck.parseChecksum(conn.inputStream.bufferedReader().use { it.readText() }) else null } finally { conn.disconnect() }
    } catch (_: Exception) { null }

    private fun pendingJson(c: UpdateCheck.Candidate) = JSONObject().put("version", c.version).put("tag", c.tag).put("prerelease", c.prerelease)
        .put("name", c.asset.name).put("url", c.asset.url).put("size", c.asset.size).put("sha256", c.asset.sha256 ?: JSONObject.NULL).put("page", c.pageUrl).toString()

    fun pending(context: Context): UpdateCheck.Candidate? = try {
        SettingsStore(context).updatePending?.let { JSONObject(it) }?.let { o ->
            UpdateCheck.Candidate(o.getString("version"), o.getString("tag"), o.getBoolean("prerelease"),
                UpdateCheck.AssetInfo(o.getString("name"), o.getString("url"), o.getLong("size"), if (o.isNull("sha256")) null else o.getString("sha256")), o.getString("page"))
        }
    } catch (_: Exception) { null }

    fun notifyAvailable(context: Context, c: UpdateCheck.Candidate) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
        val n = NotificationCompat.Builder(context, NotificationHelper.CHANNEL_DOWNLOADS).setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.update_title, c.version)).setContentText(context.getString(R.string.update_notif_text))
            .setAutoCancel(true).setContentIntent(NotificationHelper.openAppIntent(context, null, NOTIF_ID)).build()
        @Suppress("MissingPermission")
        NotificationManagerCompat.from(context).notify(NOTIF_ID, n)
    }

    // Shown from the foreground activity only; never while a call is running.
    fun showPrompt(activity: MainActivity) {
        val c = pending(activity) ?: return
        val settings = SettingsStore(activity)
        NotificationManagerCompat.from(activity).cancel(NOTIF_ID)
        settle(activity, settings)
        if (!UpdateCheck.stillOffered(c, BuildConfig.VERSION_NAME, settings.updateInstalledSha256)) { settings.updatePending = null; return }
        AlertDialog.Builder(activity).setTitle(activity.getString(R.string.update_title, c.version + if (c.prerelease) " (pre-release)" else ""))
            .setMessage(activity.getString(R.string.update_message))
            .setPositiveButton(R.string.update_yes) { _, _ -> install(activity, c) }
            .setNegativeButton(R.string.update_no) { _, _ -> }
            .setNeutralButton(R.string.update_ignore) { _, _ -> settings.updateIgnored = UpdateCheck.Ignored(c.version, c.asset.sha256); settings.updatePending = null }
            .show()
    }

    private fun install(activity: MainActivity, c: UpdateCheck.Candidate) {
        if (c.asset.sha256 == null) { activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(c.pageUrl))); return }
        // Without this permission Android drops the install after its settings page; ask first, the offer returns with the app.
        if (!activity.packageManager.canRequestPackageInstalls()) {
            activity.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${activity.packageName}")))
            return
        }
        if (busy) return
        busy = true
        Toast.makeText(activity, R.string.update_downloading, Toast.LENGTH_LONG).show()
        Thread {
            val file = try { download(activity, c) } catch (_: Exception) { null }
            busy = false
            activity.runOnUiThread {
                if (file == null) { Toast.makeText(activity, R.string.update_failed, Toast.LENGTH_LONG).show(); return@runOnUiThread }
                SettingsStore(activity).updateInstalling = "${c.asset.sha256} ${lastInstall(activity)}"
                val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.files", file)
                activity.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }.start()
    }

    private fun download(context: Context, c: UpdateCheck.Candidate): File? {
        val dir = File(context.cacheDir, "updates").apply { deleteRecursively(); mkdirs() }
        val out = File(dir, "update.apk")
        var url = c.asset.url
        val md = MessageDigest.getInstance("SHA-256")
        // GitHub answers with a redirect to its CDN; follow a few by hand because Net.open does not.
        repeat(5) {
            val conn = open(context, url, 30_000)
            conn.setRequestProperty("Accept", "application/octet-stream")
            try {
                val code = conn.responseCode
                if (code in 301..308) { url = java.net.URL(java.net.URL(url), conn.getHeaderField("Location") ?: return null).toString(); return@repeat }
                if (code != 200) return null
                conn.inputStream.use { input -> out.outputStream().use { o ->
                    val buf = ByteArray(16384)
                    while (true) { val n = input.read(buf); if (n < 0) break; md.update(buf, 0, n); o.write(buf, 0, n) }
                } }
                val hex = md.digest().joinToString("") { "%02x".format(it) }
                // Another package (the other build variant) would install beside this app instead of updating it.
                if (hex != c.asset.sha256 || context.packageManager.getPackageArchiveInfo(out.path, 0)?.packageName != context.packageName) { out.delete(); return null }
                return out
            } finally { conn.disconnect() }
        }
        return null
    }
}

class UpdateWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        if (!SettingsStore(applicationContext).updateChecks) return Result.success()
        val r = UpdateManager.check(applicationContext, false)
        if (r.status == "available" && r.candidate != null && !NotificationPoller.appVisible) UpdateManager.notifyAvailable(applicationContext, r.candidate)
        return Result.success()
    }
}
