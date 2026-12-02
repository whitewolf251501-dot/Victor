package com.velmora.vic.assistant

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings

data class AssistantRoleStatus(
    val roleApiSupported: Boolean,
    val roleAvailable: Boolean,
    val isDefaultAssistant: Boolean,
    val currentSystemAssistant: String?,
    val statusLabel: String
)

object AssistantRoleHelper {

    fun isPackageDefaultAssistantComponent(componentString: String?, packageName: String): Boolean {
        if (componentString.isNullOrBlank() || packageName.isBlank()) return false
        return componentString.startsWith("$packageName/") || componentString == packageName
    }

    fun getCurrentSystemAssistantComponent(context: Context): String? {
        return try {
            Settings.Secure.getString(context.contentResolver, "assistant")?.takeIf { it.isNotBlank() }
                ?: Settings.Secure.getString(context.contentResolver, "voice_interaction_service")
                    ?.takeIf { it.isNotBlank() }
        } catch (_: Exception) {
            null
        }
    }

    fun getAssistantStatus(context: Context): AssistantRoleStatus {
        val secureComponent = getCurrentSystemAssistantComponent(context)
        val secureHeld = isPackageDefaultAssistantComponent(secureComponent, context.packageName)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = context.getSystemService(RoleManager::class.java)
            if (roleManager != null) {
                val roleAvailable = try {
                    roleManager.isRoleAvailable(RoleManager.ROLE_ASSISTANT)
                } catch (_: Exception) {
                    false
                }
                val roleHeld = try {
                    roleAvailable && roleManager.isRoleHeld(RoleManager.ROLE_ASSISTANT)
                } catch (_: Exception) {
                    false
                }
                val isDefault = roleHeld || secureHeld
                val label = when {
                    isDefault -> "ACTIVE DEFAULT ASSISTANT"
                    !roleAvailable -> "UNAVAILABLE VIA ROLE API (USE SYSTEM SETTINGS)"
                    else -> "NOT SELECTED"
                }
                return AssistantRoleStatus(
                    roleApiSupported = true,
                    roleAvailable = roleAvailable,
                    isDefaultAssistant = isDefault,
                    currentSystemAssistant = secureComponent,
                    statusLabel = label
                )
            }
        }

        val label = if (secureHeld) "ACTIVE DEFAULT ASSISTANT" else "NOT SELECTED"
        return AssistantRoleStatus(
            roleApiSupported = false,
            roleAvailable = false,
            isDefaultAssistant = secureHeld,
            currentSystemAssistant = secureComponent,
            statusLabel = label
        )
    }

    fun createRequestRoleIntent(context: Context): Intent {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val roleManager = context.getSystemService(RoleManager::class.java)
            if (roleManager != null && roleManager.isRoleAvailable(RoleManager.ROLE_ASSISTANT)) {
                return roleManager.createRequestRoleIntent(RoleManager.ROLE_ASSISTANT)
            }
        }
        return createAssistantSettingsIntent(context)
    }

    fun createAssistantSettingsIntent(context: Context): Intent {
        val voiceIntent = Intent(Settings.ACTION_VOICE_INPUT_SETTINGS)
        if (voiceIntent.resolveActivity(context.packageManager) != null) {
            return voiceIntent
        }
        return Intent(Settings.ACTION_SETTINGS)
    }
}
