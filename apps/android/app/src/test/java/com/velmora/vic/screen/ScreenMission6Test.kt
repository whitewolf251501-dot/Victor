package com.velmora.vic.screen

import com.velmora.vic.core.ScreenCaptureStatus
import com.velmora.vic.core.ScreenPrivacyPolicy
import com.velmora.vic.core.VictorContextStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class ScreenMission6Test {

    @Before
    fun resetContextStore() {
        VictorContextStore.setScreenContextOptedIn(false)
        VictorContextStore.resumeCapture()
        VictorContextStore.setPendingScreenshot(null)
    }

    @Test
    fun `banking upi password manager and system settings apps are excluded by default`() {
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("com.phonepe.app"))
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("net.one97.paytm"))
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("com.google.android.apps.walletnfcrel"))
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("com.x8bit.bitwarden"))
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("com.android.settings"))
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("com.sbi.yono"))
        assertFalse(ScreenPrivacyPolicy.isPackageExcluded("com.google.android.youtube"))
    }

    @Test
    fun `custom excluded packages block capture cleanly`() {
        val custom = setOf("com.private.vault")
        assertTrue(ScreenPrivacyPolicy.isPackageExcluded("com.private.vault", custom))
        assertFalse(ScreenPrivacyPolicy.isPackageExcluded("com.android.chrome", custom))
    }

    @Test
    fun `sensitive otp and card digits are redacted from captured text`() {
        val raw = "Your OTP: 482910 for card 4532 1234 5678 9012 on merchant checkout."
        val sanitized = ScreenPrivacyPolicy.sanitizeCapturedText(raw)
        assertFalse(sanitized.contains("482910"))
        assertFalse(sanitized.contains("4532 1234 5678 9012"))
        assertTrue(sanitized.contains("[REDACTED]"))
        assertTrue(sanitized.contains("[REDACTED_NUMBER]"))
    }

    @Test
    fun `screen capture defaults off and excludes observation unless opted in`() {
        assertFalse(VictorContextStore.isScreenContextOptedIn())
        assertEquals(ScreenCaptureStatus.OFF, VictorContextStore.captureStatus.value)
        assertFalse(VictorContextStore.shouldCapturePackage("com.google.android.youtube"))
        assertNull(VictorContextStore.getCurrentContextPrompt())
    }

    @Test
    fun `opted in capture pauses cleanly and blocks excluded banking apps`() {
        VictorContextStore.setScreenContextOptedIn(true)
        assertEquals(ScreenCaptureStatus.ACTIVE, VictorContextStore.captureStatus.value)
        assertTrue(VictorContextStore.shouldCapturePackage("com.google.android.youtube"))
        VictorContextStore.updateScreenContext("Watching developer tutorial", "com.google.android.youtube")
        val prompt = VictorContextStore.getCurrentContextPrompt() ?: ""
        assertTrue(prompt.contains("OBSERVATION ONLY"))
        assertTrue(prompt.contains("Watching developer tutorial"))

        // Navigating to PhonePe must clear captured text and mark EXCLUDED_APP
        assertFalse(VictorContextStore.shouldCapturePackage("com.phonepe.app"))
        assertEquals(ScreenCaptureStatus.EXCLUDED_APP, VictorContextStore.captureStatus.value)
        assertNull(VictorContextStore.getCurrentContextPrompt())

        // Temporary pause blocks capture until resumed
        VictorContextStore.pauseTemporarily(60_000L)
        assertEquals(ScreenCaptureStatus.PAUSED, VictorContextStore.captureStatus.value)
        assertFalse(VictorContextStore.shouldCapturePackage("com.google.android.youtube"))

        VictorContextStore.resumeCapture()
        assertEquals(ScreenCaptureStatus.ACTIVE, VictorContextStore.captureStatus.value)
    }
}
