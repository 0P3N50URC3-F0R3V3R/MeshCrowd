package com.meshcrowd.app

import android.content.Context

// Google push, supplied per build as GooglePushImpl: the published build has one that supports nothing.
interface GooglePush {
    val supported: Boolean

    // Hands over this phone's address ("fcm:<token>"), or null when Google push does not work here.
    fun fetchAddress(context: Context, done: (String?) -> Unit)
}
