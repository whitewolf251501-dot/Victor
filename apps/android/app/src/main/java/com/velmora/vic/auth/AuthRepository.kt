package com.velmora.vic.auth

import android.content.Context
import android.webkit.CookieManager
import com.velmora.vic.core.VicConfig
import com.velmora.vic.core.VicSessionManager
import com.velmora.vic.core.VicSupabase
import io.github.jan.supabase.gotrue.auth
import io.github.jan.supabase.gotrue.user.UserInfo
import io.ktor.client.HttpClient
import io.ktor.client.engine.android.Android
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.contentType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

data class OwnerAuthStatus(
    val configured: Boolean,
    val trustedDevice: Boolean,
    val passwordLockedUntil: Long?,
    val pinLockedUntil: Long?,
)

data class OwnerLoginSuccess(
    val userId: String,
    val rotatedRecoveryKey: String? = null,
)

class OwnerAuthException(
    message: String,
    val reason: String? = null,
    val remainingAttempts: Int? = null,
    val lockedUntil: Long? = null,
) : Exception(message)

class AuthRepository(private val context: Context) {
    private val auth get() = VicSupabase.get().auth
    private val json = Json { ignoreUnknownKeys = true }
    private val httpClient = HttpClient(Android)

    suspend fun fetchOwnerAuthStatus(): Result<OwnerAuthStatus> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')
            val trustedToken = VicSessionManager.getTrustedDeviceToken(context)
            val response = httpClient.get("$baseUrl/api/auth/owner/status") {
                header("X-Victor-Client", "android")
                if (!trustedToken.isNullOrBlank()) {
                    header("X-Victor-Trusted-Device", trustedToken)
                }
            }
            val bodyText = response.bodyAsText()
            if (response.status.value !in 200..299) {
                return@withContext Result.failure(
                    IllegalStateException("Auth status check failed (HTTP ${response.status.value})")
                )
            }
            val obj = json.parseToJsonElement(bodyText).jsonObject
            Result.success(
                OwnerAuthStatus(
                    configured = obj["configured"]?.jsonPrimitive?.booleanOrNull ?: false,
                    trustedDevice = obj["trustedDevice"]?.jsonPrimitive?.booleanOrNull ?: false,
                    passwordLockedUntil = obj["passwordLockedUntil"]?.jsonPrimitive?.longOrNull,
                    pinLockedUntil = obj["pinLockedUntil"]?.jsonPrimitive?.longOrNull,
                )
            )
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun signInWithMasterPassword(password: String): Result<OwnerLoginSuccess> =
        performOwnerLogin(
            payload = buildJsonObject {
                put("method", "password")
                put("password", password)
            }
        )

    suspend fun signInWithPin(pin: String): Result<OwnerLoginSuccess> =
        performOwnerLogin(
            payload = buildJsonObject {
                put("method", "pin")
                put("pin", pin)
            }
        )

