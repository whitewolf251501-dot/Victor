package com.velmora.vic.companion

import com.velmora.vic.overlay.VictorLocalAssetClient
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class CompanionMission2Test {

    @Before
    fun setup() {
        CompanionStateController.resetForTest()
    }

    @Test
    fun `valid conversation lifecycle transitions succeed`() {
        assertEquals(CompanionState.IDLE, CompanionStateController.getState())
        assertTrue(CompanionStateController.transition(CompanionState.LISTENING))
        assertEquals(CompanionMood.CURIOUS, CompanionStateController.snapshot.value.mood)

        assertTrue(CompanionStateController.transition(CompanionState.THINKING))
        assertEquals(CompanionMood.FOCUSED, CompanionStateController.snapshot.value.mood)

        assertTrue(CompanionStateController.transition(CompanionState.SPEAKING))
        assertTrue(CompanionStateController.transition(CompanionState.IDLE))
        assertEquals(CompanionMood.NEUTRAL, CompanionStateController.snapshot.value.mood)
    }

    @Test
    fun `celebrating state requires verified execution id`() {
        assertTrue(CompanionStateController.transition(CompanionState.LISTENING))
        assertTrue(CompanionStateController.transition(CompanionState.THINKING))

        // Must reject without verifiedExecutionId
        assertFalse(CompanionStateController.transition(CompanionState.CELEBRATING))
        assertEquals(CompanionState.THINKING, CompanionStateController.getState())

        // Must succeed with verifiedExecutionId
        assertTrue(
            CompanionStateController.transition(
                CompanionState.CELEBRATING,
                verifiedExecutionId = "exec-123"
            )
        )
        assertEquals("exec-123", CompanionStateController.snapshot.value.lastVerifiedExecutionId)
    }

    @Test
    fun `sleeping and waking transitions work cleanly`() {
        assertTrue(CompanionStateController.transition(CompanionState.SLEEPING))
        assertEquals(CompanionMood.SLEEPY, CompanionStateController.snapshot.value.mood)
        assertTrue(CompanionStateController.transition(CompanionState.WAKING))
        assertTrue(CompanionStateController.transition(CompanionState.IDLE))
    }

    @Test
    fun `local asset mime types cover glb and threejs esm modules`() {
        assertEquals("model/gltf-binary", VictorLocalAssetClient.resolveMimeType("models/retargeted_animations.glb"))
        assertEquals("application/javascript", VictorLocalAssetClient.resolveMimeType("three/build/three.module.js"))
        assertEquals("text/html", VictorLocalAssetClient.resolveMimeType("companion/wolf_scene.html"))
    }

    @Test
    fun `all companion states map to non-empty clip keys`() {
        for (state in CompanionState.values()) {
            val clip = CompanionStateController.clipForState(state)
            assertTrue("Clip key should not be blank for $state", clip.isNotBlank())
        }
    }
}
