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
    }
}
