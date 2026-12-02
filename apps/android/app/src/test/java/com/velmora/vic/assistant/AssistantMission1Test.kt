package com.velmora.vic.assistant

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AssistantMission1Test {

    @Test
    fun `isPackageDefaultAssistantComponent detects exact package or component prefix`() {
        assertTrue(
            AssistantRoleHelper.isPackageDefaultAssistantComponent(
                "com.velmora.vic/com.velmora.vic.assistant.VictorVoiceInteractionService",
                "com.velmora.vic"
            )
        )
        assertTrue(
            AssistantRoleHelper.isPackageDefaultAssistantComponent(
                "com.velmora.vic",
                "com.velmora.vic"
            )
        )
        assertFalse(
            AssistantRoleHelper.isPackageDefaultAssistantComponent(
                "com.google.android.googlequicksearchbox/com.google.android.voiceinteraction.GsaVoiceInteractionService",
                "com.velmora.vic"
            )
        )
        assertFalse(
            AssistantRoleHelper.isPackageDefaultAssistantComponent(null, "com.velmora.vic")
        )
    }

    @Test
    fun `decideInvocationTarget enforces authentication before waking overlay`() {
        assertEquals(
            AssistantInvocationTarget.REQUIRE_AUTH,
            AssistantInvocationRouter.decideInvocationTarget(
                isAuthenticated = false,
                hasOverlayPermission = true
            )
        )
        assertEquals(
            AssistantInvocationTarget.REQUIRE_AUTH,
            AssistantInvocationRouter.decideInvocationTarget(
                isAuthenticated = false,
                hasOverlayPermission = false
            )
        )
    }

    @Test
    fun `decideInvocationTarget wakes overlay when authenticated and overlay granted`() {
        assertEquals(
            AssistantInvocationTarget.WAKE_OVERLAY_HUD,
            AssistantInvocationRouter.decideInvocationTarget(
                isAuthenticated = true,
                hasOverlayPermission = true
            )
        )
    }

    @Test
    fun `decideInvocationTarget falls back to in-app assistant when overlay missing`() {
        assertEquals(
            AssistantInvocationTarget.OPEN_IN_APP_ASSISTANT,
            AssistantInvocationRouter.decideInvocationTarget(
                isAuthenticated = true,
                hasOverlayPermission = false
            )
        )
    }

    @Test
    fun `selectExternalRecognitionComponent excludes own package to prevent self recursion`() {
        val ownPkg = "com.velmora.vic"
        val selfOnly = listOf(
            VictorRecognitionService.RecognitionServiceCandidate(
                ownPkg,
                "$ownPkg.assistant.VictorRecognitionService"
            )
        )
        assertNull(VictorRecognitionService.selectExternalRecognitionComponent(selfOnly, ownPkg))

        val mixed = listOf(
            VictorRecognitionService.RecognitionServiceCandidate(
                ownPkg,
                "$ownPkg.assistant.VictorRecognitionService"
            ),
            VictorRecognitionService.RecognitionServiceCandidate(
                "com.vendor.speech",
                "com.vendor.speech.Service"
            ),
            VictorRecognitionService.RecognitionServiceCandidate(
                "com.google.android.tts",
                "com.google.android.apps.speech.tts.googletts.service.GoogleTTSRecognitionService"
            )
        )
        val selected = VictorRecognitionService.selectExternalRecognitionComponent(mixed, ownPkg)
        assertEquals("com.google.android.tts", selected?.packageName)
    }

    @Test
    fun `extractAssistBundleArgs handles null bundle safely`() {
        val (q, pkg) = AssistantInvocationRouter.extractAssistBundleArgs(null)
        assertNull(q)
        assertNull(pkg)
    }
}
