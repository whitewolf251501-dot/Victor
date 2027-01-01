package com.velmora.vic.core

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.velmora.vic.security.SecureCredentialStore
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.createSupabaseClient
import io.github.jan.supabase.gotrue.Auth
import io.github.jan.supabase.gotrue.auth
import io.github.jan.supabase.postgrest.Postgrest
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "vic_preferences")

object VicSessionManager {
    private val LEGACY_ACCESS_TOKEN_KEY = stringPreferencesKey("access_token")
    private val LEGACY_REFRESH_TOKEN_KEY = stringPreferencesKey("refresh_token")
    private val LEGACY_USER_EMAIL_KEY = stringPreferencesKey("user_email")

    private const val SECURE_ACCESS_TOKEN_KEY = "vic_access_token"
    private const val SECURE_REFRESH_TOKEN_KEY = "vic_refresh_token"
    private const val SECURE_USER_EMAIL_KEY = "vic_user_email"
    private const val SECURE_TRUSTED_DEVICE_KEY = "vic_trusted_device_token"

    @Volatile
    private var cachedAccessToken: String? = null

    private val refreshMutex = Mutex()

    suspend fun saveTokens(context: Context, accessToken: String, refreshToken: String, email: String? = null) {
        cachedAccessToken = accessToken
        SecureCredentialStore.putSecret(context, SECURE_ACCESS_TOKEN_KEY, accessToken)
        SecureCredentialStore.putSecret(context, SECURE_REFRESH_TOKEN_KEY, refreshToken)
        if (email != null) {
            SecureCredentialStore.putSecret(context, SECURE_USER_EMAIL_KEY, email)
        }
        // Wipe any legacy plaintext DataStore copies
        context.dataStore.edit { prefs ->
            prefs.remove(LEGACY_ACCESS_TOKEN_KEY)
            prefs.remove(LEGACY_REFRESH_TOKEN_KEY)
            prefs.remove(LEGACY_USER_EMAIL_KEY)
        }
    }

    suspend fun getAccessToken(context: Context): String? {
        val secure = SecureCredentialStore.getSecret(context, SECURE_ACCESS_TOKEN_KEY)
        if (!secure.isNullOrBlank()) {
            cachedAccessToken = secure
            return secure
        }
        // One-time migration from legacy plaintext DataStore
        val legacy = context.dataStore.data.map { it[LEGACY_ACCESS_TOKEN_KEY] }.firstOrNull()
        if (!legacy.isNullOrBlank()) {
            val legacyRefresh = context.dataStore.data.map { it[LEGACY_REFRESH_TOKEN_KEY] }.firstOrNull() ?: ""
            val legacyEmail = context.dataStore.data.map { it[LEGACY_USER_EMAIL_KEY] }.firstOrNull()
            saveTokens(context, legacy, legacyRefresh, legacyEmail)
            return legacy
        }
        return null
    }

    fun hasCachedAccessToken(context: Context): Boolean {
        if (!cachedAccessToken.isNullOrBlank()) return true
        val secure = try {
            SecureCredentialStore.getSecret(context, SECURE_ACCESS_TOKEN_KEY)
        } catch (_: Exception) {
            null
        }
        if (!secure.isNullOrBlank()) {
            cachedAccessToken = secure
            return true
        }
        return try {
            val token = kotlinx.coroutines.runBlocking(kotlinx.coroutines.Dispatchers.IO) {
                getAccessToken(context)
            }
            !token.isNullOrBlank()
        } catch (_: Exception) {
            false
        }
    }

    suspend fun saveTrustedDeviceToken(context: Context, token: String) {
        SecureCredentialStore.putSecret(context, SECURE_TRUSTED_DEVICE_KEY, token)
    }

    suspend fun getTrustedDeviceToken(context: Context): String? {
        return SecureCredentialStore.getSecret(context, SECURE_TRUSTED_DEVICE_KEY)
    }

    suspend fun getRefreshToken(context: Context): String? {
        val secure = SecureCredentialStore.getSecret(context, SECURE_REFRESH_TOKEN_KEY)
        if (!secure.isNullOrBlank()) return secure
        return context.dataStore.data.map { it[LEGACY_REFRESH_TOKEN_KEY] }.firstOrNull()
    }

