package com.velmora.vic.assistant

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import com.velmora.vic.overlay.VictorOverlayService
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Official Android VoiceInteractionService for Victor Noctis.
 * Activated by the system when Victor is selected as the device's default digital assistant.
 */
class VictorVoiceInteractionService : VoiceInteractionService() {

    companion object {
        private val _isReady = MutableStateFlow(false)
        val isReady: StateFlow<Boolean> = _isReady.asStateFlow()
    }

    override fun onReady() {
        super.onReady()
        _isReady.value = true

        // Warm the persistent overlay only if user is authenticated and overlay permission is granted.
        // Guard against Android 12+ background FGS restrictions when system binds at boot.
        if (AssistantInvocationRouter.isAuthenticatedFast(this) && Settings.canDrawOverlays(this)) {
            val intent = Intent(this, VictorOverlayService::class.java).apply {
                action = VictorOverlayService.ACTION_START
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    startForegroundService(intent)
                } else {
                    startService(intent)
                }
            } catch (_: Exception) {
                // System will wake Victor via onShow() when the user invokes the assistant gesture
            }
        }
    }

    override fun onLaunchVoiceAssistFromKeyguard() {
        super.onLaunchVoiceAssistFromKeyguard()
        val args = Bundle().apply {
            putBoolean("from_keyguard", true)
        }
        try {
            showSession(args, VoiceInteractionSession.SHOW_WITH_ASSIST)
        } catch (_: Exception) {}
    }

    override fun onShutdown() {
        _isReady.value = false
        super.onShutdown()
    }
}
