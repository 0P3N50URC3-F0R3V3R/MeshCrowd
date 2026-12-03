package com.meshcrowd.app

// Which push method is in use, from what the user picked (if anything) and what this build can do.
object PushChoice {
    const val GOOGLE = "google"
    const val UNIFIED = "unifiedpush"
    const val OFF = "off"

    fun effective(stored: String?, googleSupported: Boolean, unifiedEnabled: Boolean): String = when {
        stored == OFF || stored == UNIFIED -> stored
        stored == GOOGLE && googleSupported -> GOOGLE
        unifiedEnabled -> UNIFIED
        googleSupported -> GOOGLE
        else -> OFF
    }
}
