package com.meshcrowd.app

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.app.NotificationManager
import android.content.pm.ServiceInfo
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

// Held while the app is in the background so the process keeps its priority and the CPU and Wi-Fi stay awake:
// the page's websocket then stays connected and the app is already current when the user returns.
class ConnectionService : Service() {
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null
    private val status = ConnectionStatus()
    private var shown = ConnectionStatus.State.CONNECTED
    @Volatile private var running = false
    private var probe: Thread? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        NotificationHelper.createChannels(this)
        val n = buildNotification(shown)
        if (Build.VERSION.SDK_INT >= 34) startForeground(SERVICE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        else startForeground(SERVICE_ID, n)
        if (wakeLock == null) {
            wakeLock = getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "meshcrowd:connection").apply { setReferenceCounted(false); acquire() }
        }
        if (wifiLock == null) {
            @Suppress("DEPRECATION")
            wifiLock = (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
                .createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "meshcrowd:connection").apply { setReferenceCounted(false); acquire() }
        }
        watchNetwork()
        startProbing()
        return START_NOT_STICKY
    }

    private fun buildNotification(state: ConnectionStatus.State): Notification {
        val (title, text) = when (state) {
            ConnectionStatus.State.CONNECTED -> R.string.connection_title to R.string.connection_text
            ConnectionStatus.State.NO_SERVER -> R.string.connection_offline_title to R.string.connection_noserver_text
            ConnectionStatus.State.NO_NETWORK -> R.string.connection_offline_title to R.string.connection_offline_text
        }
        return NotificationCompat.Builder(this, NotificationHelper.CHANNEL_SERVICE)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle(getString(title))
        .setContentText(getString(text))
        .setOngoing(true)
        .setShowWhen(false)
        .setPriority(NotificationCompat.PRIORITY_LOW)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .setContentIntent(NotificationHelper.openAppIntent(this, null, 4713))
        .build()
    }

    private fun hasNetwork(cm: ConnectivityManager): Boolean {
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun serverAnswers(): Boolean {
        val settings = SettingsStore(this)
        val origin = settings.origin ?: return false
        return try {
            val conn = Net.open("$origin/instance/icon", settings.pin, timeoutMs = PROBE_TIMEOUT_MS)
            try { ConnectionStatus.isServerAnswer(conn.responseCode) } finally { conn.disconnect() }
        } catch (_: Exception) {
            false
        }
    }

    // The notification must follow the server, not just the phone's network, so the server is asked directly.
    private fun startProbing() {
        if (running) { probe?.interrupt(); return }
        running = true
        val cm = getSystemService(ConnectivityManager::class.java)
        probe = Thread {
            while (running) {
                val now = status.report(serverAnswers(), hasNetwork(cm))
                if (running && now != shown) {
                    shown = now
                    getSystemService(NotificationManager::class.java).notify(SERVICE_ID, buildNotification(now))
                }
                try { Thread.sleep(if (status.failing) RETRY_MS else PROBE_MS) } catch (_: InterruptedException) { /* network changed or stopping */ }
            }
        }.also { it.isDaemon = true; it.start() }
    }

    private fun watchNetwork() {
        if (networkCallback != null) return
        val cm = getSystemService(ConnectivityManager::class.java)
        val cb = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) { probe?.interrupt() }
            override fun onLost(network: Network) { probe?.interrupt() }
        }
        try { cm.registerDefaultNetworkCallback(cb); networkCallback = cb } catch (_: Exception) { /* keep the static notification */ }
    }

    override fun onDestroy() {
        running = false
        probe?.interrupt()
        networkCallback?.let { try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) } catch (_: Exception) { /* already gone */ } }
        networkCallback = null
        wakeLock?.let { if (it.isHeld) it.release() }
        wifiLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
        wifiLock = null
        super.onDestroy()
    }

    private companion object {
        const val SERVICE_ID = 4713
        const val PROBE_MS = 20_000L
        const val RETRY_MS = 5_000L
        const val PROBE_TIMEOUT_MS = 6000
    }
}
