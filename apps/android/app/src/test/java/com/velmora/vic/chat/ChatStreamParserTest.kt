package com.velmora.vic.chat

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ChatStreamParserTest {

    @Test
    fun parsesIncrementalChunkFramesCorrectly() {
        val frame = SseStreamParser.parseLine("""data: {"chunk":"Standing "}""")
        assertNotNull(frame)
        assertEquals("Standing ", frame?.chunk)
        assertEquals(false, frame?.done)
    }

    @Test
    fun parsesFinalDoneFrameWithConversationAndMessageIds() {
        val frame = SseStreamParser.parseLine(
            """data: {"done":true,"response":"Standing by.","conversationId":"conv-42","messageId":"msg-9"}"""
        )
        assertNotNull(frame)
        assertTrue(frame?.done == true)
        assertEquals("conv-42", frame?.conversationId)
        assertEquals("msg-9", frame?.messageId)
        assertEquals("Standing by.", frame?.response)
    }

    @Test
    fun parsesErrorFramesAndSkipsSentinelLines() {
        assertNull(SseStreamParser.parseLine(""))
        assertNull(SseStreamParser.parseLine(": keepalive"))
        assertNull(SseStreamParser.parseLine("data: [DONE]"))

        val errFrame = SseStreamParser.parseLine("""data: {"error":"Provider unavailable","requiresSetup":true}""")
        assertNotNull(errFrame)
        assertEquals("Provider unavailable", errFrame?.error)
        assertEquals(true, errFrame?.requiresSetup)
    }
}
