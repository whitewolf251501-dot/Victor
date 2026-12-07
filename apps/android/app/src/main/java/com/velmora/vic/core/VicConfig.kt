package com.velmora.vic.core

import android.content.Context
import android.os.Build
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import com.velmora.vic.BuildConfig
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map

object VicConfig {
    private val CUSTOM_WEB_API_URL_KEY = stringPreferencesKey("custom_web_api_url")

    val supabaseUrl: String
        get() = BuildConfig.SUPABASE_URL.ifBlank {
            throw IllegalStateException("SUPABASE_URL is not configured in local.properties")
        }

    val supabaseAnonKey: String
        get() = BuildConfig.SUPABASE_ANON_KEY.ifBlank {
            throw IllegalStateException("SUPABASE_ANON_KEY is not configured in local.properties")
        }

    val isEmulator: Boolean
        get() = (Build.FINGERPRINT.startsWith("generic")
                || Build.FINGERPRINT.startsWith("unknown")
                || Build.MODEL.contains("google_sdk")
                || Build.MODEL.contains("Emulator")
                || Build.MODEL.contains("Android SDK built for x86")
                || Build.MANUFACTURER.contains("Genymotion")
                || (Build.BRAND.startsWith("generic") && Build.DEVICE.startsWith("generic"))
                || "google_sdk" == Build.PRODUCT)

    val defaultWebApiUrl: String
        get() = if (BuildConfig.VIC_WEB_API_URL.isNotBlank()) {
            BuildConfig.VIC_WEB_API_URL
        } else if (isEmulator) {
            "http://10.0.2.2:3000"
        } else {
            "https://web-kappa-three-yxcipefm7j.vercel.app"
        }

    val webApiUrl: String
        get() = defaultWebApiUrl

    suspend fun getEffectiveWebApiUrl(context: Context): String {
        val custom = context.dataStore.data.map { it[CUSTOM_WEB_API_URL_KEY] }.firstOrNull()
        return if (!custom.isNullOrBlank()) custom else defaultWebApiUrl
    }

    suspend fun setCustomWebApiUrl(context: Context, url: String) {
        context.dataStore.edit { prefs ->
            if (url.isBlank()) {
                prefs.remove(CUSTOM_WEB_API_URL_KEY)
            } else {
                prefs[CUSTOM_WEB_API_URL_KEY] = url.trim()
            }
        }
    }
}
