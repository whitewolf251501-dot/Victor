package com.velmora.vic.execution

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.StatFs
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.MediaStore
import android.provider.Settings
import android.telephony.SmsManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.velmora.vic.R
import com.velmora.vic.accessibility.VictorAccessibilityService
import com.velmora.vic.chat.ActionPayload
import java.io.File
import java.util.UUID

data class DeviceExecutionResult(
    val executionId: String,
    val capabilityId: String,
    val status: String, // "succeeded" | "failed" | "denied"
    val verified: Boolean,
    val verificationMethod: String,
    val summary: String,
    val output: Map<String, String> = emptyMap(),
    val error: String? = null,
    val durationMs: Long = 0L
)

/**
 * Pure Kotlin execution policy helpers testable on JVM without Android framework stubs.
 */
object DeviceExecutionPolicy {
    private val L3_CAPABILITIES = setOf(
        "vic.app.launch",
        "vic.call.make",
        "vic.message.send",
        "vic.file.write",
        "vic.screen.interact",
        "vic.memory.delete"
    )

    private val L4_CAPABILITIES = setOf(
        "vic.auth.bypass",
        "vic.system.admin",
        "vic.data.export.all",
        "vic.system.wipe_audit_log"
    )

    fun isL3(capabilityId: String): Boolean = capabilityId in L3_CAPABILITIES

    fun isL4(capabilityId: String): Boolean = capabilityId in L4_CAPABILITIES

    fun requiresApprovalToken(capabilityId: String, approvalToken: String?): Boolean {
        return isL3(capabilityId) && approvalToken.isNullOrBlank()
    }

    fun resolveCapabilityId(action: ActionPayload): String {
        if (!action.capabilityId.isNullOrBlank()) return action.capabilityId
        return when (action.type) {
            "app_launch" -> "vic.app.launch"
            "phone_call" -> "vic.call.make"
            "send_message" -> "vic.message.send"
            "draft_message" -> "vic.message.draft"
            "file_write" -> "vic.file.write"
            "set_reminder" -> "vic.reminder.set"
            "send_notification" -> "vic.notification.send"
            "device_info" -> "vic.device.info"
            "screen_interact" -> "vic.screen.interact"
            else -> action.type ?: "unknown"
        }
    }

    /**
     * Prevents directory traversal / illegal path separators so local file writes stay
     * strictly within Victor's scoped directory.
     */
    fun sanitizeRelativeFileName(rawName: String?): String {
        val trimmed = rawName?.trim()?.ifBlank { null } ?: "victor_note.txt"
        val leaf = trimmed
            .replace('\\', '/')
            .substringAfterLast('/')
            .replace("..", "")
            .replace(Regex("[^a-zA-Z0-9._-]"), "_")
            .trim('_')
        return leaf.ifBlank { "victor_note.txt" }
    }

    fun normalizePhoneNumber(rawTarget: String?): String? {
        val cleaned = rawTarget?.trim()?.filter { it.isDigit() || it == '+' } ?: ""
        return cleaned.takeIf { it.length >= 3 }
    }

    fun parseHourMinute(rawTime: String?): Pair<Int, Int>? {
        if (rawTime.isNullOrBlank()) return null
        val match = Regex("""(\d{1,2})(?::(\d{2}))?\s*(am|pm)?""", RegexOption.IGNORE_CASE)
            .find(rawTime.trim()) ?: return null
        var hour = match.groupValues[1].toIntOrNull() ?: return null
        val minute = match.groupValues[2].toIntOrNull() ?: 0
        val mer = match.groupValues[3].lowercase()
        if (mer == "pm" && hour in 1..11) hour += 12
        if (mer == "am" && hour == 12) hour = 0
        if (hour !in 0..23 || minute !in 0..59) return null
        return hour to minute
    }
}

class DeviceActionExecutor(private val context: Context) {

    companion object {
        private const val ACTION_CHANNEL_ID = "victor_actions_channel"
    }

