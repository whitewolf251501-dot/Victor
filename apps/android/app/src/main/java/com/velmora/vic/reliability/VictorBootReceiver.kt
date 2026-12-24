package com.velmora.vic.reliability

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.velmora.vic.core.VicSessionManager
import com.velmora.vic.overlay.VictorOverlayService
import com.velmora.vic.voice.WakeWordConfig
import com.velmora.vic.voice.WakeWordForegroundService
import com.velmora.vic.voice.WakeWordModelManager

/**
 * Restores Victor's authenticated floating companion & optional wake-word service
 * after device reboot or app update without bypassing permissions or auth gates.
 */
class VictorBootReceiver : BroadcastReceiver() {

    companion object {
        private const val PREFS_RELIABILITY = "victor_reliability_state"
        private const val KEY_OVERLAY_AUTO_RESUME = "overlay_auto_resume"

        fun setOverlayAutoResume(context: Context, enabled: Boolean) {
            context.applicationContext
                .getSharedPreferences(PREFS_RELIABILITY, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_OVERLAY_AUTO_RESUME, enabled)
                .apply()
        }

        fun shouldAutoResumeOverlay(context: Context): Boolean {
            return context.applicationContext
                .getSharedPreferences(PREFS_RELIABILITY, Context.MODE_PRIVATE)
                .getBoolean(KEY_OVERLAY_AUTO_RESUME, false)
        }
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
            return
        }

        // Strict auth check before restoring background presence
        if (!VicSessionManager.hasCachedAccessToken(context)) {
            return
        }

        // Restore persistent proactive briefing schedule across reboots/updates
        try {
            com.velmora.vic.proactive.VictorProactiveReceiver.scheduleBriefings(context)
        } catch (_: Exception) {}

        if (shouldAutoResumeOverlay(context) && Settings.canDrawOverlays(context)) {
            try {
                val overlayIntent = Intent(context, VictorOverlayService::class.java).apply {
                    this.action = VictorOverlayService.ACTION_START
                }
                ContextCompat.startForegroundService(context, overlayIntent)
            } catch (_: Exception) {}
        }

        val wakeSettings = try {
            kotlinx.coroutines.runBlocking(kotlinx.coroutines.Dispatchers.IO) {
                WakeWordConfig.get(context)
            }
        } catch (_: Exception) {
            null
        }
        val hasMic = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (wakeSettings?.enabled == true && hasMic && WakeWordModelManager.isModelInstalled(context)) {
            WakeWordForegroundService.startSafely(context)
        }
    }
}
