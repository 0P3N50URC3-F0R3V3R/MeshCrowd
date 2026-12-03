package com.meshcrowd.app

// What has to keep running in the background, with its permanent notification.
object BackgroundMode {
    // Google push that is working wakes the phone by itself, so nothing needs to stay running.
    fun quiet(pushChoice: String, pushError: String) = pushChoice == PushChoice.GOOGLE && pushError.isEmpty()

    fun fastMode(stored: Boolean?, quiet: Boolean) = stored ?: !quiet

    fun keepConnection(fastMode: Boolean, quiet: Boolean) = fastMode || !quiet
}
