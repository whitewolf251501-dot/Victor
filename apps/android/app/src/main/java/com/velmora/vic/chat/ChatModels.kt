package com.velmora.vic.chat

import kotlinx.serialization.Serializable

@Serializable
data class ConversationRecord(
    val id: String,
    val owner_id: String,
    val device_id: String? = null,
    val title: String? = null,
    val created_at: String,
    val updated_at: String
)

@Serializable
data class MessageRecord(
    val id: String,
    val conversation_id: String,
    val owner_id: String,
    val role: String,
    val content: String,
    val device_id: String? = null,
    val created_at: String
)

@Serializable
data class ApprovalDecisionBody(
    val token: String,
    val decision: String
)

@Serializable
data class ChatRequestBody(
    val message: String,
    val conversationId: String? = null,
    val deviceType: String = "android",
    val stream: Boolean = false,
    val screenImageBase64: String? = null,
    val approvalAction: ApprovalDecisionBody? = null
)

@Serializable
data class StreamEventPayload(
    val chunk: String? = null,
    val done: Boolean = false,
    val response: String? = null,
    val conversationId: String? = null,
    val messageId: String? = null,
    val error: String? = null,
    val requiresSetup: Boolean? = null,
    val approvalToken: String? = null,
    val pendingAction: PendingActionPayload? = null,
    val action: ActionPayload? = null
)

@Serializable
data class ActionPayload(
    val type: String? = null,
    val capabilityId: String? = null,
    val executionId: String? = null,
    val approvalToken: String? = null,
    val target: String? = null,
    val params: Map<String, String> = emptyMap()
)

@Serializable
data class PendingActionPayload(
    val token: String,
    val capabilityId: String,
    val actionName: String,
    val params: Map<String, String> = emptyMap()
)

@Serializable
data class ChatResponsePayload(
    val response: String,
    val conversationId: String,
    val messageId: String? = null,
    val approvalToken: String? = null,
    val pendingAction: PendingActionPayload? = null,
    val action: ActionPayload? = null
)

@Serializable
data class ExecutionReceiptRequest(
    val executionId: String,
    val capabilityId: String,
    val status: String,
    val verified: Boolean,
    val verificationMethod: String? = null,
    val summary: String? = null,
    val output: Map<String, String> = emptyMap(),
    val error: String? = null,
    val durationMs: Long = 0L
)
