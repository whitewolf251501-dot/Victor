package com.velmora.vic.chat

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.velmora.vic.companion.CompanionState
import com.velmora.vic.companion.CompanionStateController
import com.velmora.vic.execution.DeviceActionExecutor
import com.velmora.vic.voice.VoiceOutputManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

data class ChatUiState(
    val currentConversationId: String? = null,
    val messages: List<MessageRecord> = emptyList(),
    val isThinking: Boolean = false,
    val error: String? = null,
    val activeApprovalToken: String? = null,
    val pendingAction: PendingActionPayload? = null,
    val lastExecutionSummary: String? = null
)

class ChatViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = ChatRepository(application)
    private val deviceExecutor = DeviceActionExecutor(application)

    private val _uiState = MutableStateFlow(ChatUiState())
    val uiState: StateFlow<ChatUiState> = _uiState.asStateFlow()

    init {
        if (com.velmora.vic.assistant.AssistantInvocationRouter.isAuthenticatedFast(application)) {
            initializeConversation()
        }
    }

    fun initializeConversation() {
        viewModelScope.launch {
            _uiState.update { it.copy(isThinking = true, error = null) }
            val convResult = repository.getConversations()
            convResult.fold(
                onSuccess = { conversations ->
                    if (conversations.isNotEmpty()) {
                        val activeConv = conversations.first()
                        _uiState.update { it.copy(currentConversationId = activeConv.id) }
                        loadMessages(activeConv.id)
                    } else {
                        _uiState.update { it.copy(isThinking = false) }
                    }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(isThinking = false, error = err.message) }
                }
            )
        }
    }

    fun loadMessages(conversationId: String) {
        viewModelScope.launch {
            val msgResult = repository.getMessages(conversationId)
            msgResult.fold(
                onSuccess = { msgs ->
                    _uiState.update { it.copy(messages = msgs, isThinking = false, error = null) }
                },
                onFailure = { err ->
                    _uiState.update { it.copy(isThinking = false, error = err.message) }
                }
            )
        }
    }

    fun sendMessage(text: String) {
        val trimmed = text.trim()
        if (trimmed.isBlank() || _uiState.value.isThinking) return

        // Stop any active speech on new input
        VoiceOutputManager.stop()

        val convId = _uiState.value.currentConversationId

        // Optimistically add user message to list
        val tempUserMsg = MessageRecord(
            id = UUID.randomUUID().toString(),
            conversation_id = convId ?: "pending",
            owner_id = "current",
            role = "user",
            content = trimmed,
            created_at = Instant.now().toString()
        )

        _uiState.update {
            it.copy(
                messages = it.messages + tempUserMsg,
                isThinking = true,
                error = null
            )
        }

        viewModelScope.launch {
            val streamId = "stream-${UUID.randomUUID()}"
            val accumulated = StringBuilder()
            val chatStartMs = System.currentTimeMillis()
            var firstTokenMs: Long? = null

            val result = repository.sendMessageStream(trimmed, convId) { chunk ->
                if (firstTokenMs == null) {
                    firstTokenMs = System.currentTimeMillis() - chatStartMs
                    com.velmora.vic.voice.VoiceSessionCoordinator.recordLatency(chatFirstTokenMs = firstTokenMs)
                }
                accumulated.append(chunk)
                val updatedContent = accumulated.toString()
                _uiState.update { state ->
                    val existing = state.messages.any { it.id == streamId }
                    val nextMessages = if (existing) {
                        state.messages.map { m ->
                            if (m.id == streamId) m.copy(content = updatedContent) else m
                        }
                    } else {
                        state.messages + MessageRecord(
                            id = streamId,
                            conversation_id = convId ?: "pending",
                            owner_id = "current",
                            role = "assistant",
                            content = updatedContent,
                            created_at = Instant.now().toString()
                        )
                    }
                    state.copy(messages = nextMessages)
                }
            }
            result.fold(
                onSuccess = { payload ->
                    val chatTotalMs = System.currentTimeMillis() - chatStartMs
                    com.velmora.vic.voice.VoiceSessionCoordinator.recordLatency(
                        chatFirstTokenMs = firstTokenMs ?: chatTotalMs,
                        chatTotalMs = chatTotalMs,
                        totalMs = chatTotalMs
                    )
                    val resolvedConvId = payload.conversationId
                    val token = payload.pendingAction?.token ?: payload.approvalToken
                    _uiState.update {
                        it.copy(
                            currentConversationId = resolvedConvId.ifBlank { it.currentConversationId },
                            isThinking = false,
                            activeApprovalToken = token,
                            pendingAction = payload.pendingAction,
                            error = null
                        )
                    }
                    if (payload.action == null && VoiceOutputManager.isTtsEnabled(getApplication())) {
                        VoiceOutputManager.speak(payload.response)
                    }

                    handleActionPayload(payload.action, streamId)
                },
                onFailure = { err ->
                    // Remove partial streamed bubble on error before offline fallback check
                    _uiState.update { state ->
                        state.copy(messages = state.messages.filterNot { it.id == streamId })
                    }
                    val offlineResult = com.velmora.vic.reliability.OfflineDirectiveFallback.tryExecuteOffline(
                        getApplication(),
                        trimmed
                    )
                    if (offlineResult != null) {
                        val offlineSummary = "[OFFLINE LOCAL] ${offlineResult.summary}"
                        if (VoiceOutputManager.isTtsEnabled(getApplication())) {
                            VoiceOutputManager.speak(offlineResult.summary)
                        }
                        if (offlineResult.verified && offlineResult.status == "succeeded") {
                            CompanionStateController.transition(
                                CompanionState.CELEBRATING,
                                verifiedExecutionId = offlineResult.executionId
                            )
                        }
                        _uiState.update {
                            it.copy(
                                isThinking = false,
                                lastExecutionSummary = offlineSummary,
                                error = null
                            )
                        }
                    } else {
                        _uiState.update {
                            it.copy(
                                isThinking = false,
                                error = err.message ?: "Failed to transmit directive to Victor."
                            )
                        }
                        com.velmora.vic.voice.VoiceSessionCoordinator.onError(
                            err.message ?: "Failed to transmit directive to Victor."
                        )
                    }
                }
            )
        }
    }

    fun approvePendingAction() {
        val token = _uiState.value.activeApprovalToken ?: return
        submitApprovalDecision(token, "approve")
    }

    fun denyPendingAction() {
        val token = _uiState.value.activeApprovalToken ?: return
        submitApprovalDecision(token, "deny")
    }

    private fun submitApprovalDecision(token: String, decision: String) {
        val convId = _uiState.value.currentConversationId
        _uiState.update { it.copy(isThinking = true, error = null) }

        viewModelScope.launch {
            val result = repository.sendApprovalDecision(token, decision, convId)
            result.fold(
                onSuccess = { payload ->
                    _uiState.update {
                        it.copy(
                            currentConversationId = payload.conversationId,
                            isThinking = false,
                            activeApprovalToken = null,
                            pendingAction = null,
                            error = null
                        )
                    }
                    loadMessages(payload.conversationId)
                    if (VoiceOutputManager.isTtsEnabled(getApplication())) {
                        VoiceOutputManager.speak(payload.response)
                    }
                    handleActionPayload(payload.action)
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            isThinking = false,
                            error = err.message ?: "Approval submission failed."
                        )
                    }
                }
            )
        }
    }

    fun startNewConversation() {
        _uiState.update {
            it.copy(
                currentConversationId = null,
                messages = emptyList(),
                error = null,
                activeApprovalToken = null,
                pendingAction = null,
                lastExecutionSummary = null
            )
        }
    }

    fun clearError() {
        _uiState.update { it.copy(error = null) }
    }

    fun clearExecutionSummary() {
        _uiState.update { it.copy(lastExecutionSummary = null) }
    }

    private fun handleActionPayload(action: ActionPayload?, targetMessageId: String? = null) {
        if (action == null) return
        viewModelScope.launch {
            val outcome = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                deviceExecutor.execute(action)
            }
            _uiState.update { state ->
                val displayText = if (outcome.status == "succeeded" && outcome.verified) {
                    outcome.summary
                } else {
                    "Action failed (${outcome.capabilityId}): ${outcome.summary}"
                }
                val updatedMessages = if (targetMessageId != null) {
                    state.messages.map { m ->
                        if (m.id == targetMessageId) m.copy(content = displayText) else m
                    }
                } else {
                    // Always surface real device outcome (including failures) for L3-approved actions
                    state.messages + MessageRecord(
                        id = "exec_${outcome.executionId}",
                        conversation_id = state.currentConversationId ?: "",
                        owner_id = "local",
                        role = "assistant",
                        content = displayText,
                        created_at = Instant.now().toString()
                    )
                }
                state.copy(
                    messages = updatedMessages,
                    lastExecutionSummary = displayText,
                    error = if (outcome.status != "succeeded" && outcome.error != null) outcome.summary else state.error
                )
            }
            if (VoiceOutputManager.isTtsEnabled(getApplication())) {
                VoiceOutputManager.speak(outcome.summary)
            }
            if (outcome.verified && outcome.status == "succeeded") {
                CompanionStateController.transition(
                    CompanionState.CELEBRATING,
                    verifiedExecutionId = outcome.executionId
                )
            }
            repository.reportExecutionReceipt(
                executionId = outcome.executionId,
                capabilityId = outcome.capabilityId,
                status = outcome.status,
                verified = outcome.verified,
                verificationMethod = outcome.verificationMethod,
                summary = outcome.summary,
                output = outcome.output,
                error = outcome.error,
                durationMs = outcome.durationMs
            )
        }
    }
}
