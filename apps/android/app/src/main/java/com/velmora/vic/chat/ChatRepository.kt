package com.velmora.vic.chat

import android.content.Context
import com.velmora.vic.core.VicConfig
import com.velmora.vic.core.VicSessionManager
import com.velmora.vic.core.VicSupabase
import io.github.jan.supabase.gotrue.auth
import io.ktor.client.*
import io.ktor.client.call.*
import io.ktor.client.engine.android.*
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import io.ktor.utils.io.readUTF8Line
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

object SseStreamParser {
    private val lenientJson = Json {
        ignoreUnknownKeys = true
        isLenient = true
    }

    fun parseLine(line: String): StreamEventPayload? {
        val trimmed = line.trim()
        if (!trimmed.startsWith("data:")) return null
        val payload = trimmed.removePrefix("data:").trim()
        if (payload.isBlank() || payload == "[DONE]") return null
        return try {
            lenientJson.decodeFromString<StreamEventPayload>(payload)
        } catch (_: Exception) {
            null
        }
    }
}

@Serializable
data class ConversationsEnvelope(
    val conversations: List<ConversationRecord> = emptyList()
)

@Serializable
data class ConversationMessagesEnvelope(
    val conversation: ConversationRecord? = null,
    val messages: List<MessageRecord> = emptyList()
)

class ChatRepository(private val context: Context) {
    private val httpClient = HttpClient(Android) {
        install(ContentNegotiation) {
            json(Json {
                ignoreUnknownKeys = true
                isLenient = true
                prettyPrint = false
                encodeDefaults = true
            })
        }
        install(HttpTimeout) {
            requestTimeoutMillis = 30000
            connectTimeoutMillis = 10000
        }
    }

    private suspend fun resolveBearerToken(forceRefresh: Boolean = false): String {
        return VicSessionManager.resolveValidAccessToken(context, forceRefresh)
    }

    private suspend inline fun executeWithAuthRetry(
        crossinline block: suspend (bearerToken: String) -> HttpResponse
    ): HttpResponse {
        val initialToken = resolveBearerToken(forceRefresh = false)
        val firstRes = block(initialToken)
        if (firstRes.status == HttpStatusCode.Unauthorized) {
            val refreshedToken = resolveBearerToken(forceRefresh = true)
            if (refreshedToken != initialToken) {
                return block(refreshedToken)
            }
        }
        return firstRes
    }

