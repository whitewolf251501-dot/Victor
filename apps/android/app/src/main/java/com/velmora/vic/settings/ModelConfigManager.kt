package com.velmora.vic.settings

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.velmora.vic.security.SecureCredentialStore
import kotlinx.coroutines.flow.first

private val Context.aiModelDataStore by preferencesDataStore(name = "victor_model_settings")

object ModelConfigManager {
    private val LEGACY_KEY_GROQ_API_KEY = stringPreferencesKey("groq_api_key")
    private const val SECURE_KEY_GROQ = "model_groq_api_key"
    private val KEY_ACTIVE_MODEL = stringPreferencesKey("active_model_name")
    private val KEY_GROQ_SYNCED = booleanPreferencesKey("groq_synced_to_backend_v1")

    suspend fun getGroqApiKey(context: Context): String {
        val secure = SecureCredentialStore.getSecret(context, SECURE_KEY_GROQ)
        if (!secure.isNullOrEmpty()) return secure

        // One-time migration from legacy plaintext DataStore into AndroidKeyStore AES-GCM
        val prefs = context.aiModelDataStore.data.first()
        val legacy = prefs[LEGACY_KEY_GROQ_API_KEY]
        if (!legacy.isNullOrEmpty()) {
            SecureCredentialStore.putSecret(context, SECURE_KEY_GROQ, legacy)
            context.aiModelDataStore.edit { it.remove(LEGACY_KEY_GROQ_API_KEY) }
            return legacy
        }
        return ""
    }

    suspend fun setGroqApiKey(context: Context, key: String) {
        SecureCredentialStore.putSecret(context, SECURE_KEY_GROQ, key.trim())
        context.aiModelDataStore.edit {
            it.remove(LEGACY_KEY_GROQ_API_KEY)
            it[KEY_GROQ_SYNCED] = false
        }
    }

    suspend fun isGroqSyncedToBackend(context: Context): Boolean {
        val prefs = context.aiModelDataStore.data.first()
        return prefs[KEY_GROQ_SYNCED] == true
    }

    suspend fun setGroqSyncedToBackend(context: Context, synced: Boolean) {
        context.aiModelDataStore.edit { prefs ->
            prefs[KEY_GROQ_SYNCED] = synced
        }
    }

    suspend fun getActiveModel(context: Context): String {
        val prefs = context.aiModelDataStore.data.first()
        return prefs[KEY_ACTIVE_MODEL] ?: "openai/gpt-oss-120b"
    }

    suspend fun setActiveModel(context: Context, model: String) {
        context.aiModelDataStore.edit { prefs ->
            prefs[KEY_ACTIVE_MODEL] = model
        }
    }
}
