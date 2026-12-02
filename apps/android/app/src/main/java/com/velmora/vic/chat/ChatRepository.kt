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
            val token = resolveBearerToken()
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')

            val saveRes: HttpResponse = httpClient.post("$baseUrl/api/settings/api-keys") {
                contentType(ContentType.Application.Json)
                header(HttpHeaders.Authorization, "Bearer $token")
                setBody(buildJsonObject {
                    put("provider", "groq")
                    put("api_key", key)
                    put("model_override", modelName)
                    put("is_active", true)
                })
            }
            if (!saveRes.status.isSuccess()) {
                return@withContext Result.failure(
                    Exception("Failed to sync Groq key (${saveRes.status.value}): ${saveRes.bodyAsText()}")
                )
            }

            val testRes: HttpResponse = httpClient.post("$baseUrl/api/settings/api-keys/test") {
                contentType(ContentType.Application.Json)
                header(HttpHeaders.Authorization, "Bearer $token")
                setBody(buildJsonObject {
                    put("provider", "groq")
                    put("model_override", modelName)
                })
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

    suspend fun sendMessage(message: String, conversationId: String?): Result<ChatResponsePayload> = withContext(Dispatchers.IO) {
        try {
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
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val url = "$baseUrl/api/victor/chat"
            val response: HttpResponse = executeWithAuthRetry { token ->
                httpClient.post(url) {
                    contentType(ContentType.Application.Json)
                    header(HttpHeaders.Authorization, "Bearer $token")
                    setBody(ChatRequestBody(
                        message = finalMessage,
                        conversationId = conversationId,
                        deviceType = "android",
                        screenImageBase64 = pendingScreenshot
                    ))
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

    suspend fun getConversations(): Result<List<ConversationRecord>> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context)
            val response: HttpResponse = executeWithAuthRetry { token ->
                httpClient.get("$baseUrl/api/victor/conversations") {
                    header(HttpHeaders.Authorization, "Bearer $token")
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
