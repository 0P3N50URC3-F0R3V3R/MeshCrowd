package com.meshcrowd.app

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

// A Google push carries no content: it only triggers one normal notification check.
class TeamMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        PushControl.registerGoogle(applicationContext, "fcm:$token")
    }

    override fun onMessageReceived(message: RemoteMessage) {
        try { NotificationPoller.poll(applicationContext) } catch (_: Exception) { /* the periodic check still runs */ }
    }
}