    suspend fun recoverWithKey(
        recoveryKey: String,
        newPassword: String,
        newPin: String,
    ): Result<OwnerLoginSuccess> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')
            val response = httpClient.post("$baseUrl/api/auth/owner/recover") {
                header("X-Victor-Client", "android")
                contentType(ContentType.Application.Json)
                setBody(
                    buildJsonObject {
                        put("recoveryKey", recoveryKey)
                        put("newPassword", newPassword)
                        put("newPin", newPin)
                    }.toString()
                )
            }
            handleAuthResponse(baseUrl, response)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun performOwnerLogin(payload: JsonObject): Result<OwnerLoginSuccess> =
        withContext(Dispatchers.IO) {
            try {
                val baseUrl = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')
                val trustedToken = VicSessionManager.getTrustedDeviceToken(context)
                val response = httpClient.post("$baseUrl/api/auth/owner/login") {
                    header("X-Victor-Client", "android")
                    if (!trustedToken.isNullOrBlank()) {
                        header("X-Victor-Trusted-Device", trustedToken)
                    }
                    contentType(ContentType.Application.Json)
                    setBody(payload.toString())
                }
                handleAuthResponse(baseUrl, response)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    private suspend fun handleAuthResponse(
        baseUrl: String,
        response: HttpResponse,
    ): Result<OwnerLoginSuccess> {
        val bodyText = response.bodyAsText()
        val obj = runCatching { json.parseToJsonElement(bodyText).jsonObject }.getOrNull()

        if (response.status.value !in 200..299 || obj?.get("ok")?.jsonPrimitive?.booleanOrNull != true) {
            val errMsg = obj?.get("error")?.jsonPrimitive?.content ?: "Authentication failed (HTTP ${response.status.value})."
            val reason = obj?.get("reason")?.jsonPrimitive?.content
            val remaining = obj?.get("remainingAttempts")?.jsonPrimitive?.intOrNull
            val lockedUntil = obj?.get("lockedUntil")?.jsonPrimitive?.longOrNull
            return Result.failure(OwnerAuthException(errMsg, reason, remaining, lockedUntil))
        }

        val sessionObj = obj["session"]?.jsonObject
        val accessToken = sessionObj?.get("access_token")?.jsonPrimitive?.content.orEmpty()
        val refreshToken = sessionObj?.get("refresh_token")?.jsonPrimitive?.content.orEmpty()
        val userId = sessionObj?.get("user_id")?.jsonPrimitive?.content.orEmpty()
        val trustedDeviceToken = obj["trustedDeviceToken"]?.jsonPrimitive?.content
        val rotatedRecoveryKey = obj["recoveryKey"]?.jsonPrimitive?.content

        if (accessToken.isBlank() || refreshToken.isBlank() || userId.isBlank()) {
            return Result.failure(IllegalStateException("Server did not return a valid session."))
        }

        // Persist tokens exclusively in Android Keystore-backed SecureCredentialStore
        VicSessionManager.saveTokens(context, accessToken, refreshToken)
        if (!trustedDeviceToken.isNullOrBlank()) {
            VicSessionManager.saveTrustedDeviceToken(context, trustedDeviceToken)
        }

        // Import session into Supabase-kt client for native API / Realtime calls
        runCatching {
            auth.importAuthToken(accessToken = accessToken, refreshToken = refreshToken)
        }

        // Forward HttpOnly Set-Cookie headers directly into WebView native CookieManager
        // so /command loads authenticated without exposing tokens to page JavaScript.
        syncSetCookiesToWebView(baseUrl, response.headers.getAll(HttpHeaders.SetCookie).orEmpty())

        return Result.success(OwnerLoginSuccess(userId = userId, rotatedRecoveryKey = rotatedRecoveryKey))
    }

    private suspend fun syncSetCookiesToWebView(baseUrl: String, setCookies: List<String>) {
        if (setCookies.isEmpty()) return
        withContext(Dispatchers.Main) {
            val manager = CookieManager.getInstance()
            manager.setAcceptCookie(true)
            setCookies.forEach { cookieHeader ->
                manager.setCookie(baseUrl, cookieHeader)
            }
            manager.flush()
        }
    }

    suspend fun signOut(forgetDevice: Boolean = false): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val baseUrl = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')
            runCatching {
                httpClient.post("$baseUrl/api/auth/owner/logout") {
                    contentType(ContentType.Application.Json)
                    setBody(buildJsonObject { put("forgetDevice", forgetDevice) }.toString())
                }
            }
            runCatching { auth.signOut() }
            VicSessionManager.clearSession(context)
            withContext(Dispatchers.Main) {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
            }
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getCurrentUser(): UserInfo? = withContext(Dispatchers.IO) {
        auth.currentUserOrNull()
    }

    suspend fun isUserLoggedIn(): Boolean = withContext(Dispatchers.IO) {
        auth.currentSessionOrNull() != null || VicSessionManager.getAccessToken(context) != null
    }
}
