package com.meshcrowd.app

import android.content.Context

object GooglePushImpl : GooglePush {
    override val supported = false
    override fun fetchAddress(context: Context, done: (String?) -> Unit) = done(null)
}
