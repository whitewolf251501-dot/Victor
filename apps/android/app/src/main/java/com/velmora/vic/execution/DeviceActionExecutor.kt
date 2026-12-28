package com.velmora.vic.execution

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.StatFs
import android.os.SystemClock
import android.provider.AlarmClock
import android.provider.CalendarContract
import android.provider.ContactsContract
import android.provider.MediaStore
import android.provider.Settings
import android.telephony.SmsManager
import android.view.KeyEvent
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.velmora.vic.R
import com.velmora.vic.accessibility.VictorAccessibilityService
import com.velmora.vic.chat.ActionPayload
import com.velmora.vic.notifications.VictorNotificationListenerService
import java.io.File
import java.util.Calendar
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
        "vic.whatsapp.send",
        "vic.notifications.reply",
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
            "set_alarm" -> "vic.alarm.set"
            "set_timer" -> "vic.timer.set"
            "toggle_flashlight", "flashlight" -> "vic.flashlight.toggle"
            "set_volume", "volume" -> "vic.volume.set"
            "media_control" -> "vic.media.control"
            "media_play_search", "play_media" -> "vic.media.play_search"
            "maps_navigate", "navigate" -> "vic.maps.navigate"
            "open_settings", "settings_open" -> "vic.settings.open"
            "set_dnd", "dnd" -> "vic.dnd.set"
            "set_brightness", "brightness" -> "vic.brightness.set"
            "alarm_manage", "show_alarms" -> "vic.alarm.manage"
            "whatsapp_send", "send_whatsapp" -> "vic.whatsapp.send"
            "notifications_read", "read_notifications" -> "vic.notifications.read"
            "notifications_reply", "reply_notification" -> "vic.notifications.reply"
            "sms_read", "read_sms" -> "vic.sms.read"
            "send_notification" -> "vic.notification.send"
            "device_info" -> "vic.device.info"
            "screen_interact" -> "vic.screen.interact"
            else -> action.type ?: "unknown"
        }
    }

    /**
     * Resolves app launch target across legacy and backend parameter names (`target`, `app`, `appName`, `package`).
     */
    fun resolveAppLaunchTarget(action: ActionPayload): String {
        val raw = action.target
            ?: action.params["appName"]
            ?: action.params["app"]
            ?: action.params["package"]
            ?: action.params["name"]
            ?: ""
        return raw.trim()
    }

    /**
     * Resolves alarm hour/minute from `minutesFromNow`, explicit `hour`/`minute`, or `time` string.
     */
    fun resolveAlarmHourMinute(
        action: ActionPayload,
        nowMillis: Long = System.currentTimeMillis()
    ): Pair<Int, Int>? {
        val minutesFromNow = action.params["minutesFromNow"]?.toIntOrNull()
            ?: action.params["inMinutes"]?.toIntOrNull()
        if (minutesFromNow != null && minutesFromNow > 0) {
            val cal = Calendar.getInstance().apply {
                timeInMillis = nowMillis
                add(Calendar.MINUTE, minutesFromNow)
            }
            return cal.get(Calendar.HOUR_OF_DAY) to cal.get(Calendar.MINUTE)
        }

        val explicitHour = action.params["hour"]?.toIntOrNull()
        val explicitMinute = action.params["minute"]?.toIntOrNull()
        if (explicitHour != null && explicitHour in 0..23 && (explicitMinute == null || explicitMinute in 0..59)) {
            return explicitHour to (explicitMinute ?: 0)
        }

        return parseHourMinute(action.params["time"] ?: action.target)
    }

    /**
     * Resolves timer duration in seconds from `seconds`, `minutes`, `minutesFromNow`, or `duration`.
     */
    fun parseTimerSeconds(action: ActionPayload): Int? {
        action.params["seconds"]?.toIntOrNull()?.takeIf { it > 0 }?.let { return it }
        action.params["durationSeconds"]?.toIntOrNull()?.takeIf { it > 0 }?.let { return it }
        action.params["minutes"]?.toIntOrNull()?.takeIf { it > 0 }?.let { return it * 60 }
        action.params["minutesFromNow"]?.toIntOrNull()?.takeIf { it > 0 }?.let { return it * 60 }
        action.params["hours"]?.toIntOrNull()?.takeIf { it > 0 }?.let { return it * 3600 }

        val raw = (action.params["duration"] ?: action.target ?: "").lowercase().trim()
        if (raw.isBlank()) return null
        var total = 0
        Regex("""(\d+)\s*(h|hr|hrs|hour|hours)""").find(raw)?.let {
            total += it.groupValues[1].toInt() * 3600
        }
        Regex("""(\d+)\s*(m|min|mins|minute|minutes)""").find(raw)?.let {
            total += it.groupValues[1].toInt() * 60
        }
        Regex("""(\d+)\s*(s|sec|secs|second|seconds)""").find(raw)?.let {
            total += it.groupValues[1].toInt()
        }
        return total.takeIf { it > 0 }
    }

    /**
     * Parses boolean toggle intent (`on`, `off`, `true`, `false`, `enable`, `disable`). Returns null for `toggle`.
     */
    fun parseToggleState(raw: String?): Boolean? {
        return when (raw?.lowercase()?.trim()) {
            "on", "true", "enable", "enabled", "1", "start" -> true
            "off", "false", "disable", "disabled", "0", "stop", "close" -> false
            else -> null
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
                "vic.alarm.set" -> executeSetAlarm(executionId, capabilityId, action, startMs)
                "vic.timer.set" -> executeSetTimer(executionId, capabilityId, action, startMs)
                "vic.flashlight.toggle" -> executeFlashlightToggle(executionId, capabilityId, action, startMs)
                "vic.volume.set" -> executeVolumeSet(executionId, capabilityId, action, startMs)
                "vic.media.control" -> executeMediaControl(executionId, capabilityId, action, startMs)
                "vic.media.play_search" -> executeMediaPlaySearch(executionId, capabilityId, action, startMs)
                "vic.maps.navigate" -> executeMapsNavigate(executionId, capabilityId, action, startMs)
                "vic.settings.open" -> executeOpenSettings(executionId, capabilityId, action, startMs)
                "vic.dnd.set" -> executeDndSet(executionId, capabilityId, action, startMs)
                "vic.brightness.set" -> executeBrightnessSet(executionId, capabilityId, action, startMs)
                "vic.alarm.manage" -> executeAlarmManage(executionId, capabilityId, action, startMs)
                "vic.whatsapp.send" -> executeWhatsAppSend(executionId, capabilityId, action, startMs)
                "vic.notifications.read" -> executeReadNotifications(executionId, capabilityId, action, startMs)
                "vic.notifications.reply" -> executeReplyNotification(executionId, capabilityId, action, startMs)
                "vic.sms.read" -> executeReadSms(executionId, capabilityId, action, startMs)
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
        val rawTarget = DeviceExecutionPolicy.resolveAppLaunchTarget(action)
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
            ?: resolveContactPhone(rawTarget)
        if (digits == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "phone_number_validation",
                summary = "Cannot place call to '$rawTarget': no matching contact or valid phone number found.",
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

    private fun executeSetAlarm(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val hm = DeviceExecutionPolicy.resolveAlarmHourMinute(action)
            ?: return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "alarm_time_parse",
                summary = "Could not determine alarm time. Please specify a time (e.g., 7:30 am) or minutes from now.",
                error = "INVALID_ALARM_TIME",
                durationMs = System.currentTimeMillis() - startMs
            )

        val label = action.params["title"] ?: action.params["label"] ?: action.params["message"] ?: "Victor Alarm"
        val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
            putExtra(AlarmClock.EXTRA_HOUR, hm.first)
            putExtra(AlarmClock.EXTRA_MINUTES, hm.second)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        if (intent.resolveActivity(context.packageManager) == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "android_alarm_clock_intent",
                summary = "No Clock app available on device to set an alarm.",
                error = "NO_CLOCK_APP",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        context.startActivity(intent)
        val formatted = "%02d:%02d".format(hm.first, hm.second)
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "android_alarm_clock_intent",
            summary = "Alarm '$label' dispatched to Clock app for $formatted.",
            output = mapOf(
                "label" to label,
                "hour" to hm.first.toString(),
                "minute" to hm.second.toString(),
                "time" to formatted
            ),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeSetTimer(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val seconds = DeviceExecutionPolicy.parseTimerSeconds(action)
            ?: return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "timer_duration_parse",
                summary = "Could not determine timer duration. Please specify seconds or minutes.",
                error = "INVALID_TIMER_DURATION",
                durationMs = System.currentTimeMillis() - startMs
            )

        val label = action.params["title"] ?: action.params["label"] ?: action.params["message"] ?: "Victor Timer"
        val intent = Intent(AlarmClock.ACTION_SET_TIMER).apply {
            putExtra(AlarmClock.EXTRA_LENGTH, seconds)
            putExtra(AlarmClock.EXTRA_MESSAGE, label)
            putExtra(AlarmClock.EXTRA_SKIP_UI, true)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        if (intent.resolveActivity(context.packageManager) == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "android_timer_intent",
                summary = "No Clock app available on device to set a timer.",
                error = "NO_CLOCK_APP",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        context.startActivity(intent)
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "android_timer_intent",
            summary = "Timer '$label' started for ${seconds}s.",
            output = mapOf("label" to label, "seconds" to seconds.toString()),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeFlashlightToggle(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val rawState = action.params["state"] ?: action.params["enabled"] ?: action.target
        val desiredState = DeviceExecutionPolicy.parseToggleState(rawState) ?: true

        val camManager = context.getSystemService(Context.CAMERA_SERVICE) as CameraManager
        val flashCameraId = camManager.cameraIdList.firstOrNull { id ->
            val chars = camManager.getCameraCharacteristics(id)
            chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        } ?: return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "failed",
            verified = false,
            verificationMethod = "camera_flash_availability",
            summary = "No camera flash hardware found on this device.",
            error = "NO_FLASH_HARDWARE",
            durationMs = System.currentTimeMillis() - startMs
        )

        camManager.setTorchMode(flashCameraId, desiredState)
        val stateWord = if (desiredState) "ON" else "OFF"
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "camera_manager_torch_mode",
            summary = "Flashlight turned $stateWord.",
            output = mapOf("cameraId" to flashCameraId, "enabled" to desiredState.toString()),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeVolumeSet(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val streamName = (action.params["stream"] ?: "media").lowercase().trim()
        val stream = when (streamName) {
            "ring", "ringer" -> AudioManager.STREAM_RING
            "alarm" -> AudioManager.STREAM_ALARM
            "notification", "notif" -> AudioManager.STREAM_NOTIFICATION
            "call", "voice" -> AudioManager.STREAM_VOICE_CALL
            else -> AudioManager.STREAM_MUSIC
        }

        val maxVol = audio.getStreamMaxVolume(stream)
        val mode = (action.params["action"] ?: action.params["mode"] ?: "").lowercase().trim()
        val levelPct = action.params["percent"]?.toIntOrNull() ?: action.params["level"]?.toIntOrNull()

        val newVol = when {
            mode == "mute" -> 0
            mode == "max" -> maxVol
            mode == "up" || mode == "increase" -> (audio.getStreamVolume(stream) + (maxVol / 5).coerceAtLeast(1)).coerceAtMost(maxVol)
            mode == "down" || mode == "decrease" -> (audio.getStreamVolume(stream) - (maxVol / 5).coerceAtLeast(1)).coerceAtLeast(0)
            levelPct != null -> ((levelPct.coerceIn(0, 100) / 100.0) * maxVol).toInt().coerceIn(0, maxVol)
            else -> return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "audio_manager_validation",
                summary = "Specify a volume percent (0-100) or mode (up/down/mute/max).",
                error = "INVALID_VOLUME_REQUEST",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        audio.setStreamVolume(stream, newVol, AudioManager.FLAG_SHOW_UI)
        val actualVol = audio.getStreamVolume(stream)
        val actualPct = if (maxVol > 0) (actualVol * 100) / maxVol else 0
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = actualVol == newVol,
            verificationMethod = "audio_manager_readback",
            summary = "Set $streamName volume to $actualPct% ($actualVol/$maxVol).",
            output = mapOf("stream" to streamName, "volume" to actualVol.toString(), "maxVolume" to maxVol.toString(), "percent" to actualPct.toString()),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeMediaControl(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val cmd = (action.params["command"] ?: action.params["action"] ?: action.target ?: "").lowercase().trim()
        val keyCode = when (cmd) {
            "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
            "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
            "toggle", "play_pause", "resume" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "next", "skip" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "previous", "prev", "back" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
            else -> return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "media_key_validation",
                summary = "Unknown media command '$cmd'. Use play, pause, toggle, next, previous, or stop.",
                error = "INVALID_MEDIA_COMMAND",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val eventTime = SystemClock.uptimeMillis()
        audio.dispatchMediaKeyEvent(KeyEvent(eventTime, eventTime, KeyEvent.ACTION_DOWN, keyCode, 0))
        audio.dispatchMediaKeyEvent(KeyEvent(eventTime, eventTime, KeyEvent.ACTION_UP, keyCode, 0))

        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "audio_manager_media_key_dispatch",
            summary = "Dispatched media command '$cmd'.",
            output = mapOf("command" to cmd, "keyCode" to keyCode.toString()),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeMapsNavigate(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val destination = (action.params["destination"] ?: action.params["query"] ?: action.target ?: "").trim()
        if (destination.isBlank()) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "maps_intent_validation",
                summary = "No destination or search query specified for navigation.",
                error = "MISSING_DESTINATION",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        val mode = (action.params["mode"] ?: "navigate").lowercase().trim()
        val encoded = Uri.encode(destination)
        val uri = if (mode == "search" || mode == "nearby") {
            Uri.parse("geo:0,0?q=$encoded")
        } else {
            Uri.parse("google.navigation:q=$encoded")
        }

        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val fallback = Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=$encoded")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val resolved = when {
            intent.resolveActivity(context.packageManager) != null -> intent
            fallback.resolveActivity(context.packageManager) != null -> fallback
            else -> null
        } ?: return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "failed",
            verified = false,
            verificationMethod = "maps_intent_resolve",
            summary = "No maps or navigation app found on device.",
            error = "NO_MAPS_APP",
            durationMs = System.currentTimeMillis() - startMs
        )

        context.startActivity(resolved)
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "maps_intent_launch",
            summary = "Opened maps ($mode) for '$destination'.",
            output = mapOf("destination" to destination, "mode" to mode),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeOpenSettings(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val setting = (action.params["setting"] ?: action.params["panel"] ?: action.target ?: "").lowercase().trim()
        val panelAction = when (setting) {
            "wifi", "wi-fi" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_WIFI else Settings.ACTION_WIFI_SETTINGS
            "internet", "data", "mobile_data", "cellular" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_INTERNET_CONNECTIVITY else Settings.ACTION_NETWORK_OPERATOR_SETTINGS
            "bluetooth", "bt" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "nfc" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_NFC else Settings.ACTION_NFC_SETTINGS
            "volume", "sound" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) Settings.Panel.ACTION_VOLUME else Settings.ACTION_SOUND_SETTINGS
            "display", "brightness" -> Settings.ACTION_DISPLAY_SETTINGS
            "airplane", "flight" -> Settings.ACTION_AIRPLANE_MODE_SETTINGS
            "battery" -> Settings.ACTION_BATTERY_SAVER_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }

        val intent = Intent(panelAction).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        if (intent.resolveActivity(context.packageManager) == null) {
            return DeviceExecutionResult(
                executionId = executionId,
                capabilityId = capId,
                status = "failed",
                verified = false,
                verificationMethod = "settings_panel_resolve",
                summary = "Settings panel for '$setting' is not available on this device.",
                error = "SETTINGS_PANEL_UNAVAILABLE",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        context.startActivity(intent)
        return DeviceExecutionResult(
            executionId = executionId,
            capabilityId = capId,
            status = "succeeded",
            verified = true,
            verificationMethod = "settings_panel_launch",
            summary = "Opened '$setting' settings panel (Android 10+ requires manual tap for system radios).",
            output = mapOf("setting" to setting, "action" to panelAction),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    /**
     * Fuzzy contact lookup using ContactsContract when user says a name (e.g. "Mom", "Rahul").
     */
    private fun resolveContactPhone(rawName: String): String? {
        val query = rawName.trim()
        if (query.isBlank()) return null
        val hasPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CONTACTS
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPerm) return null

        val uri = ContactsContract.CommonDataKinds.Phone.CONTENT_URI
        val projection = arrayOf(
            ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
            ContactsContract.CommonDataKinds.Phone.NUMBER
        )
        val selection = "${ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME} LIKE ?"
        val args = arrayOf("%$query%")
        return try {
            context.contentResolver.query(uri, projection, selection, args, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val numberIdx = cursor.getColumnIndexOrThrow(ContactsContract.CommonDataKinds.Phone.NUMBER)
                    DeviceExecutionPolicy.normalizePhoneNumber(cursor.getString(numberIdx))
                } else {
                    null
                }
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun executeDndSet(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val mode = (action.params["mode"] ?: action.params["state"] ?: action.target ?: "on").lowercase().trim()
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        return when (mode) {
            "vibrate" -> {
                audio.ringerMode = AudioManager.RINGER_MODE_VIBRATE
                DeviceExecutionResult(
                    executionId, capId, "succeeded", true, "audio_manager_ringer_mode",
                    "Phone set to Vibrate mode.",
                    mapOf("mode" to "vibrate"),
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
            "normal", "ring", "sound" -> {
                audio.ringerMode = AudioManager.RINGER_MODE_NORMAL
                if (nm.isNotificationPolicyAccessGranted) {
                    nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL)
                }
                DeviceExecutionResult(
                    executionId, capId, "succeeded", true, "audio_manager_ringer_mode",
                    "Phone set to Normal ring mode.",
                    mapOf("mode" to "normal"),
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
            else -> {
                val enable = DeviceExecutionPolicy.parseToggleState(mode) ?: true
                if (!nm.isNotificationPolicyAccessGranted) {
                    val settingsIntent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    if (settingsIntent.resolveActivity(context.packageManager) != null) {
                        context.startActivity(settingsIntent)
                    }
                    return DeviceExecutionResult(
                        executionId, capId, "denied", false, "dnd_policy_access_check",
                        "Do Not Disturb access not granted. Opened DND permission settings — enable Victor and try again.",
                        error = "MISSING_DND_PERMISSION",
                        durationMs = System.currentTimeMillis() - startMs
                    )
                }
                val filter = if (enable) NotificationManager.INTERRUPTION_FILTER_PRIORITY else NotificationManager.INTERRUPTION_FILTER_ALL
                nm.setInterruptionFilter(filter)
                DeviceExecutionResult(
                    executionId, capId, "succeeded", true, "notification_manager_dnd",
                    "Do Not Disturb turned ${if (enable) "ON" else "OFF"}.",
                    mapOf("enabled" to enable.toString()),
                    durationMs = System.currentTimeMillis() - startMs
                )
            }
        }
    }

    private fun executeBrightnessSet(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        if (!Settings.System.canWrite(context)) {
            val intent = Intent(Settings.ACTION_MANAGE_WRITE_SETTINGS, Uri.parse("package:${context.packageName}")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (intent.resolveActivity(context.packageManager) != null) {
                context.startActivity(intent)
            }
            return DeviceExecutionResult(
                executionId, capId, "denied", false, "write_settings_permission_check",
                "Modify System Settings permission not granted. Opened settings — allow Victor and try again.",
                error = "MISSING_WRITE_SETTINGS",
                durationMs = System.currentTimeMillis() - startMs
            )
        }

        val pct = (action.params["percent"]?.toIntOrNull() ?: action.params["level"]?.toIntOrNull() ?: action.target?.toIntOrNull())
            ?: return DeviceExecutionResult(
                executionId, capId, "failed", false, "brightness_param_validation",
                "Specify brightness percent (0-100).",
                error = "INVALID_BRIGHTNESS_LEVEL",
                durationMs = System.currentTimeMillis() - startMs
            )
        val clamped = pct.coerceIn(0, 100)
        val value = ((clamped / 100.0) * 255.0).toInt().coerceIn(0, 255)
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL)
        Settings.System.putInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, value)
        val readBack = Settings.System.getInt(context.contentResolver, Settings.System.SCREEN_BRIGHTNESS, -1)
        val ok = readBack == value
        return DeviceExecutionResult(
            executionId, capId, if (ok) "succeeded" else "failed", ok, "settings_system_readback",
            if (ok) "Screen brightness set to $clamped%." else "Failed to verify brightness update.",
            mapOf("percent" to clamped.toString(), "rawValue" to readBack.toString()),
            error = if (ok) null else "BRIGHTNESS_READBACK_MISMATCH",
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeAlarmManage(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val op = (action.params["operation"] ?: action.params["action"] ?: action.target ?: "show").lowercase().trim()
        val intent = when (op) {
            "timers", "show_timers" -> Intent(AlarmClock.ACTION_SHOW_TIMERS)
            "dismiss" -> Intent(AlarmClock.ACTION_DISMISS_ALARM)
            else -> Intent(AlarmClock.ACTION_SHOW_ALARMS)
        }.apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }

        if (intent.resolveActivity(context.packageManager) == null) {
            return DeviceExecutionResult(
                executionId, capId, "failed", false, "alarm_clock_intent_resolve",
                "No Clock app available to manage alarms.",
                error = "NO_CLOCK_APP",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        context.startActivity(intent)
        return DeviceExecutionResult(
            executionId, capId, "succeeded", true, "alarm_clock_manage_intent",
            "Opened Clock app ($op).",
            mapOf("operation" to op),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeMediaPlaySearch(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val query = (action.params["query"] ?: action.target ?: "").trim()
        if (query.isBlank()) {
            return DeviceExecutionResult(
                executionId, capId, "failed", false, "media_search_validation",
                "Specify a song, artist, or video name to play.",
                error = "MISSING_MEDIA_QUERY",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        val provider = (action.params["provider"] ?: "").lowercase()
        val intent = if (provider.contains("youtube")) {
            Intent(Intent.ACTION_SEARCH).apply {
                setPackage("com.google.android.youtube")
                putExtra("query", query)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        } else {
            Intent(MediaStore.INTENT_ACTION_MEDIA_PLAY_FROM_SEARCH).apply {
                putExtra(android.app.SearchManager.QUERY, query)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
        if (intent.resolveActivity(context.packageManager) == null) {
            val webFallback = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/results?search_query=${Uri.encode(query)}")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(webFallback)
            return DeviceExecutionResult(
                executionId, capId, "succeeded", true, "youtube_web_search_fallback",
                "Opened YouTube search for '$query'.",
                mapOf("query" to query),
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        context.startActivity(intent)
        return DeviceExecutionResult(
            executionId, capId, "succeeded", true, "media_play_from_search_intent",
            "Searching and playing '$query'.",
            mapOf("query" to query, "provider" to provider.ifBlank { "default" }),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeWhatsAppSend(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val rawRecipient = action.params["recipient"] ?: action.target ?: ""
        val message = action.params["message"] ?: action.params["text"] ?: ""
        val digits = DeviceExecutionPolicy.normalizePhoneNumber(rawRecipient)
            ?: resolveContactPhone(rawRecipient)

        val encodedMsg = Uri.encode(message)
        val app = (action.params["app"] ?: "whatsapp").lowercase()
        val intent = if (app.contains("telegram")) {
            Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                setPackage("org.telegram.messenger")
                putExtra(Intent.EXTRA_TEXT, message)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        } else if (digits != null) {
            val waDigits = digits.filter { it.isDigit() }
            Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=$waDigits&text=$encodedMsg")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        } else {
            Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                setPackage("com.whatsapp")
                putExtra(Intent.EXTRA_TEXT, message)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }

        if (intent.resolveActivity(context.packageManager) == null) {
            return DeviceExecutionResult(
                executionId, capId, "failed", false, "messaging_app_resolve",
                "Messaging app ($app) is not installed on this device.",
                error = "APP_NOT_FOUND",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        context.startActivity(intent)
        return DeviceExecutionResult(
            executionId, capId, "succeeded", true, "messaging_deeplink_launch",
            "Opened $app with message ready for '$rawRecipient'. Tap Send to confirm.",
            mapOf("app" to app, "recipient" to rawRecipient),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeReadNotifications(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        if (!VictorNotificationListenerService.isConnected) {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (intent.resolveActivity(context.packageManager) != null) {
                context.startActivity(intent)
            }
            return DeviceExecutionResult(
                executionId, capId, "denied", false, "notification_listener_check",
                "Notification Access is not enabled. Opened settings — enable Victor Notification Listener and try again.",
                error = "NOTIFICATION_LISTENER_DISABLED",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        val limit = action.params["limit"]?.toIntOrNull() ?: 5
        val items = VictorNotificationListenerService.getRecentNotifications(limit)
        if (items.isEmpty()) {
            return DeviceExecutionResult(
                executionId, capId, "succeeded", true, "notification_listener_buffer",
                "No recent notifications captured.",
                mapOf("count" to "0"),
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        val summary = items.joinToString("\n") { n -> "• ${n.appLabel} — ${n.title}: ${n.text}" }
        return DeviceExecutionResult(
            executionId, capId, "succeeded", true, "notification_listener_buffer",
            "Recent notifications:\n$summary",
            mapOf("count" to items.size.toString()),
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeReplyNotification(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        if (!VictorNotificationListenerService.isConnected) {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (intent.resolveActivity(context.packageManager) != null) {
                context.startActivity(intent)
            }
            return DeviceExecutionResult(
                executionId, capId, "denied", false, "notification_listener_check",
                "Notification Access is not enabled. Opened settings — enable Victor Notification Listener and try again.",
                error = "NOTIFICATION_LISTENER_DISABLED",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        val query = action.params["query"] ?: action.params["recipient"] ?: action.target ?: ""
        val message = action.params["message"] ?: action.params["text"] ?: ""
        if (message.isBlank()) {
            return DeviceExecutionResult(
                executionId, capId, "failed", false, "notification_reply_validation",
                "Reply message text is empty.",
                error = "EMPTY_REPLY_MESSAGE",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        val sent = VictorNotificationListenerService.replyToLatest(context, query, message)
        return DeviceExecutionResult(
            executionId, capId, if (sent) "succeeded" else "failed", sent, "notification_remote_input_reply",
            if (sent) "Reply sent to notification matching '${query.ifBlank { "latest" }}'."
            else "No replyable notification found matching '${query.ifBlank { "latest" }}'.",
            mapOf("query" to query, "sent" to sent.toString()),
            error = if (sent) null else "NO_REPLYABLE_NOTIFICATION",
            durationMs = System.currentTimeMillis() - startMs
        )
    }

    private fun executeReadSms(
        executionId: String,
        capId: String,
        action: ActionPayload,
        startMs: Long
    ): DeviceExecutionResult {
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
            return DeviceExecutionResult(
                executionId, capId, "denied", false, "read_sms_permission_check",
                "READ_SMS permission is not granted.",
                error = "MISSING_READ_SMS",
                durationMs = System.currentTimeMillis() - startMs
            )
        }
        val limit = (action.params["limit"]?.toIntOrNull() ?: 5).coerceIn(1, 15)
        val messages = mutableListOf<String>()
        context.contentResolver.query(
            Uri.parse("content://sms/inbox"),
            arrayOf("address", "body", "date"),
            null,
            null,
            "date DESC"
        )?.use { cursor ->
            var count = 0
            while (cursor.moveToNext() && count < limit) {
                val from = cursor.getString(0) ?: "Unknown"
                val body = (cursor.getString(1) ?: "").take(120)
                messages.add("• $from: $body")
                count++
            }
        }
        val summary = if (messages.isEmpty()) "Inbox is empty." else "Recent SMS:\n" + messages.joinToString("\n")
        return DeviceExecutionResult(
            executionId, capId, "succeeded", true, "sms_inbox_query",
            summary,
            mapOf("count" to messages.size.toString()),
            durationMs = System.currentTimeMillis() - startMs
        )
    }
}
