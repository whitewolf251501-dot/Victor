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

val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "vic_preferences")

object VicSessionManager {
    private val LEGACY_ACCESS_TOKEN_KEY = stringPreferencesKey("access_token")
    private val LEGACY_REFRESH_TOKEN_KEY = stringPreferencesKey("refresh_token")
    private val LEGACY_USER_EMAIL_KEY = stringPreferencesKey("user_email")

    private const val SECURE_ACCESS_TOKEN_KEY = "vic_access_token"
    private const val SECURE_REFRESH_TOKEN_KEY = "vic_refresh_token"
    private const val SECURE_USER_EMAIL_KEY = "vic_user_email"

    @Volatile
    private var cachedAccessToken: String? = null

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

    suspend fun getRefreshToken(context: Context): String? {
        val secure = SecureCredentialStore.getSecret(context, SECURE_REFRESH_TOKEN_KEY)
        if (!secure.isNullOrBlank()) return secure
        return context.dataStore.data.map { it[LEGACY_REFRESH_TOKEN_KEY] }.firstOrNull()
    }

    suspend fun resolveValidAccessToken(context: Context, forceRefresh: Boolean = false): String {
        val auth = VicSupabase.get().auth
        if (forceRefresh) {
            try {
                auth.refreshCurrentSession()
                auth.currentSessionOrNull()?.let { refreshed ->
                    saveTokens(context, refreshed.accessToken, refreshed.refreshToken)
                    return refreshed.accessToken
                }
            } catch (_: Exception) {
                val refreshTok = getRefreshToken(context)
                if (!refreshTok.isNullOrBlank()) {
                    try {
                        val refreshed = auth.refreshSession(refreshTok)
                        saveTokens(context, refreshed.accessToken, refreshed.refreshToken)
                        return refreshed.accessToken
                    } catch (_: Exception) {}
                }
            }
        }
        val session = try {
            auth.currentSessionOrNull()
        } catch (_: Exception) {
            null
        }
        if (session != null) {
            return session.accessToken
        }
        return getAccessToken(context)
            ?: throw IllegalStateException("Active authentication token not found. Please log in.")
    }

    suspend fun clearSession(context: Context) {
        cachedAccessToken = null
        SecureCredentialStore.clearAll(context)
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
