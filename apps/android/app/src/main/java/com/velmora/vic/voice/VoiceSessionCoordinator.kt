package com.velmora.vic.voice

import android.os.Handler
import android.os.Looper
import com.velmora.vic.companion.CompanionState
import com.velmora.vic.companion.CompanionStateController
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.util.concurrent.atomic.AtomicLong

enum class VoicePipelineState {
    IDLE,
    WAKE_LISTENING,
    LISTENING,
    THINKING,
    SPEAKING,
    INTERRUPTED,
    ERROR
}

data class VoiceLatencyMetrics(
    val sttMs: Long? = null,
    val chatFirstTokenMs: Long? = null,
    val chatTotalMs: Long? = null,
    val ttsStartMs: Long? = null,
    val totalMs: Long? = null
)

data class VoiceCoordinatorSnapshot(
    val pipelineState: VoicePipelineState = VoicePipelineState.IDLE,
    val activeSource: String? = null,
    val lastTranscript: String = "",
    val lastError: String? = null,
    val wakeWordActive: Boolean = false,
    val handsFreeMode: Boolean = false,
    val latency: VoiceLatencyMetrics = VoiceLatencyMetrics()
)

/**
 * Coordinates voice input, TTS output (with barge-in), and optional wake-word activation
 * across overlay, assistant sessions, and in-app chat to eliminate duplicate activations
 * and microphone contention.
 */
object VoiceSessionCoordinator {

    private val _snapshot = MutableStateFlow(VoiceCoordinatorSnapshot())
    val snapshot: StateFlow<VoiceCoordinatorSnapshot> = _snapshot.asStateFlow()

    private val lastActivationAtMs = AtomicLong(0L)
    private const val MIN_ACTIVATION_DEBOUNCE_MS = 1200L

    @Volatile
    var onPauseWakeWordRequested: (() -> Unit)? = null

    @Volatile
    var onResumeWakeWordRequested: (() -> Unit)? = null

    @Volatile
    var onContinueConversationRequested: (() -> Unit)? = null

    fun setHandsFreeMode(enabled: Boolean) {
        _snapshot.update { it.copy(handsFreeMode = enabled) }
        if (!enabled) {
            onSessionCancelledOrIdle()
        }
    }

    fun recordLatency(
        sttMs: Long? = null,
        chatFirstTokenMs: Long? = null,
        chatTotalMs: Long? = null,
        ttsStartMs: Long? = null,
        totalMs: Long? = null
    ) {
        _snapshot.update { cur ->
            cur.copy(
                latency = cur.latency.copy(
                    sttMs = sttMs ?: cur.latency.sttMs,
                    chatFirstTokenMs = chatFirstTokenMs ?: cur.latency.chatFirstTokenMs,
                    chatTotalMs = chatTotalMs ?: cur.latency.chatTotalMs,
                    ttsStartMs = ttsStartMs ?: cur.latency.ttsStartMs,
                    totalMs = totalMs ?: cur.latency.totalMs
                )
            )
        }
    }

    fun tryBeginVoiceSession(source: String, nowMs: Long = System.currentTimeMillis()): Boolean {
        val current = _snapshot.value.pipelineState
        if (current == VoicePipelineState.LISTENING || current == VoicePipelineState.THINKING) {
            return false
        }
        val prev = lastActivationAtMs.get()
        if (nowMs - prev < MIN_ACTIVATION_DEBOUNCE_MS) {
            return false
        }
        if (!lastActivationAtMs.compareAndSet(prev, nowMs)) {
            return false
        }

        // Barge-in: stop TTS immediately and pause wake-word AudioRecord before mic capture
        VoiceOutputManager.stop()
        onPauseWakeWordRequested?.invoke()

        _snapshot.update {
            it.copy(
                pipelineState = VoicePipelineState.LISTENING,
                activeSource = source,
                lastError = null
            )
        }
        CompanionStateController.transition(CompanionState.LISTENING)
        return true
    }

