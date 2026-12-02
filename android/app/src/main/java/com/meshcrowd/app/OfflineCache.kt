package com.meshcrowd.app

// With no usable network, or once the server failed to answer for the app page, the WebView serves what it
// loaded before (page, scripts, styles) instead of waiting for a network that is not there.
object OfflineCache {
    fun preferCache(hasNetwork: Boolean, serverFailed: Boolean) = !hasNetwork || serverFailed
}
