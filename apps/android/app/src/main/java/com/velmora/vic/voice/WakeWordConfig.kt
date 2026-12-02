package com.velmora.vic.voice

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import com.velmora.vic.core.dataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

data class WakeWordSettings(
    val enabled: Boolean = false,
    val sensitivity: Float = 0.65f,
    val batterySaverPauseOnScreenOff: Boolean = true,
    val cooldownMs: Long = 2500L
)

object WakeWordConfig {
    private val KEY_ENABLED = booleanPreferencesKey("wake_word_enabled")
    private val KEY_SENSITIVITY = floatPreferencesKey("wake_word_sensitivity")
    private val KEY_BATTERY_SAVER = booleanPreferencesKey("wake_word_battery_saver")
    private val KEY_COOLDOWN_MS = longPreferencesKey("wake_word_cooldown_ms")

    fun observe(context: Context): Flow<WakeWordSettings> {
        return context.dataStore.data.map { prefs ->
            WakeWordSettings(
                enabled = prefs[KEY_ENABLED] ?: false,
                sensitivity = (prefs[KEY_SENSITIVITY] ?: 0.65f).coerceIn(0.2f, 0.95f),
                batterySaverPauseOnScreenOff = prefs[KEY_BATTERY_SAVER] ?: true,
                cooldownMs = (prefs[KEY_COOLDOWN_MS] ?: 2500L).coerceIn(1000L, 10000L)
            )
        }
    }

    suspend fun get(context: Context): WakeWordSettings {
        return observe(context).first()
    }

    suspend fun setEnabled(context: Context, enabled: Boolean) {
        context.dataStore.edit { it[KEY_ENABLED] = enabled }
    }

    suspend fun setSensitivity(context: Context, sensitivity: Float) {
        context.dataStore.edit { it[KEY_SENSITIVITY] = sensitivity.coerceIn(0.2f, 0.95f) }
    }

    suspend fun setBatterySaverPause(context: Context, pauseOnScreenOff: Boolean) {
        context.dataStore.edit { it[KEY_BATTERY_SAVER] = pauseOnScreenOff }
    }
}
