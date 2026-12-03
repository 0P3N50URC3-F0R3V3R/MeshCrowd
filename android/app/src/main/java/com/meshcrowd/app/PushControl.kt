package com.meshcrowd.app

import android.content.Context
import android.content.pm.PackageManager
import android.webkit.CookieManager
import org.json.JSONObject
import org.unifiedpush.android.connector.UnifiedPush
import kotlin.concurrent.thread

// UnifiedPush as a third way to get notifications next to the periodic check and fast mode. The distributor
// app (for example ntfy) holds the connection; the server only sends it a "wake up" and the app then
// fetches the real notifications itself with its own session, so no message text goes through the distributor.
object PushControl {
    class Distributor(val id: String, val label: String)

    fun distributors(context: Context): List<Distributor> {
        val pm = context.packageManager
        return UnifiedPush.getDistributors(context).map { id ->
            val label = try { pm.getApplicationLabel(pm.getApplicationInfo(id, 0)).toString() } catch (_: PackageManager.NameNotFoundException) { id }
            Distributor(id, label)
        }
    }

    // Registers with the chosen distributor (or the saved/only one). False when there is none to use yet.
    fun enable(context: Context, distributor: String?): Boolean {
        val settings = SettingsStore(context)
        if (!distributor.isNullOrEmpty()) {
            UnifiedPush.saveDistributor(context, distributor)
        } else if (UnifiedPush.getSavedDistributor(context) == null) {
            val all = UnifiedPush.getDistributors(context)
            if (all.size != 1) return false
            UnifiedPush.saveDistributor(context, all[0])
        }
        settings.pushEnabled = true
        settings.pushProvider = PushChoice.UNIFIED
        UnifiedPush.register(context)
        releaseGoogle(context)
        PollControl.apply(context)
        return true
    }

    fun disable(context: Context) {
        SettingsStore(context).pushProvider = PushChoice.OFF
        dropUnified(context)
        releaseGoogle(context)
        PollControl.apply(context)
    }

    private fun dropUnified(context: Context) {
        val settings = SettingsStore(context)
        val endpoint = settings.pushEndpoint
        settings.pushEnabled = false
        settings.pushEndpoint = null
        try { UnifiedPush.unregister(context) } catch (_: Exception) { /* nothing registered */ }
        if (endpoint != null) thread { sendToServer(context, "DELETE", endpoint) }
    }

    fun useGoogle(context: Context) {
        dropUnified(context)
        val settings = SettingsStore(context)
        settings.pushProvider = PushChoice.GOOGLE
        settings.pushError = ""
        settings.resetFastMode()
        PollControl.apply(context)
        syncGoogle(context)
    }

    // Registers (again) with the server when Google is the method in use. Safe to call often.
    fun syncGoogle(context: Context) {
        val app = context.applicationContext
        val settings = SettingsStore(app)
        if (!GooglePushImpl.supported || settings.pushChoice != PushChoice.GOOGLE) return
        GooglePushImpl.fetchAddress(app) { address -> thread { registerGoogle(app, address) } }
    }

    @Synchronized
    fun registerGoogle(context: Context, address: String?) {
        val wasQuiet = SettingsStore(context).quietBackground
        storeGoogle(context, address)
        // Google push broke or recovered: bring the fallback back, or retire it.
        if (SettingsStore(context).quietBackground != wasQuiet) PollControl.apply(context)
    }

    private fun storeGoogle(context: Context, address: String?) {
        val settings = SettingsStore(context)
        if (settings.pushChoice != PushChoice.GOOGLE) return
        if (address == null) {
            settings.pushError = "device"
            return
        }
        val old = settings.googleAddress
        val code = request(context, "PUT", address)
        if (code in 200..299) {
            settings.googleAddress = address
            settings.pushError = ""
            if (old != null && old != address) request(context, "DELETE", old)
        } else if (code != 0 && code != 401) {
            settings.googleAddress = null
            settings.pushError = "server"
        }
    }

    // Takes this phone's Google address off the current server. The server, certificate and session are read
    // before returning, so the caller may switch server or log out right after; `wait` blocks until it is sent.
    @Synchronized
    fun releaseGoogle(context: Context, wait: Boolean = false) {
        val settings = SettingsStore(context)
        val address = settings.googleAddress ?: return
        settings.googleAddress = null
        val send = prepare(context, "DELETE", address) ?: return
        val worker = thread { send() }
        if (wait) worker.join()
    }

    // Tells the MeshCrowd server where to wake this phone. Retried by the next registration if it fails.
    fun sendToServer(context: Context, method: String, endpoint: String): Boolean = request(context, method, endpoint) in 200..299

    // The HTTP status, or 0 when nothing could be sent.
    private fun request(context: Context, method: String, endpoint: String): Int = prepare(context, method, endpoint)?.invoke() ?: 0

    private fun prepare(context: Context, method: String, endpoint: String): (() -> Int)? {
        val settings = SettingsStore(context)
        val origin = settings.origin ?: return null
        val cookie = CookieManager.getInstance().getCookie(origin)
        if (cookie.isNullOrEmpty()) return null
        val pin = settings.pin
        val body = JSONObject().put("endpoint", endpoint).put("label", android.os.Build.MODEL ?: "Android").toString()
        return { try { Net.send(method, "$origin/api/push/endpoint", pin, cookie, body).code } catch (_: Exception) { 0 } }
    }
}
