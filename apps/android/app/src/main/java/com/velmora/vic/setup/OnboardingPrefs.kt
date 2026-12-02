package com.velmora.vic.setup

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import com.velmora.vic.core.dataStore
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map

object OnboardingPrefs {
    private val ONBOARDING_COMPLETED_KEY = booleanPreferencesKey("onboarding_completed_v1")

    suspend fun isOnboardingCompleted(context: Context): Boolean {
        return context.dataStore.data.map { it[ONBOARDING_COMPLETED_KEY] }.firstOrNull() ?: false
    }

    suspend fun setOnboardingCompleted(context: Context, completed: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[ONBOARDING_COMPLETED_KEY] = completed
        }
    }
}