    suspend fun syncGroqKeyToBackend(
        apiKey: String? = null,
        modelName: String = "openai/gpt-oss-120b"
    ): Result<String> = withContext(Dispatchers.IO) {
        try {
            val key = (apiKey ?: com.velmora.vic.settings.ModelConfigManager.getGroqApiKey(context)).trim()
            if (key.isBlank()) {
                return@withContext Result.failure(IllegalStateException("Groq API key is empty."))
            }
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')

            val saveRes: HttpResponse = executeWithAuthRetry { token ->
                httpClient.post("$baseUrl/api/settings/api-keys") {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Authorization, "Bearer $token")
                    setBody(buildJsonObject {
                        put("provider", "groq")
                        put("api_key", key)
                        put("model_override", modelName)
                        put("is_active", true)
                    })
                }
            }
            if (!saveRes.status.isSuccess()) {
                return@withContext Result.failure(
                    Exception("Failed to sync Groq key (${saveRes.status.value}): ${saveRes.bodyAsText()}")
                )
            }

            val testRes: HttpResponse = executeWithAuthRetry { token ->
                httpClient.post("$baseUrl/api/settings/api-keys/test") {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Authorization, "Bearer $token")
                    setBody(buildJsonObject {
                        put("provider", "groq")
                        put("model_override", modelName)
                    })
                }
            }
            val testBodyText = testRes.bodyAsText()
            val testJson = try {
                Json.parseToJsonElement(testBodyText) as? JsonObject
            } catch (_: Exception) {
                null
            }
            val ok = testRes.status.isSuccess() && (testJson?.get("success")?.jsonPrimitive?.booleanOrNull == true)
            if (ok) {
                com.velmora.vic.settings.ModelConfigManager.setGroqSyncedToBackend(context, true)
                val latency = testJson?.get("latency_ms")?.jsonPrimitive?.intOrNull
                Result.success("Groq ($modelName) active & verified${latency?.let { " (${it}ms)" } ?: ""}")
            } else {
                val err = testJson?.get("error")?.jsonPrimitive?.content ?: testBodyText
                Result.failure(Exception("Groq key saved but test failed: $err"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun prepareMessageRequest(
        message: String,
        conversationId: String?,
        stream: Boolean
    ): ChatRequestBody {
        if (!com.velmora.vic.settings.ModelConfigManager.isGroqSyncedToBackend(context)) {
            val localGroq = com.velmora.vic.settings.ModelConfigManager.getGroqApiKey(context)
            if (localGroq.isNotBlank()) {
                syncGroqKeyToBackend(localGroq)
            }
        }
        val contextPrompt = com.velmora.vic.core.VictorContextStore.getCurrentContextPrompt()
        val customPersonality = com.velmora.vic.settings.PersonalityConfigManager.getCustomPrompt(context)
        val prefixPrompt = listOfNotNull(
            contextPrompt?.takeIf { it.isNotBlank() },
            customPersonality.takeIf { it.isNotBlank() }?.let { "[User Personality Directive: $it]" }
        ).joinToString("\n")

        val finalMessage = if (prefixPrompt.isNotBlank()) {
            "$prefixPrompt\n$message"
        } else {
            message
        }

        val pendingScreenshot = com.velmora.vic.core.VictorContextStore.consumePendingScreenshot()
        return ChatRequestBody(
            message = finalMessage,
            conversationId = conversationId,
            deviceType = "android",
            stream = stream,
            screenImageBase64 = pendingScreenshot
        )
    }

    suspend fun sendMessage(message: String, conversationId: String?): Result<ChatResponsePayload> = withContext(Dispatchers.IO) {
        try {
            val reqBody = prepareMessageRequest(message, conversationId, stream = false)
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val url = "$baseUrl/api/victor/chat"
            val response: HttpResponse = executeWithAuthRetry { token ->
                httpClient.post(url) {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Authorization, "Bearer $token")
                    setBody(reqBody)
                }
            }

            if (response.status.isSuccess()) {
                val payload = response.body<ChatResponsePayload>()
                Result.success(payload)
            } else {
                val errBody = response.bodyAsText()
                Result.failure(Exception("Victor Web API error (${response.status.value}): $errBody"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendMessageStream(
        message: String,
        conversationId: String?,
        onChunk: (String) -> Unit
    ): Result<ChatResponsePayload> = withContext(Dispatchers.IO) {
        try {
            val reqBody = prepareMessageRequest(message, conversationId, stream = true)
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val url = "$baseUrl/api/victor/chat"

            suspend fun executeAttempt(bearerToken: String): Pair<HttpStatusCode, Result<ChatResponsePayload>> {
                var capturedStatus = HttpStatusCode.OK
                var outcome: Result<ChatResponsePayload>? = null

                httpClient.preparePost(url) {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Accept, "text/event-stream, application/json")
                    header(HttpHeaders.Authorization, "Bearer $bearerToken")
                    setBody(reqBody)
                }.execute { httpResponse ->
                    capturedStatus = httpResponse.status
                    if (!httpResponse.status.isSuccess()) {
                        val errBody = httpResponse.bodyAsText()
                        outcome = Result.failure(
                            Exception("Victor Web API error (${httpResponse.status.value}): $errBody")
                        )
                        return@execute
                    }

                    val contentType = httpResponse.contentType()?.toString().orEmpty()
                    if (contentType.contains("text/event-stream", ignoreCase = true)) {
                        val channel = httpResponse.bodyAsChannel()
                        val fullText = StringBuilder()
                        var finalConvId = conversationId ?: ""
                        var finalMessageId: String? = null
                        var finalApprovalToken: String? = null
                        var finalPendingAction: PendingActionPayload? = null
                        var finalAction: ActionPayload? = null
                        var streamError: String? = null

                        while (!channel.isClosedForRead) {
                            val line = channel.readUTF8Line() ?: break
                            val frame = SseStreamParser.parseLine(line) ?: continue
                            if (!frame.error.isNullOrBlank()) {
                                streamError = frame.error
                                break
                            }
                            if (!frame.chunk.isNullOrEmpty()) {
                                fullText.append(frame.chunk)
                                withContext(Dispatchers.Main) {
                                    onChunk(frame.chunk)
                                }
                            }
                            if (frame.done) {
                                if (!frame.conversationId.isNullOrBlank()) {
                                    finalConvId = frame.conversationId
                                }
                                if (!frame.messageId.isNullOrBlank()) {
                                    finalMessageId = frame.messageId
                                }
                                if (!frame.approvalToken.isNullOrBlank()) {
                                    finalApprovalToken = frame.approvalToken
                                }
                                if (frame.pendingAction != null) {
                                    finalPendingAction = frame.pendingAction
                                }
                                if (frame.action != null) {
                                    finalAction = frame.action
                                }
                                if (fullText.isEmpty() && !frame.response.isNullOrBlank()) {
                                    fullText.append(frame.response)
                                }
                            }
                        }

                        outcome = if (streamError != null) {
                            Result.failure(Exception(streamError))
                        } else {
                            Result.success(
                                ChatResponsePayload(
                                    response = fullText.toString().ifBlank { "Standing by, Commander." },
                                    conversationId = finalConvId,
                                    messageId = finalMessageId,
                                    approvalToken = finalApprovalToken,
                                    pendingAction = finalPendingAction,
                                    action = finalAction
                                )
                            )
                        }
                    } else {
                        val payload = httpResponse.body<ChatResponsePayload>()
                        outcome = Result.success(payload)
                    }
                }
                return capturedStatus to (outcome ?: Result.failure(IllegalStateException("Empty gateway stream")))
            }

            val initialToken = resolveBearerToken(forceRefresh = false)
            val (firstStatus, firstResult) = executeAttempt(initialToken)
            if (firstStatus == HttpStatusCode.Unauthorized) {
                val refreshedToken = resolveBearerToken(forceRefresh = true)
                if (refreshedToken != initialToken) {
                    return@withContext executeAttempt(refreshedToken).second
                }
            }
            firstResult
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getConversations(search: String? = null): Result<List<ConversationRecord>> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val response: HttpResponse = executeWithAuthRetry { token ->
                httpClient.get("$baseUrl/api/victor/conversations") {
                    header(HttpHeaders.Authorization, "Bearer $token")
                    val q = search?.trim()
                    if (!q.isNullOrEmpty()) {
                        parameter("search", q)
                    }
                }
            }
            if (response.status.isSuccess()) {
                val envelope = response.body<ConversationsEnvelope>()
                Result.success(envelope.conversations)
            } else {
                val errBody = response.bodyAsText()
                Result.failure(Exception("Failed to load conversations (${response.status.value}): $errBody"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getMessages(conversationId: String): Result<List<MessageRecord>> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val response: HttpResponse = executeWithAuthRetry { token ->
                httpClient.get("$baseUrl/api/victor/conversations/$conversationId") {
                    header(HttpHeaders.Authorization, "Bearer $token")
                }
            }
            if (response.status.isSuccess()) {
                val envelope = response.body<ConversationMessagesEnvelope>()
                Result.success(envelope.messages)
            } else {
                val errBody = response.bodyAsText()
                Result.failure(Exception("Failed to load messages (${response.status.value}): $errBody"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendApprovalDecision(
        approvalToken: String,
        decision: String,
        conversationId: String?
    ): Result<ChatResponsePayload> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val response: HttpResponse = executeWithAuthRetry { bearer ->
                httpClient.post("$baseUrl/api/victor/chat") {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Authorization, "Bearer $bearer")
                    setBody(
                        ChatRequestBody(
                            message = if (decision == "approve") "yes" else "no",
                            conversationId = conversationId,
                            deviceType = "android",
                            approvalAction = ApprovalDecisionBody(
                                token = approvalToken,
                                decision = decision
                            )
                        )
                    )
                }
            }
            if (response.status.isSuccess()) {
                Result.success(response.body<ChatResponsePayload>())
            } else {
                Result.failure(Exception("Approval decision failed (${response.status.value}): ${response.bodyAsText()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun reportExecutionReceipt(
        executionId: String,
        capabilityId: String,
        status: String,
        verified: Boolean,
        verificationMethod: String,
        summary: String,
        output: Map<String, String> = emptyMap(),
        error: String? = null,
        durationMs: Long = 0L
    ): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val response: HttpResponse = executeWithAuthRetry { bearer ->
                httpClient.post("$baseUrl/api/victor/tools/receipt") {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Authorization, "Bearer $bearer")
                    setBody(
                        ExecutionReceiptRequest(
                            executionId = executionId,
                            capabilityId = capabilityId,
                            status = status,
                            verified = verified,
                            verificationMethod = verificationMethod,
                            summary = summary,
                            output = output,
                            error = error,
                            durationMs = durationMs
                        )
                    )
                }
            }
            if (response.status.isSuccess()) Result.success(Unit)
            else Result.failure(Exception("Receipt error (${response.status.value})"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
