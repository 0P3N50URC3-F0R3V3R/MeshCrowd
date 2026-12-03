package com.meshcrowd.app

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BackgroundModeTest {
    @Test fun workingGooglePushNeedsNoPermanentNotification() {
        val quiet = BackgroundMode.quiet("google", "")
        assertFalse(BackgroundMode.fastMode(null, quiet))
        assertFalse(BackgroundMode.keepConnection(BackgroundMode.fastMode(null, quiet), quiet))
    }

    @Test fun fastModeTheUserTurnedOnStillApplies() {
        assertTrue(BackgroundMode.fastMode(true, true))
        assertTrue(BackgroundMode.keepConnection(true, true))
    }

    @Test fun otherMethodsAndBrokenGooglePushBehaveAsBefore() {
        for (quiet in listOf(BackgroundMode.quiet("off", ""), BackgroundMode.quiet("unifiedpush", ""), BackgroundMode.quiet("google", "device"), BackgroundMode.quiet("google", "server"))) {
            assertFalse(quiet)
            assertTrue(BackgroundMode.fastMode(null, quiet))
            assertFalse(BackgroundMode.fastMode(false, quiet))
            assertTrue(BackgroundMode.keepConnection(false, quiet))
        }
    }
}
