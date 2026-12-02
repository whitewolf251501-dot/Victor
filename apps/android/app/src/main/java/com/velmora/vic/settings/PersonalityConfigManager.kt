package com.velmora.vic.settings

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first

private val Context.personalityDataStore by preferencesDataStore(name = "victor_personality")

object PersonalityConfigManager {
    private val KEY_CUSTOM_PROMPT = stringPreferencesKey("custom_prompt_instructions")

    suspend fun getCustomPrompt(context: Context): String {
        val prefs = context.personalityDataStore.data.first()
        return prefs[KEY_CUSTOM_PROMPT] ?: ""
    }

    suspend fun setCustomPrompt(context: Context, prompt: String) {
        context.personalityDataStore.edit { prefs ->
            prefs[KEY_CUSTOM_PROMPT] = prompt
        }
    }
}
