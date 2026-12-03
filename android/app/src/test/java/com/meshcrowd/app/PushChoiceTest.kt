package com.meshcrowd.app

import org.junit.Assert.assertEquals
import org.junit.Test

class PushChoiceTest {
    @Test fun googleIsTheDefaultWhereSupported() = assertEquals("google", PushChoice.effective(null, true, false))
    @Test fun theUsersChoiceWins() {
        assertEquals("off", PushChoice.effective("off", true, false))
        assertEquals("unifiedpush", PushChoice.effective("unifiedpush", true, false))
        assertEquals("google", PushChoice.effective("google", true, true))
    }
    @Test fun anExistingUnifiedPushUserStaysOnIt() = assertEquals("unifiedpush", PushChoice.effective(null, true, true))
    @Test fun aBuildWithoutGoogleNeverChoosesIt() {
        assertEquals("off", PushChoice.effective(null, false, false))
        assertEquals("unifiedpush", PushChoice.effective(null, false, true))
        assertEquals("off", PushChoice.effective("google", false, false))
    }
}
