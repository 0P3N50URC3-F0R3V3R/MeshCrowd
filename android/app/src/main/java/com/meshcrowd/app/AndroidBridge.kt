package com.meshcrowd.app

import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.Settings
import android.util.Base64
import android.webkit.JavascriptInterface
import org.json.JSONObject
import java.io.ByteArrayInputStream

// window.MeshCrowdAndroid: used by the server-served mobile UI (You tab, downloads). Only the
// configured origin is ever loaded into the WebView, so these methods are not reachable by other sites.
class AndroidBridge(private val activity: MainActivity) {
    private val settings = SettingsStore(activity)

    @JavascriptInterface
    fun getSettings(): String = JSONObject()
        .put("pollMinutes", settings.pollMinutes)
        .put("fastMode", settings.fastMode)
        .put("serverUrl", settings.origin ?: "")
        .put("version", BuildConfig.VERSION_NAME)
        .put("pushEnabled", settings.pushEnabled)
        .put("pushRegistered", settings.pushEndpoint != null)
        .put("googleSupported", GooglePushImpl.supported)
        .put("pushProvider", settings.pushChoice)
        .put("googleRegistered", settings.googleAddress != null)
        .put("pushError", settings.pushError)
        .toString()

    @JavascriptInterface
    fun getUpdates(): String = JSONObject().put("enabled", settings.updateChecks).put("version", BuildConfig.VERSION_NAME).toString()

    @JavascriptInterface
    fun setUpdateChecks(on: Boolean) {
        settings.updateChecks = on
        UpdateManager.schedule(activity)
    }

    // Manual check: result shown natively (toast or the Update prompt); a manual check ignores "ignore this version".
    @JavascriptInterface
    fun checkUpdates() {
        Thread {
            val r = UpdateManager.check(activity, true)
            activity.runOnUiThread {
                when (r.status) {
                    "available" -> if (!activity.isInCall()) UpdateManager.showPrompt(activity)
                    "error" -> android.widget.Toast.makeText(activity, R.string.update_error, android.widget.Toast.LENGTH_LONG).show()
                    else -> android.widget.Toast.makeText(activity, activity.getString(R.string.update_current, BuildConfig.VERSION_NAME), android.widget.Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    @JavascriptInterface
    fun setServerName(name: String) {
        settings.serverName = name.trim().take(80).ifEmpty { null }
    }

    // The page reports which conversation is on screen, and asks for a check when something new arrived:
    // everything outside that conversation is then announced like in the background.
    @JavascriptInterface
    fun setOpenScope(scope: String) {
        NotificationPoller.openScope = scope
        NotificationHelper.cancelScope(activity, scope)
    }

    @JavascriptInterface
    fun checkNotifications() {
        val app = activity.applicationContext
        kotlin.concurrent.thread { try { NotificationPoller.poll(app) } catch (_: Exception) { /* the next check catches up */ } }
    }

    @JavascriptInterface
    fun setPollMinutes(minutes: Int) {
        settings.pollMinutes = minutes
        PollControl.apply(activity)
    }

    @JavascriptInterface
    fun setFastMode(on: Boolean) {
        // Saving the settings sheet reports the box as it is: only an actual change counts as the user's choice.
        if (on != settings.fastMode) settings.fastMode = on
        PollControl.apply(activity)
    }

    @JavascriptInterface
    fun saveFile(base64: String, name: String, mime: String): Boolean = try {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        Downloads.save(activity, name, Downloads.mimeFor(name, mime), ByteArrayInputStream(bytes))
        true
    } catch (_: Exception) {
        false
    }

    // The page asks for this while content of a protected channel is on screen.
    @JavascriptInterface
    fun setScreenProtection(on: Boolean) {
        activity.runOnUiThread { activity.setScreenProtection(on) }
    }

    // Joined/left a voice or video call: communication audio mode plus a microphone foreground service.
    @JavascriptInterface
    fun setInCall(on: Boolean) {
        activity.runOnUiThread { activity.setInCall(on) }
    }

    @JavascriptInterface
    fun setSpeaker(on: Boolean) {
        activity.runOnUiThread { CallAudio.setSpeaker(activity, on) }
    }

    // UnifiedPush: installed distributors as [{id, label}], then enable with one of them ("" = the saved or only one).
    @JavascriptInterface
    fun pushDistributors(): String {
        val arr = org.json.JSONArray()
        for (d in PushControl.distributors(activity)) arr.put(JSONObject().put("id", d.id).put("label", d.label))
        return arr.toString()
    }

    @JavascriptInterface
    fun pushEnable(distributor: String): Boolean = PushControl.enable(activity, distributor)

    @JavascriptInterface
    fun pushDisable() {
        PushControl.disable(activity)
    }

    @JavascriptInterface
    fun pushUseGoogle() {
        PushControl.useGoogle(activity.applicationContext)
    }

    @JavascriptInterface
    fun pushSync() {
        PushControl.syncGoogle(activity.applicationContext)
    }

    // Before logging out: returns once the server has forgotten this phone's Google address.
    @JavascriptInterface
    fun pushRelease() {
        PushControl.releaseGoogle(activity.applicationContext, wait = true)
    }

    @JavascriptInterface
    fun changeServer() {
        PushControl.releaseGoogle(activity.applicationContext)
        ShareShortcuts.clear(activity)
        activity.runOnUiThread { activity.startActivity(Intent(activity, SetupActivity::class.java).putExtra(SetupActivity.EXTRA_CHANGE, true)) }
    }

    private var switchAsking = false

    // Asked for by the login page's public list. Never silent: the user confirms the target host, and the
    // setup screen then probes it (https/http choice, self-signed trust) before anything is switched.
    @JavascriptInterface
    fun switchServer(url: String): Boolean {
        val origin = KnownServers.switchTarget(url, settings.knownServers) ?: return false
        ShareShortcuts.clear(activity)
        if (origin == KnownServers.normalizeOrigin(settings.origin)) return false
        synchronized(this) {
            if (switchAsking) return false
            switchAsking = true
        }
        activity.runOnUiThread { activity.confirmSwitchTo(origin) { synchronized(this) { switchAsking = false } } }
        return true
    }

    // "Send to MeshCrowd": the page asks for what another app shared (once), and says when it is done.
    @JavascriptInterface
    fun takeShare(): String = ShareStore.take()

    @JavascriptInterface
    fun setShareTargets(json: String) {
        ShareShortcuts.publish(activity, json)
    }

    @JavascriptInterface
    fun finishShare() {
        activity.runOnUiThread { activity.finishShare() }
    }

    @JavascriptInterface
    fun reload() {
        activity.runOnUiThread { activity.loadApp(null) }
    }

    // Opens the system screen where the user can exempt the app from battery optimisation.
    @JavascriptInterface
    fun openBatterySettings() {
        activity.runOnUiThread {
            val pm = activity.getSystemService(PowerManager::class.java)
            val intent = if (!pm.isIgnoringBatteryOptimizations(activity.packageName)) {
                Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).setData(Uri.parse("package:${activity.packageName}"))
            } else {
                Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            }
            try { activity.startActivity(intent) } catch (_: Exception) { /* no such settings screen on this device */ }
        }
    }

}
