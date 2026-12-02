package com.velmora.vic.companion

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

enum class CompanionState {
    IDLE,
    BREATHING,
    SLEEPING,
    WAKING,
    LISTENING,
    THINKING,
    SPEAKING,
    CELEBRATING,
    CONFUSED,
    ERROR,
    OFFLINE
}

enum class CompanionMood {
    NEUTRAL,
    CURIOUS,
    FOCUSED,
    APPROVING,
    VIGILANT,
    SLEEPY
}

enum class CompanionRenderMode {
    THREE_D_WEBGL,
    TWO_D_FALLBACK
}

data class CompanionSnapshot(
    val state: CompanionState = CompanionState.IDLE,
    val mood: CompanionMood = CompanionMood.NEUTRAL,
    val renderMode: CompanionRenderMode = CompanionRenderMode.THREE_D_WEBGL,
    val isOverlayVisible: Boolean = false,
    val isBatteryPaused: Boolean = false,
    val activeConversationId: String? = null,
    val lastVerifiedExecutionId: String? = null,
    val lastError: String? = null,
    val clipCount: Int = 0
)

/**
 * Single authoritative companion state controller shared across the floating overlay,
 * system assistant session, and in-app chat companion.
 * Enforces valid transitions and prevents fabricated success states without execution evidence.
 */
object CompanionStateController {

    private val allowedTransitions: Map<CompanionState, Set<CompanionState>> = mapOf(
        CompanionState.IDLE to setOf(
            CompanionState.BREATHING,
            CompanionState.SLEEPING,
            CompanionState.LISTENING,
            CompanionState.THINKING,
            CompanionState.SPEAKING,
            CompanionState.CONFUSED,
            CompanionState.ERROR,
            CompanionState.OFFLINE
        ),
        CompanionState.BREATHING to setOf(
            CompanionState.IDLE,
            CompanionState.SLEEPING,
            CompanionState.LISTENING,
            CompanionState.THINKING,
            CompanionState.OFFLINE
        ),
        CompanionState.SLEEPING to setOf(
            CompanionState.WAKING,
            CompanionState.IDLE,
            CompanionState.LISTENING,
            CompanionState.OFFLINE
        ),
        CompanionState.WAKING to setOf(
            CompanionState.IDLE,
            CompanionState.LISTENING,
            CompanionState.THINKING,
            CompanionState.OFFLINE
        ),
        CompanionState.LISTENING to setOf(
            CompanionState.THINKING,
            CompanionState.IDLE,
            CompanionState.CONFUSED,
            CompanionState.ERROR,
            CompanionState.OFFLINE
        ),
        CompanionState.THINKING to setOf(
            CompanionState.SPEAKING,
            CompanionState.CELEBRATING,
            CompanionState.CONFUSED,
            CompanionState.ERROR,
            CompanionState.IDLE,
            CompanionState.OFFLINE
        ),
        CompanionState.SPEAKING to setOf(
            CompanionState.IDLE,
            CompanionState.LISTENING,
            CompanionState.CELEBRATING,
            CompanionState.ERROR,
            CompanionState.OFFLINE
        ),
        CompanionState.CELEBRATING to setOf(
            CompanionState.IDLE,
            CompanionState.SPEAKING,
            CompanionState.LISTENING,
            CompanionState.OFFLINE
        ),
        CompanionState.CONFUSED to setOf(
            CompanionState.IDLE,
            CompanionState.LISTENING,
            CompanionState.THINKING,
            CompanionState.OFFLINE
        ),
        CompanionState.ERROR to setOf(
            CompanionState.IDLE,
            CompanionState.LISTENING,
            CompanionState.OFFLINE
        ),
        CompanionState.OFFLINE to setOf(
            CompanionState.IDLE,
            CompanionState.SLEEPING,
            CompanionState.ERROR
        )
    )

    private val _snapshot = MutableStateFlow(CompanionSnapshot())
    val snapshot: StateFlow<CompanionSnapshot> = _snapshot.asStateFlow()

    fun getState(): CompanionState = _snapshot.value.state

    fun transition(
        to: CompanionState,
        verifiedExecutionId: String? = null,
        errorMessage: String? = null
    ): Boolean {
        val current = _snapshot.value.state
        if (current == to) return true

        val allowed = allowedTransitions[current].orEmpty()
        if (to !in allowed) return false

        // Invariant: Never claim CELEBRATING/success without a real execution ID
        if (to == CompanionState.CELEBRATING && verifiedExecutionId.isNullOrBlank()) {
            return false
        }

        val nextMood = when (to) {
            CompanionState.LISTENING -> CompanionMood.CURIOUS
            CompanionState.THINKING -> CompanionMood.FOCUSED
            CompanionState.CELEBRATING -> CompanionMood.APPROVING
            CompanionState.ERROR, CompanionState.CONFUSED -> CompanionMood.VIGILANT
            CompanionState.SLEEPING -> CompanionMood.SLEEPY
            else -> CompanionMood.NEUTRAL
        }

        _snapshot.update {
            it.copy(
                state = to,
                mood = nextMood,
                lastVerifiedExecutionId = verifiedExecutionId ?: it.lastVerifiedExecutionId,
                lastError = if (to == CompanionState.ERROR) errorMessage else if (to == CompanionState.IDLE) null else it.lastError
            )
        }
        return true
    }

    fun forceResetToIdle() {
        _snapshot.update {
            it.copy(state = CompanionState.IDLE, mood = CompanionMood.NEUTRAL, lastError = null)
        }
    }

    fun setOverlayVisible(visible: Boolean) {
        _snapshot.update { it.copy(isOverlayVisible = visible) }
    }

    fun setBatteryPaused(paused: Boolean) {
        _snapshot.update { it.copy(isBatteryPaused = paused) }
    }

    fun setRenderMode(mode: CompanionRenderMode, clipCount: Int? = null) {
        _snapshot.update {
            it.copy(
                renderMode = mode,
                clipCount = clipCount ?: it.clipCount
            )
        }
    }

    fun setActiveConversationId(conversationId: String?) {
        _snapshot.update { it.copy(activeConversationId = conversationId) }
    }

    fun clipForState(state: CompanionState): String {
        return when (state) {
            CompanionState.IDLE -> "idle"
            CompanionState.BREATHING -> "breathing"
            CompanionState.SLEEPING -> "sleeping"
            CompanionState.WAKING -> "waking"
            CompanionState.LISTENING -> "listening"
            CompanionState.THINKING -> "thinking"
            CompanionState.SPEAKING -> "speaking"
            CompanionState.CELEBRATING -> "celebrating"
            CompanionState.CONFUSED -> "confused"
            CompanionState.ERROR -> "error"
            CompanionState.OFFLINE -> "offline"
        }
    }

    fun resetForTest() {
        _snapshot.value = CompanionSnapshot()
    }
}