    fun onTranscriptPartial(text: String) {
        _snapshot.update { it.copy(lastTranscript = text) }
    }

    fun onThinking(transcript: String) {
        _snapshot.update {
            it.copy(
                pipelineState = VoicePipelineState.THINKING,
                lastTranscript = transcript,
                lastError = null
            )
        }
        CompanionStateController.transition(CompanionState.THINKING)
    }

    fun onSpeakingStarted() {
        onPauseWakeWordRequested?.invoke()
        _snapshot.update { it.copy(pipelineState = VoicePipelineState.SPEAKING) }
        CompanionStateController.transition(CompanionState.SPEAKING)
    }

    fun onSpeakingFinished() {
        val current = _snapshot.value
        if (current.pipelineState == VoicePipelineState.INTERRUPTED) {
            return
        }
        val nextPipeline = if (current.wakeWordActive) {
            VoicePipelineState.WAKE_LISTENING
        } else {
            VoicePipelineState.IDLE
        }
        _snapshot.update {
            it.copy(
                pipelineState = nextPipeline,
                activeSource = null
            )
        }
        if (CompanionStateController.getState() == CompanionState.SPEAKING) {
            CompanionStateController.transition(CompanionState.IDLE)
        }
        if (current.handsFreeMode && onContinueConversationRequested != null) {
            Handler(Looper.getMainLooper()).postDelayed({
                if (_snapshot.value.handsFreeMode && _snapshot.value.pipelineState == VoicePipelineState.IDLE) {
                    onContinueConversationRequested?.invoke()
                }
            }, 350L)
        } else if (current.wakeWordActive) {
            onResumeWakeWordRequested?.invoke()
        }
    }

    fun onError(message: String) {
        _snapshot.update {
            it.copy(
                pipelineState = VoicePipelineState.ERROR,
                lastError = message,
                activeSource = null
            )
        }
        CompanionStateController.transition(CompanionState.ERROR, errorMessage = message)
    }

    fun onSessionCancelledOrIdle() {
        val nextPipeline = if (_snapshot.value.wakeWordActive) {
            VoicePipelineState.WAKE_LISTENING
        } else {
            VoicePipelineState.IDLE
        }
        _snapshot.update {
            it.copy(
                pipelineState = nextPipeline,
                activeSource = null,
                lastError = null
            )
        }
        val state = CompanionStateController.getState()
        if (state == CompanionState.LISTENING || state == CompanionState.THINKING || state == CompanionState.ERROR) {
            CompanionStateController.transition(CompanionState.IDLE)
        }
        if (_snapshot.value.wakeWordActive) {
            onResumeWakeWordRequested?.invoke()
        }
    }

    fun setWakeWordActive(active: Boolean) {
        _snapshot.update { current ->
            val nextState = when {
                active && current.pipelineState == VoicePipelineState.IDLE -> VoicePipelineState.WAKE_LISTENING
                !active && current.pipelineState == VoicePipelineState.WAKE_LISTENING -> VoicePipelineState.IDLE
                else -> current.pipelineState
            }
            current.copy(wakeWordActive = active, pipelineState = nextState)
        }
    }

    fun interruptSpeech() {
        VoiceOutputManager.stop()
        if (_snapshot.value.pipelineState == VoicePipelineState.SPEAKING) {
            _snapshot.update {
                it.copy(
                    pipelineState = VoicePipelineState.INTERRUPTED,
                    activeSource = null
                )
            }
            if (CompanionStateController.getState() == CompanionState.SPEAKING) {
                CompanionStateController.transition(CompanionState.IDLE)
            }
        }
    }

    fun resetForTest() {
        lastActivationAtMs.set(0L)
        onPauseWakeWordRequested = null
        onResumeWakeWordRequested = null
        onContinueConversationRequested = null
        _snapshot.value = VoiceCoordinatorSnapshot()
    }
}