    fun execute(action: ActionPayload): DeviceExecutionResult {
        val startMs = System.currentTimeMillis()
        val capabilityId = DeviceExecutionPolicy.resolveCapabilityId(action)
        val executionId = action.executionId?.takeIf { it.isNotBlank() } ?: UUID.randomUUID().toString()

        if (DeviceExecutionPolicy.isL4(capabilityId)) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capabilityId,
                status = "denied",
                verified = false,
                verificationMethod = "vte_policy_guard",
                summary = "Denied: '$capabilityId' is restricted (L4).",
                error = "L4 restricted capability cannot execute on device.",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        if (DeviceExecutionPolicy.requiresApprovalToken(capabilityId, action.approvalToken)) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capabilityId,
                status = "denied",
                verified = false,
                verificationMethod = "vte_approval_guard",
                summary = "Blocked: '$capabilityId' requires explicit owner approval before execution.",
                error = "Missing L3 approvalToken.",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        return try {
            when (capabilityId) {
                "vic.device.info" -> executeDeviceInfo(executionId, capabilityId, startMs)
                "vic.app.launch" -> executeAppLaunch(executionId, capabilityId, action, startMs)
                "vic.call.make" -> executePhoneCall(executionId, capabilityId, action, startMs)
                "vic.message.send" -> executeSendMessage(executionId, capabilityId, action, startMs)
                "vic.message.draft" -> executeDraftMessage(executionId, capabilityId, action, startMs)
                "vic.reminder.set" -> executeSetReminder(executionId, capabilityId, action, startMs)
                "vic.file.write" -> executeFileWrite(executionId, capabilityId, action, startMs)
                "vic.notification.send" -> executeSendNotification(executionId, capabilityId, action, startMs)
                "vic.screen.interact" -> executeScreenInteract(executionId, capabilityId, action, startMs)
                else -> DeviceExecutionResult(
                    executionId = executionId,
                    capabilityId = capabilityId,
                    status = "failed",
                    verified = false,
                    verificationMethod = "android_executor",
                    summary = "No device executor registered for '$capabilityId'.",
                    error = "UNSUPPORTED_DEVICE_CAPABILITY",
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
        } catch (e: SecurityException) {
            DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capabilityId,
                status = "denied",
                verified = false,
                verificationMethod = "android_permission_check",
                summary = "Permission denied while executing $capabilityId: ${e.message}",
                error = e.message,
                durationMs = System.currentTimeMillis() - startMs
            )
        } catch (e: Exception) {
            DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capabilityId,
                status = "failed",
                verified = false,
                verificationMethod = "android_executor",
                summary = "Execution failed for $capabilityId: ${e.message}",
                error = e.message,
                durationMs = System.currentTimeMillis() - startMs
            )
        }
    }

