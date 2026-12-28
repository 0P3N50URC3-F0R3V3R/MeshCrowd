package com.meshcrowd.app

import android.content.Context

class SettingsStore(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences("meshcrowd", Context.MODE_PRIVATE)

    var origin: String?
        get() = prefs.getString("origin", null)
        set(value) = prefs.edit().putString("origin", value).apply()

    // SHA-256 of a self-signed server certificate the user explicitly trusted (null = system trust only).
    var pin: String?
        get() = prefs.getString("pin", null)
        set(value) = prefs.edit().putString("pin", value).apply()

    var updateChecks: Boolean
        get() = prefs.getBoolean("updateChecks", true)
        set(value) = prefs.edit().putBoolean("updateChecks", value).apply()

    var updateInstalledSha256: String?
        get() = prefs.getString("updateInstalledSha256", null)
        set(value) = prefs.edit().putString("updateInstalledSha256", value).apply()

    // "<sha256> <lastUpdateTime>" of a build handed to Android's installer, which may still be cancelled.
    var updateInstalling: String?
        get() = prefs.getString("updateInstalling", null)
        set(value) = prefs.edit().putString("updateInstalling", value).apply()

    var updateInstalledAt: String?
        get() = prefs.getString("updateInstalledAt", null)
        set(value) = prefs.edit().putString("updateInstalledAt", value).apply()

    var updateApiBase: String?
        get() = prefs.getString("updateApiBase", null)
        set(value) = prefs.edit().putString("updateApiBase", value).apply()

    var updateLastCheck: Long
        get() = prefs.getLong("updateLastCheck", 0)
        set(value) = prefs.edit().putLong("updateLastCheck", value).apply()

    var updatePending: String?
        get() = prefs.getString("updatePending", null)
        set(value) = prefs.edit().putString("updatePending", value).apply()

    var updateIgnored: UpdateCheck.Ignored?
        get() = prefs.getString("updateIgnoredVersion", null)?.let { UpdateCheck.Ignored(it, prefs.getString("updateIgnoredSha", null)) }
        set(value) = prefs.edit().putString("updateIgnoredVersion", value?.version).putString("updateIgnoredSha", value?.sha256).apply()

    var pollMinutes: Int
        get() = PollScheduler.clampMinutes(prefs.getInt("pollMinutes", 15))
        set(value) = prefs.edit().putInt("pollMinutes", PollScheduler.clampMinutes(value)).apply()

    // On unless the user said otherwise, except while working Google push makes it unnecessary.
    var fastMode: Boolean
        get() = BackgroundMode.fastMode(if (prefs.contains("fastMode")) prefs.getBoolean("fastMode", true) else null, quietBackground)
        set(value) = prefs.edit().putBoolean("fastMode", value).apply()

    fun resetFastMode() = prefs.edit().remove("fastMode").apply()

    val quietBackground: Boolean get() = BackgroundMode.quiet(pushChoice, pushError)

    val keepConnection: Boolean get() = BackgroundMode.keepConnection(fastMode, quietBackground)

    var pushEnabled: Boolean
        get() = prefs.getBoolean("pushEnabled", false)
        set(value) = prefs.edit().putBoolean("pushEnabled", value).apply()

    // The UnifiedPush address the distributor gave us (also sent to the server).
    var pushEndpoint: String?
        get() = prefs.getString("pushEndpoint", null)
        set(value) = prefs.edit().putString("pushEndpoint", value).apply()

    // The push method the user picked (see PushChoice); null = never picked.
    var pushProvider: String?
        get() = prefs.getString("pushProvider", null)
        set(value) = prefs.edit().putString("pushProvider", value).apply()

    // The Google address the server currently holds for this phone.
    var googleAddress: String?
        get() = prefs.getString("googleAddress", null)
        set(value) = prefs.edit().putString("googleAddress", value).apply()

    // Why Google push is not working: "" (fine), "device" or "server".
    var pushError: String
        get() = prefs.getString("pushError", "").orEmpty()
        set(value) = prefs.edit().putString("pushError", value).apply()

    val pushChoice: String get() = PushChoice.effective(pushProvider, GooglePushImpl.supported, pushEnabled)

    // Highest outbox id already turned into a notification; 0 = never polled.
    var lastNotificationId: Long
        get() = prefs.getLong("lastNotificationId", 0L)
        set(value) = prefs.edit().putLong("lastNotificationId", value).apply()

    // Display name of the server, reported by the page once it knows it; only used to word the loading screen.
    var serverName: String?
        get() = prefs.getString("serverName", null)
        set(value) = prefs.edit().putString("serverName", value).apply()

    var knownServers: List<KnownServer>
        get() = KnownServers.fromJson(prefs.getString("knownServers", null))
        set(value) = prefs.edit().putString("knownServers", KnownServers.toJson(value)).apply()

    var swarmShow: Boolean
        get() = prefs.getBoolean("swarmShow", false)
        set(value) = prefs.edit().putBoolean("swarmShow", value).apply()

    var swarmTrackers: List<String>
        get() = prefs.getString("swarmTrackers", null)?.let { text -> try { org.json.JSONArray(text).let { a -> (0 until a.length()).map { a.getString(it) } } } catch (_: Exception) { null } } ?: DEFAULT_TRACKERS
        set(value) = prefs.edit().putString("swarmTrackers", org.json.JSONArray(value).toString()).apply()

    val configured: Boolean get() = !origin.isNullOrEmpty()

    fun clearServer() {
        prefs.edit().remove("origin").remove("pin").remove("serverName").remove("lastNotificationId").apply()
    }

    companion object {
        val DEFAULT_TRACKERS = emptyList<String>()
    }
}
