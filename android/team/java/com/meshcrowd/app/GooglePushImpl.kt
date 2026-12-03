package com.meshcrowd.app

import android.content.Context
import com.google.firebase.messaging.FirebaseMessaging

object GooglePushImpl : GooglePush {
    override val supported = true

    override fun fetchAddress(context: Context, done: (String?) -> Unit) {
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task -> done(if (task.isSuccessful) "fcm:${task.result}" else null) }
        } catch (_: Exception) {
            done(null)
        }
    }
}