    private suspend fun refreshUsingStoredToken(context: Context): String? {
        val auth = VicSupabase.get().auth
        val refreshTok = getRefreshToken(context)
        if (refreshTok.isNullOrBlank()) return null
        return try {
            val refreshed = auth.refreshSession(refreshTok)
            saveTokens(context, refreshed.accessToken, refreshed.refreshToken)
            refreshed.accessToken
        } catch (e: Exception) {
            val msg = e.message.orEmpty()
            android.util.Log.w("VicSessionManager", "refreshSession failed: $msg")
            if (msg.contains("Invalid Refresh Token", ignoreCase = true) ||
                msg.contains("Already Used", ignoreCase = true)
            ) {
                clearSession(context)
            }
            null
        }
    }

    suspend fun resolveValidAccessToken(context: Context, forceRefresh: Boolean = false): String {
        val auth = VicSupabase.get().auth
        val nowEpoch = System.currentTimeMillis() / 1000L

        val initialSession = try {
            auth.currentSessionOrNull()
        } catch (_: Exception) {
            null
        }
        val initialExpiring = initialSession?.expiresAt?.let { it.epochSeconds <= nowEpoch + 60 } ?: false

        if (!forceRefresh && initialSession != null && !initialExpiring) {
            // Keep SecureCredentialStore synced with gotrue-kt's latest rotated tokens
            if (cachedAccessToken != initialSession.accessToken) {
                saveTokens(context, initialSession.accessToken, initialSession.refreshToken)
            }
            return initialSession.accessToken
        }

        return refreshMutex.withLock {
            val rechecked = try {
                auth.currentSessionOrNull()
            } catch (_: Exception) {
                null
            }
            val recheckNow = System.currentTimeMillis() / 1000L
            val recheckExpiring = rechecked?.expiresAt?.let { it.epochSeconds <= recheckNow + 60 } ?: false

            // Another coroutine may have just refreshed the session while we waited on the mutex
            if (rechecked != null && !recheckExpiring && (!forceRefresh || rechecked.accessToken != initialSession?.accessToken)) {
                saveTokens(context, rechecked.accessToken, rechecked.refreshToken)
                return@withLock rechecked.accessToken
            }

            if (rechecked != null) {
                try {
                    auth.refreshCurrentSession()
                    val refreshed = auth.currentSessionOrNull()
                    if (refreshed != null && refreshed.accessToken != rechecked.accessToken) {
                        saveTokens(context, refreshed.accessToken, refreshed.refreshToken)
                        return@withLock refreshed.accessToken
                    }
                } catch (e: Exception) {
                    android.util.Log.w("VicSessionManager", "refreshCurrentSession failed: ${e.message}")
                }
            }

            refreshUsingStoredToken(context)?.let { return@withLock it }

            if (!forceRefresh) {
                val storedAccess = getAccessToken(context)
                if (!storedAccess.isNullOrBlank()) {
                    return@withLock storedAccess
                }
            }

            throw IllegalStateException("Session expired or refresh token already used. Please sign in again.")
        }
    }

    suspend fun clearSession(context: Context) {
        cachedAccessToken = null
        // Scope cleanup strictly to auth/session secrets so user API keys (e.g. Groq) are preserved across sign-out.
        SecureCredentialStore.removeSecret(context, SECURE_ACCESS_TOKEN_KEY)
        SecureCredentialStore.removeSecret(context, SECURE_REFRESH_TOKEN_KEY)
        SecureCredentialStore.removeSecret(context, SECURE_USER_EMAIL_KEY)
        SecureCredentialStore.removeSecret(context, SECURE_TRUSTED_DEVICE_KEY)
        context.dataStore.edit { prefs ->
            prefs.remove(LEGACY_ACCESS_TOKEN_KEY)
            prefs.remove(LEGACY_REFRESH_TOKEN_KEY)
            prefs.remove(LEGACY_USER_EMAIL_KEY)
        }
    }
}

object VicSupabase {
    @Volatile
    private var instance: SupabaseClient? = null

    fun initialize(@Suppress("UNUSED_PARAMETER") context: Context): SupabaseClient {
        return instance ?: synchronized(this) {
            instance ?: createSupabaseClient(
                supabaseUrl = VicConfig.supabaseUrl,
                supabaseKey = VicConfig.supabaseAnonKey
            ) {
                install(Auth)
                install(Postgrest)
            }.also { instance = it }
        }
    }

    fun get(): SupabaseClient {
        return instance ?: throw IllegalStateException(
            "VicSupabase is not initialized. Ensure VicApplication.onCreate() has executed."
        )
    }
}
