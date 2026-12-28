package com.velmora.vic.execution

import com.velmora.vic.chat.ActionPayload
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ExecutionMission5Test {

    @Test
    fun `l3 capabilities require explicit approval token before execution`() {
        assertTrue(DeviceExecutionPolicy.requiresApprovalToken("vic.app.launch", null))
        assertTrue(DeviceExecutionPolicy.requiresApprovalToken("vic.call.make", null))
        assertTrue(DeviceExecutionPolicy.requiresApprovalToken("vic.message.send", "   "))
        assertTrue(DeviceExecutionPolicy.requiresApprovalToken("vic.file.write", ""))
        assertTrue(DeviceExecutionPolicy.requiresApprovalToken("vic.screen.interact", null))
        assertFalse(DeviceExecutionPolicy.requiresApprovalToken("vic.app.launch", "tok-123"))
        assertFalse(DeviceExecutionPolicy.requiresApprovalToken("vic.call.make", "tok-123"))
        assertFalse(DeviceExecutionPolicy.requiresApprovalToken("vic.reminder.set", null))
        assertFalse(DeviceExecutionPolicy.requiresApprovalToken("vic.device.info", null))
    }

    @Test
    fun `l4 capabilities are strictly classified as restricted`() {
        assertTrue(DeviceExecutionPolicy.isL4("vic.auth.bypass"))
        assertTrue(DeviceExecutionPolicy.isL4("vic.system.admin"))
        assertTrue(DeviceExecutionPolicy.isL4("vic.data.export.all"))
        assertTrue(DeviceExecutionPolicy.isL4("vic.system.wipe_audit_log"))
        assertFalse(DeviceExecutionPolicy.isL4("vic.app.launch"))
    }

    @Test
    fun `path sanitizer blocks directory traversal and dangerous names`() {
        assertEquals("secret.txt", DeviceExecutionPolicy.sanitizeRelativeFileName("../../etc/secret.txt"))
        assertEquals("passwd", DeviceExecutionPolicy.sanitizeRelativeFileName("..\\..\\passwd"))
        assertEquals("victor_note.txt", DeviceExecutionPolicy.sanitizeRelativeFileName("   "))
        assertEquals("daily_briefing.md", DeviceExecutionPolicy.sanitizeRelativeFileName("daily_briefing.md"))
    }

    @Test
    fun `phone normalizer and reminder time parser handle real inputs`() {
        assertEquals("+919876543210", DeviceExecutionPolicy.normalizePhoneNumber("+91 98765-43210"))
        assertNull(DeviceExecutionPolicy.normalizePhoneNumber("mom"))
        assertEquals(Pair(19, 30), DeviceExecutionPolicy.parseHourMinute("7:30 pm"))
        assertEquals(Pair(8, 0), DeviceExecutionPolicy.parseHourMinute("8 am"))
        assertEquals(Pair(0, 15), DeviceExecutionPolicy.parseHourMinute("12:15 am"))
        assertNull(DeviceExecutionPolicy.parseHourMinute("tomorrow morning"))
    }

    @Test
    fun `action capability resolver maps legacy and typed payloads accurately`() {
        assertEquals("vic.app.launch", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "app_launch", target = "youtube")))
        assertEquals("vic.call.make", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "phone_call")))
        assertEquals("vic.reminder.set", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(capabilityId = "vic.reminder.set", type = "set_reminder")))
        assertEquals("vic.alarm.set", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "set_alarm")))
        assertEquals("vic.timer.set", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "set_timer")))
        assertEquals("vic.flashlight.toggle", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "toggle_flashlight")))
        assertEquals("vic.volume.set", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "set_volume")))
        assertEquals("vic.media.control", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "media_control")))
        assertEquals("vic.maps.navigate", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "maps_navigate")))
        assertEquals("vic.settings.open", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "open_settings")))
        assertEquals("vic.dnd.set", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "set_dnd")))
        assertEquals("vic.brightness.set", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "set_brightness")))
        assertEquals("vic.alarm.manage", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "alarm_manage")))
        assertEquals("vic.media.play_search", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "media_play_search")))
        assertEquals("vic.whatsapp.send", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "whatsapp_send")))
        assertEquals("vic.notifications.read", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "notifications_read")))
        assertEquals("vic.sms.read", DeviceExecutionPolicy.resolveCapabilityId(ActionPayload(type = "sms_read")))
        assertTrue(DeviceExecutionPolicy.requiresApprovalToken("vic.whatsapp.send", null))
        assertFalse(DeviceExecutionPolicy.requiresApprovalToken("vic.whatsapp.send", "tok-wa-1"))
    }

    @Test
    fun `app launch target resolver accepts backend appName parameter`() {
        assertEquals("Instagram", DeviceExecutionPolicy.resolveAppLaunchTarget(ActionPayload(params = mapOf("appName" to "Instagram"))))
        assertEquals("YouTube", DeviceExecutionPolicy.resolveAppLaunchTarget(ActionPayload(params = mapOf("app" to "YouTube"))))
        assertEquals("Spotify", DeviceExecutionPolicy.resolveAppLaunchTarget(ActionPayload(target = "Spotify")))
        assertEquals("com.whatsapp", DeviceExecutionPolicy.resolveAppLaunchTarget(ActionPayload(params = mapOf("package" to "com.whatsapp"))))
        assertEquals("", DeviceExecutionPolicy.resolveAppLaunchTarget(ActionPayload()))
    }

    @Test
    fun `alarm resolver handles minutesFromNow, explicit hour-minute, and time strings`() {
        val baseCal = java.util.Calendar.getInstance().apply {
            set(2026, java.util.Calendar.DECEMBER, 28, 0, 50, 0)
            set(java.util.Calendar.MILLISECOND, 0)
        }
        assertEquals(
            Pair(1, 0),
            DeviceExecutionPolicy.resolveAlarmHourMinute(ActionPayload(params = mapOf("minutesFromNow" to "10")), baseCal.timeInMillis)
        )
        assertEquals(
            Pair(7, 30),
            DeviceExecutionPolicy.resolveAlarmHourMinute(ActionPayload(params = mapOf("hour" to "7", "minute" to "30")))
        )
        assertEquals(
            Pair(21, 15),
            DeviceExecutionPolicy.resolveAlarmHourMinute(ActionPayload(params = mapOf("time" to "9:15 pm")))
        )
    }

    @Test
    fun `timer duration and toggle state parsers handle natural inputs`() {
        assertEquals(300, DeviceExecutionPolicy.parseTimerSeconds(ActionPayload(params = mapOf("minutes" to "5"))))
        assertEquals(45, DeviceExecutionPolicy.parseTimerSeconds(ActionPayload(params = mapOf("seconds" to "45"))))
        assertEquals(5400, DeviceExecutionPolicy.parseTimerSeconds(ActionPayload(params = mapOf("duration" to "1h 30m"))))
        assertEquals(120, DeviceExecutionPolicy.parseTimerSeconds(ActionPayload(params = mapOf("duration" to "2 minutes"))))
        assertNull(DeviceExecutionPolicy.parseTimerSeconds(ActionPayload(params = mapOf("duration" to "soon"))))

        assertEquals(true, DeviceExecutionPolicy.parseToggleState("on"))
        assertEquals(false, DeviceExecutionPolicy.parseToggleState("off"))
        assertEquals(true, DeviceExecutionPolicy.parseToggleState("enable"))
        assertEquals(false, DeviceExecutionPolicy.parseToggleState("disable"))
        assertNull(DeviceExecutionPolicy.parseToggleState("toggle"))
    }
}