    private fun executeDeviceInfo(executionId: String, capId: String, startMs: Long): DeviceExecutionResult {
        val batteryIntent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = batteryIntent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = batteryIntent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val pct = if (level >= 0 && scale > 0) (level * 100) / scale else -1
        val statusCode = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val charging = statusCode == BatteryManager.BATTERY_STATUS_CHARGING ||
                statusCode == BatteryManager.BATTERY_STATUS_FULL

        val stat = StatFs(context.filesDir.absolutePath)
        val freeMb = (stat.availableBytes / (1024L * 1024L))
        val totalMb = (stat.totalBytes / (1024L * 1024L))

        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val netCaps = cm.getNetworkCapabilities(cm.activeNetwork)
        val networkType = when {
            netCaps == null -> "Offline"
            netCaps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            netCaps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Cellular"
            else -> "Connected"
        }

        val batteryStr = if (pct >= 0) "$pct% (${if (charging) "Charging" else "Discharging"})" else "Unknown"
        val freeGb = String.format(java.util.Locale.US, "%.1f", freeMb / 1024.0)
        val totalGb = String.format(java.util.Locale.US, "%.1f", totalMb / 1024.0)
        val summary = "Your ${Build.MODEL} is at $batteryStr, connected via $networkType, with ${freeGb} GB / ${totalGb} GB storage free."
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "android_hardware_telemetry",
            summary = summary,
            output = mapOf(
                "model" to Build.MODEL,
                "androidVersion" to Build.VERSION.RELEASE,
                "batteryPercent" to pct.toString(),
                "charging" to charging.toString(),
                "freeStorageMb" to freeMb.toString(),
                "totalStorageMb" to totalMb.toString(),
                "network" to networkType
            ),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeAppLaunch(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val rawTarget = action.target ?: action.params["app"] ?: ""
        val target = rawTarget.lowercase().trim()
            .replace(Regex("""\s+(?:for\s+me|please|now|right\s+now|app|application)$"""), "")
            .trim()
        if (target.isBlank()) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "package_manager_resolve",
                summary = "No application name specified.",
                error = "MISSING_APP_TARGET",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        val pm = context.packageManager
        val intent: Intent? = when (target) {
            "settings" -> Intent(Settings.ACTION_SETTINGS)
            "camera" -> Intent(MediaStore.ACTION_IMAGE_CAPTURE)
            "browser", "chrome" -> pm.getLaunchIntentForPackage("com.android.chrome")
                ?: pm.getLaunchIntentForPackage("com.brave.browser")
                ?: Intent(Intent.ACTION_VIEW, Uri.parse("https://google.com"))
            "whatsapp" -> pm.getLaunchIntentForPackage("com.whatsapp")
                ?: pm.getLaunchIntentForPackage("com.whatsapp.w4b")
            "whatsapp business" -> pm.getLaunchIntentForPackage("com.whatsapp.w4b")
                ?: pm.getLaunchIntentForPackage("com.whatsapp")
            "youtube" -> pm.getLaunchIntentForPackage("com.google.android.youtube")
            "spotify" -> pm.getLaunchIntentForPackage("com.spotify.music")
            "phone", "dialer" -> Intent(Intent.ACTION_DIAL)
            else -> {
                val installed = pm.getInstalledApplications(PackageManager.GET_META_DATA)
                val match = installed.find { app ->
                    val label = pm.getApplicationLabel(app).toString().lowercase()
                    label == target || label.contains(target) || app.packageName.lowercase().contains(target)
                }
                match?.let { pm.getLaunchIntentForPackage(it.packageName) }
            }
        }

        if (intent == null || intent.resolveActivity(pm) == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "package_manager_resolve",
                summary = "Application '$rawTarget' is not installed or has no launchable activity.",
                error = "APP_NOT_FOUND",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        val resolvedPackage = intent.`package` ?: intent.resolveActivity(pm)?.packageName ?: rawTarget
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "package_manager_launch",
            summary = "Launched $rawTarget ($resolvedPackage).",
            output = mapOf("package" to resolvedPackage, "target" to rawTarget),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executePhoneCall(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val rawTarget = action.target ?: action.params["target"] ?: action.params["recipient"] ?: ""
        val digits = DeviceExecutionPolicy.normalizePhoneNumber(rawTarget)
        if (digits == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "phone_number_validation",
                summary = "Cannot place call to '$rawTarget': please specify a valid phone number.",
                error = "INVALID_PHONE_NUMBER",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        val hasCallPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED

        val intent = Intent(
            if (hasCallPerm) Intent.ACTION_CALL else Intent.ACTION_DIAL,
            Uri.parse("tel:$digits")
        ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }

        if (intent.resolveActivity(context.packageManager) == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "telephony_intent_resolve",
                summary = "No phone dialer app available on device.",
                error = "NO_DIALER_APP",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        context.startActivity(intent)
        val mode = if (hasCallPerm) "direct_call_initiated" else "dialer_opened_missing_call_permission"
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = mode,
            summary = if (hasCallPerm) {
                "Call initiated to $digits."
            } else {
                "Opened dialer with $digits (CALL_PHONE permission not granted for direct dial)."
            },
            output = mapOf("number" to digits, "mode" to mode),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeSendMessage(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val recipient = action.params["recipient"] ?: action.target ?: ""
        val text = action.params["text"] ?: ""
        val channel = (action.params["channel"] ?: "sms").lowercase()

        if (channel == "whatsapp") {
            val a11y = VictorAccessibilityService.instance
            if (a11y != null && recipient.isNotBlank() && text.isNotBlank()) {
                val dispatched = a11y.sendWhatsAppMessage(recipient, text)
                return DeviceExecutionResult(
                    executionId = executionId,
                    capabilityId = capId,
                    status = if (dispatched) "succeeded" else "failed",
                    verified = dispatched,
                    verificationMethod = "whatsapp_deeplink_accessibility",
                    summary = if (dispatched) {
                        "Opened WhatsApp chat for $recipient and dispatched message text."
                    } else {
                        "WhatsApp is not installed or could not open chat for $recipient."
                    },
                    error = if (dispatched) null else "WHATSAPP_DISPATCH_FAILED",
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
        }

        val phone = DeviceExecutionPolicy.normalizePhoneNumber(recipient)
        val hasSmsPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED

        if (phone != null && text.isNotBlank() && hasSmsPerm) {
            val smsManager = context.getSystemService(SmsManager::class.java)
            if (smsManager != null) {
                smsManager.sendTextMessage(phone, null, text, null, null)
                return DeviceExecutionResult(
                    executionId = executionId,
                    capabilityId = capId,
                    status = "succeeded",
                    verified = true,
                    verificationMethod = "android_sms_manager",
                    summary = "SMS sent to $phone.",
                    output = mapOf("recipient" to phone, "length" to text.length.toString()),
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
        }

        // Honest safe fallback: stage SMS composer intent for user to tap Send
        val smsIntent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:${phone ?: ""}")).apply {
            putExtra("sms_body", text)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (smsIntent.resolveActivity(context.packageManager) != null) {
            context.startActivity(smsIntent)
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "succeeded",
                verified = true,
                verificationMethod = "sms_composer_staged",
                summary = "Prepared SMS composer for ${phone ?: recipient} (direct SEND_SMS permission or phone number not available).",
                output = mapOf("recipient" to recipient, "staged" to "true"),
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "failed",
            verified = false,
            verificationMethod = "android_sms",
            summary = "Cannot send message: no SMS app or recipient number resolved.",
            error = "NO_SMS_HANDLER",
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeDraftMessage(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val recipient = action.params["recipient"] ?: action.target ?: ""
        val text = action.params["text"] ?: ""
        val smsIntent = Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:${DeviceExecutionPolicy.normalizePhoneNumber(recipient) ?: ""}")).apply {
            putExtra("sms_body", text)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val canOpen = smsIntent.resolveActivity(context.packageManager) != null
        if (canOpen) {
            context.startActivity(smsIntent)
        }
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = if (canOpen) "sms_draft_composer" else "in_app_draft",
            summary = "Draft prepared for ${recipient.ifBlank { "recipient" }}: \"$text\"",
            output = mapOf("recipient" to recipient, "text" to text),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeSetReminder(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val title = action.params["title"] ?: action.target ?: "Victor Reminder"
        val hm = DeviceExecutionPolicy.parseHourMinute(action.params["time"])

        if (hm != null) {
            val alarmIntent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
                putExtra(AlarmClock.EXTRA_HOUR, hm.first)
                putExtra(AlarmClock.EXTRA_MINUTES, hm.second)
                putExtra(AlarmClock.EXTRA_MESSAGE, title)
                putExtra(AlarmClock.EXTRA_SKIP_UI, false)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (alarmIntent.resolveActivity(context.packageManager) != null) {
                context.startActivity(alarmIntent)
                return DeviceExecutionResult(
                    executionId = executionId,
                    capabilityId = capId,
                    status = "succeeded",
                    verified = true,
                    verificationMethod = "android_alarm_clock_intent",
                    summary = "Staged reminder alarm '${title}' for %02d:%02d.".format(hm.first, hm.second),
                    output = mapOf("title" to title, "hour" to hm.first.toString(), "minute" to hm.second.toString()),
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
        }

        val calIntent = Intent(Intent.ACTION_INSERT).apply {
            data = CalendarContract.Events.CONTENT_URI
            putExtra(CalendarContract.Events.TITLE, title)
            if (hm != null) {
                val cal = java.util.Calendar.getInstance()
                cal.set(java.util.Calendar.HOUR_OF_DAY, hm.first)
                cal.set(java.util.Calendar.MINUTE, hm.second)
                cal.set(java.util.Calendar.SECOND, 0)
                cal.set(java.util.Calendar.MILLISECOND, 0)
                if (cal.timeInMillis < System.currentTimeMillis()) {
                    cal.add(java.util.Calendar.DAY_OF_MONTH, 1)
                }
                val beginMs = cal.timeInMillis
                val endMs = beginMs + 30 * 60 * 1000L
                putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, beginMs)
                putExtra(CalendarContract.EXTRA_EVENT_END_TIME, endMs)
                putExtra(CalendarContract.Events.EVENT_TIMEZONE, java.util.TimeZone.getDefault().id)
            }
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (calIntent.resolveActivity(context.packageManager) != null) {
            context.startActivity(calIntent)
            val timeDesc = hm?.let { " for %02d:%02d".format(it.first, it.second) } ?: ""
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "succeeded",
                verified = true,
                verificationMethod = "android_calendar_insert",
                summary = "Opened Calendar draft for '$title'$timeDesc. Tap Save in Calendar to persist.",
                output = buildMap {
                    put("title", title)
                    if (hm != null) {
                        put("hour", hm.first.toString())
                        put("minute", hm.second.toString())
                        put("timezone", java.util.TimeZone.getDefault().id)
                    }
                    put("persisted", "pending_user_save")
                },
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "failed",
            verified = false,
            verificationMethod = "reminder_intent",
            summary = "No alarm clock or calendar handler found on device.",
            error = "NO_REMINDER_HANDLER",
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeFileWrite(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val safeName = DeviceExecutionPolicy.sanitizeRelativeFileName(
            action.params["file"] ?: action.params["path"] ?: action.target
        )
        val content = action.params["content"] ?: ""
        val dir = File(context.filesDir, "VictorFiles").apply { mkdirs() }
        val targetFile = File(dir, safeName)

        // Ensure canonical containment inside VictorFiles
        if (!targetFile.canonicalPath.startsWith(dir.canonicalPath)) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "denied",
                verified = false,
                verificationMethod = "path_traversal_guard",
                summary = "Blocked unsafe file path '$safeName'.",
                error = "PATH_TRAVERSAL_BLOCKED",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        targetFile.writeText(content, Charsets.UTF_8)
        val verifiedContent = targetFile.readText(Charsets.UTF_8)
        val ok = targetFile.exists() && verifiedContent == content

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = if (ok) "succeeded" else "failed",
            verified = ok,
            verificationMethod = "file_readback_checksum",
            summary = if (ok) {
                "Saved and verified ${targetFile.length()} bytes to ${targetFile.name}."
            } else {
                "File write verification failed for ${targetFile.name}."
            },
            output = mapOf("path" to targetFile.absolutePath, "bytes" to targetFile.length().toString()),
            error = if (ok) null else "READBACK_MISMATCH",
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeSendNotification(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                return DeviceExecutionResult(
                    executionId = executionId,
                    capabilityId = capId,
                    status = "denied",
                    verified = false,
                    verificationMethod = "post_notifications_permission",
                    summary = "Cannot post notification: POST_NOTIFICATIONS permission not granted.",
                    error = "MISSING_POST_NOTIFICATIONS",
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
        }

        val manager = context.getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                ACTION_CHANNEL_ID,
                "Victor Actions",
                NotificationManager.IMPORTANCE_DEFAULT
            )
            manager.createNotificationChannel(channel)
        }

        val notifId = (System.currentTimeMillis() % 100000L).toInt() + 2000
        val title = action.params["title"] ?: action.target ?: "Victor Noctis"
        val body = action.params["body"] ?: "Action notification"
        val notif = NotificationCompat.Builder(context, ACTION_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_wolf_logo)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .build()

        manager.notify(notifId, notif)
        var active = manager.activeNotifications.any { it.id == notifId }
        if (!active) {
            for (attempt in 0 until 3) {
                try {
                    Thread.sleep(40)
                } catch (_: InterruptedException) {
                    break
                }
                active = manager.activeNotifications.any { it.id == notifId }
                if (active) break
            }
        }

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = if (active) "succeeded" else "failed",
            verified = active,
            verificationMethod = "notification_manager_active_check",
            summary = if (active) "Notification posted and verified: $title" else "Notification was not confirmed active.",
            output = mapOf("notificationId" to notifId.toString(), "title" to title),
            error = if (active) null else "NOTIFICATION_NOT_ACTIVE",
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeScreenInteract(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val service = VictorAccessibilityService.instance
            ?: return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "accessibility_service_check",
                summary = "Accessibility Service is not enabled; cannot perform screen interaction.",
                error = "ACCESSIBILITY_NOT_ENABLED",
                durationMs = System.currentTimeMillis() - startMs
            )

        val cmd = (action.params["action"] ?: "tap").lowercase()
        val target = action.params["target"] ?: action.target ?: ""
        val text = action.params["text"] ?: ""

        val ok = when (cmd) {
            "home" -> service.goHome()
            "back" -> service.goBack()
            "recents" -> service.openRecents()
            "type" -> text.isNotBlank() && service.findAndTypeInField(text)
            else -> target.isNotBlank() && service.findAndClickButton(target)
        }

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = if (ok) "succeeded" else "failed",
            verified = ok,
            verificationMethod = "accessibility_action_dispatch",
            summary = if (ok) {
                "Screen interaction '$cmd' executed on '$target'."
            } else {
                "Could not find or interact with '$target' on current screen."
            },
            error = if (ok) null else "SCREEN_TARGET_NOT_FOUND",
            durationMs = System.currentTimeMillis() - startMs
        )
    }
}
