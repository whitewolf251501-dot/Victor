package com.velmora.vic.voice

import com.velmora.vic.companion.CompanionState
import com.velmora.vic.companion.CompanionStateController
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class VoiceMission3Test {

    @Before
    fun setup() {
        VoiceSessionCoordinator.resetForTest()
        CompanionStateController.resetForTest()
    }

    @Test
    fun `wake word parser accepts hey victor and rejects unk or partial noise`() {
        val heyFinal = WakeWordDetectorParser.extractTranscript("""{"text":"hey victor"}""", isFinal = true)
        assertEquals("hey victor", heyFinal)
        assertTrue(WakeWordDetectorParser.isWakePhraseMatch(heyFinal, isFinal = true))

        val heyPartial = WakeWordDetectorParser.extractTranscript("""{"partial":"hey victor"}""", isFinal = false)
        assertTrue(WakeWordDetectorParser.isWakePhraseMatch(heyPartial, isFinal = false))

        // Bare "victor" in partial is rejected to cut false positives; accepted in final
        assertFalse(WakeWordDetectorParser.isWakePhraseMatch("victor", isFinal = false))
        assertTrue(WakeWordDetectorParser.isWakePhraseMatch("victor", isFinal = true))

        val unk = WakeWordDetectorParser.extractTranscript("""{"text":"[unk]"}""", isFinal = true)
        assertFalse(WakeWordDetectorParser.isWakePhraseMatch(unk, isFinal = true))
    }

    @Test
    fun `pcm rms and sensitivity threshold scale monotonically`() {
        val silence = ShortArray(256) { 0 }
        assertEquals(0.0, WakeWordDetectorParser.computePcmRms(silence, silence.size), 0.001)

        val speech = ShortArray(256) { 1200 }
        assertEquals(1200.0, WakeWordDetectorParser.computePcmRms(speech, speech.size), 0.001)

        val lowSensThresh = WakeWordDetectorParser.rmsThresholdForSensitivity(0.25f)
        val highSensThresh = WakeWordDetectorParser.rmsThresholdForSensitivity(0.90f)
        assertTrue(lowSensThresh > highSensThresh)
    }

    @Test
    fun `cooldown prevents duplicate wake activations`() {
        assertTrue(WakeWordDetectorParser.canTrigger(nowMs = 5000L, lastTriggerMs = 0L, cooldownMs = 2500L))
        assertFalse(WakeWordDetectorParser.canTrigger(nowMs = 6000L, lastTriggerMs = 5000L, cooldownMs = 2500L))
        assertTrue(WakeWordDetectorParser.canTrigger(nowMs = 7600L, lastTriggerMs = 5000L, cooldownMs = 2500L))
    }

    @Test
    fun `voice session coordinator prevents duplicate concurrent activation and pauses wake word`() {
        var paused = 0
        var resumed = 0
        VoiceSessionCoordinator.onPauseWakeWordRequested = { paused++ }
        VoiceSessionCoordinator.onResumeWakeWordRequested = { resumed++ }
        VoiceSessionCoordinator.setWakeWordActive(true)

        assertTrue(VoiceSessionCoordinator.tryBeginVoiceSession("overlay", nowMs = 2000L))
        assertEquals(1, paused)
        assertEquals(VoicePipelineState.LISTENING, VoiceSessionCoordinator.snapshot.value.pipelineState)
        assertEquals(CompanionState.LISTENING, CompanionStateController.getState())

        // Second overlapping activation must be blocked
        assertFalse(VoiceSessionCoordinator.tryBeginVoiceSession("chat", nowMs = 2100L))

        VoiceSessionCoordinator.onThinking("open youtube")
        assertEquals(VoicePipelineState.THINKING, VoiceSessionCoordinator.snapshot.value.pipelineState)

        VoiceSessionCoordinator.onSpeakingStarted()
        assertEquals(VoicePipelineState.SPEAKING, VoiceSessionCoordinator.snapshot.value.pipelineState)

        VoiceSessionCoordinator.onSpeakingFinished()
        assertEquals(VoicePipelineState.WAKE_LISTENING, VoiceSessionCoordinator.snapshot.value.pipelineState)
        assertEquals(1, resumed)
    }

    @Test
    fun `cleanTextForSpeech strips markdown formatting cleanly`() {
        val cleaned = VoiceOutputManager.cleanTextForSpeech("**Hello** [Victor](https://example.com)\n• Item 1")
        assertEquals("Hello Victor. , Item 1", cleaned)
    }
}
