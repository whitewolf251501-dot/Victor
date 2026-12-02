package com.velmora.vic.memories

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.velmora.vic.core.VicConfig
import com.velmora.vic.core.VicSessionManager
import com.velmora.vic.core.VicSupabase
import io.github.jan.supabase.gotrue.auth
import io.ktor.client.*
import io.ktor.client.call.*
import io.ktor.client.engine.android.*
import io.ktor.client.plugins.contentnegotiation.*
import io.ktor.client.request.*
import io.ktor.client.statement.*
import io.ktor.http.*
import io.ktor.serialization.kotlinx.json.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json

data class MemoriesUiState(
    val memories: List<MemoryRecord> = emptyList(),
    val isLoading: Boolean = false,
    val error: String? = null
)

class MemoriesViewModel(application: Application) : AndroidViewModel(application) {
    private val _uiState = MutableStateFlow(MemoriesUiState())
    val uiState: StateFlow<MemoriesUiState> = _uiState.asStateFlow()

    private val httpClient = HttpClient(Android) {
        install(ContentNegotiation) {
            json(Json {
                ignoreUnknownKeys = true
                isLenient = true
                encodeDefaults = true
            })
        }
    }

    init {
        if (com.velmora.vic.assistant.AssistantInvocationRouter.isAuthenticatedFast(application)) {
            loadMemories()
        }
    }

    private suspend fun resolveToken(forceRefresh: Boolean = false): String {
        return VicSessionManager.resolveValidAccessToken(getApplication(), forceRefresh)
    }

    private suspend inline fun executeWithAuthRetry(
        crossinline block: suspend (bearerToken: String) -> HttpResponse
    ): HttpResponse {
        val initial = resolveToken(false)
        val res = block(initial)
        if (res.status == HttpStatusCode.Unauthorized) {
            val refreshed = resolveToken(true)
            if (refreshed != initial) {
                return block(refreshed)
            }
        }
        return res
    }

    fun loadMemories(search: String? = null) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            try {
                val list = withContext(Dispatchers.IO) {
                    val ctx = getApplication<Application>()
                    val baseUrl = VicConfig.getEffectiveWebApiUrl(ctx)
                    val res: HttpResponse = executeWithAuthRetry { token ->
                        httpClient.get("$baseUrl/api/victor/memories") {
                            header(HttpHeaders.Authorization, "Bearer $token")
                            if (!search.isNullOrBlank()) {
                                parameter("search", search.trim())
                            }
                        }
                    }
                    if (!res.status.isSuccess()) {
                        throw IllegalStateException("Memory API error (${res.status.value}): ${res.bodyAsText()}")
                    }
                    res.body<MemoriesListResponse>().memories
                }
                _uiState.update { it.copy(memories = list, isLoading = false, error = null) }
            } catch (e: Exception) {
                _uiState.update { it.copy(isLoading = false, error = e.message ?: "Failed to load memory store.") }
            }
        }
    }

    fun addMemory(content: String, category: String = "fact", importance: String = "medium") {
        val trimmed = content.trim()
        if (trimmed.isEmpty()) return
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            try {
                withContext(Dispatchers.IO) {
                    val ctx = getApplication<Application>()
                    val baseUrl = VicConfig.getEffectiveWebApiUrl(ctx)
                    val res: HttpResponse = executeWithAuthRetry { token ->
                        httpClient.post("$baseUrl/api/victor/memories") {
                            contentType(ContentType.Application.Json)
                            header(HttpHeaders.Authorization, "Bearer $token")
                            setBody(MemoryCreateBody(trimmed, category, importance))
                        }
                    }
                    if (!res.status.isSuccess()) {
                        throw IllegalStateException("Failed to save memory (${res.status.value}): ${res.bodyAsText()}")
                    }
                }
                loadMemories()
            } catch (e: Exception) {
                _uiState.update { it.copy(isLoading = false, error = e.message ?: "Failed to save memory.") }
            }
        }
    }

    fun deleteMemory(id: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, error = null) }
            try {
                withContext(Dispatchers.IO) {
                    val ctx = getApplication<Application>()
                    val baseUrl = VicConfig.getEffectiveWebApiUrl(ctx)
                    val res: HttpResponse = executeWithAuthRetry { token ->
                        httpClient.delete("$baseUrl/api/victor/memories/$id") {
                            header(HttpHeaders.Authorization, "Bearer $token")
                        }
                    }
                    if (!res.status.isSuccess()) {
                        throw IllegalStateException("Failed to delete memory (${res.status.value}): ${res.bodyAsText()}")
                    }
                }
                loadMemories()
            } catch (e: Exception) {
                _uiState.update { it.copy(isLoading = false, error = e.message ?: "Failed to delete memory.") }
            }
        }
    }
}
