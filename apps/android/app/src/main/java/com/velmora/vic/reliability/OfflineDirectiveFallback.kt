package com.velmora.vic.reliability

import android.content.Context
import com.velmora.vic.chat.ActionPayload
import com.velmora.vic.execution.DeviceActionExecutor
import com.velmora.vic.execution.DeviceExecutionResult

/**
 * Provides genuine offline local execution ONLY for permitted low-risk L0-L2 capabilities
 * when cloud gateway / network is unreachable. Consequential L3 operations are NEVER
 * auto-executed offline.
 */
object OfflineDirectiveFallback {

    fun parseSafeLocalAction(rawText: String): ActionPayload? {
        val clean = rawText.trim()
        val lower = clean.lowercase()

        // L0: Local hardware telemetry
        if (Regex("""(?:battery|device\s+info|device\s+status|free\s+storage|storage)""").containsMatchIn(lower)) {
            return ActionPayload(
                type = "device_info",
                capabilityId = "vic.device.info"
            )
        }

        // L2: Launch installed app
        val openMatch = Regex("""^(?:open|launch)\s+(.+)$""", RegexOption.IGNORE_CASE).find(clean)
        if (openMatch != null) {
            val target = openMatch.groupValues[1].trim()
            if (target.isNotEmpty() && target.lowercase() !in setOf("settings_secret", "vault")) {
                return ActionPayload(
                    type = "app_launch",
                    capabilityId = "vic.app.launch",
                    target = target,
                    params = mapOf("app" to target)
                )
            }
        }

        // L2: Local alarm / calendar reminder
        val reminderMatch = Regex("""^(?:set\s+(?:a\s+)?reminder(?:\s+for|\s+to)?|remind\s+me(?:\s+to)?)\s+(.+)$""", RegexOption.IGNORE_CASE)
            .find(clean)
        if (reminderMatch != null) {
            val raw = reminderMatch.groupValues[1].trim()
            val timeMatch = Regex("""\bat\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)""", RegexOption.IGNORE_CASE).find(raw)
            val params = mutableMapOf("title" to (timeMatch?.let { raw.replace(it.value, "").trim() } ?: raw).ifBlank { raw })
            if (timeMatch != null) {
                params["time"] = timeMatch.groupValues[1].trim()
            }
            return ActionPayload(
                type = "set_reminder",
                capabilityId = "vic.reminder.set",
                params = params
            )
        }

        return null
    }

    fun tryExecuteOffline(context: Context, message: String): DeviceExecutionResult? {
        val payload = parseSafeLocalAction(message) ?: return null
        return DeviceActionExecutor(context).execute(payload)
    }
}
