package com.velmora.vic.security

import com.velmora.vic.reliability.OfflineDirectiveFallback
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import javax.crypto.KeyGenerator

class SecurityMission7Test {

    private fun generateTestAes256Key() = KeyGenerator.getInstance("AES").apply {
        init(256)
    }.generateKey()

    @Test
    fun `aes256 gcm encrypts with random iv and decrypts cleanly`() {
        val key = generateTestAes256Key()
        val secret = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test-jwt-token"

        val c1 = AesGcmCrypto.encrypt(secret, key)
        val c2 = AesGcmCrypto.encrypt(secret, key)

        assertNotEquals(secret, c1)
        assertNotEquals("Each encryption must use a fresh random GCM IV", c1, c2)
        assertEquals(secret, AesGcmCrypto.decrypt(c1, key))
        assertEquals(secret, AesGcmCrypto.decrypt(c2, key))
    }

    @Test
    fun `aes256 gcm rejects tampered ciphertext and wrong key`() {
        val key1 = generateTestAes256Key()
        val key2 = generateTestAes256Key()
        val encrypted = AesGcmCrypto.encrypt("gsk_live_secret_key", key1)

        // Wrong key must fail GCM tag verification
        assertNull(AesGcmCrypto.decrypt(encrypted, key2))

        // Corrupted/tampered payload must fail GCM tag verification
        val tampered = encrypted.dropLast(4) + "AAAA"
        assertNull(AesGcmCrypto.decrypt(tampered, key1))
        assertNull(AesGcmCrypto.decrypt("malformed_no_colon", key1))
    }

    @Test
    fun `offline directive fallback permits only safe L0-L2 local intents and blocks L3`() {
        val appIntent = OfflineDirectiveFallback.parseSafeLocalAction("open WhatsApp")
        assertNotNull(appIntent)
        assertEquals("vic.app.launch", appIntent?.capabilityId)
        assertEquals("WhatsApp", appIntent?.target)

        val batteryIntent = OfflineDirectiveFallback.parseSafeLocalAction("check battery level")
        assertNotNull(batteryIntent)
        assertEquals("vic.device.info", batteryIntent?.capabilityId)

        val reminderIntent = OfflineDirectiveFallback.parseSafeLocalAction("remind me to buy milk at 7:30 pm")
        assertNotNull(reminderIntent)
        assertEquals("vic.reminder.set", reminderIntent?.capabilityId)
        assertEquals("7:30 pm", reminderIntent?.params?.get("time"))

        // Consequential L3 operations must NEVER bypass approval via offline fallback
        assertNull(OfflineDirectiveFallback.parseSafeLocalAction("call +919876543210"))
        assertNull(OfflineDirectiveFallback.parseSafeLocalAction("send message to Mom saying hi"))
        assertNull(OfflineDirectiveFallback.parseSafeLocalAction("write to secret.txt"))
        assertNull(OfflineDirectiveFallback.parseSafeLocalAction("bypass authentication"))
    }
}
