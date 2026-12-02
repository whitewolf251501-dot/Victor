package com.velmora.vic.voice

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlin.math.sqrt

/**
 * Pure Kotlin parser & VAD energy gate for Vosk offline wake-word decoding.
 * Designed to avoid false positives and duplicate triggers.
 */
object WakeWordDetectorParser {

    val WAKE_GRAMMAR_JSON: String = """["hey victor", "victor", "[unk]"]"""
    private val jsonParser = Json { ignoreUnknownKeys = true }

    fun computePcmRms(samples: ShortArray, length: Int): Double {
        if (length <= 0 || samples.isEmpty()) return 0.0
        val count = minOf(length, samples.size)
        var sumSq = 0.0
        for (i in 0 until count) {
            val v = samples[i].toDouble()
            sumSq += v * v
        }
        return sqrt(sumSq / count)
    }

    /**
     * Higher sensitivity lowers the minimum RMS energy threshold required to feed audio to Vosk.
     */
    fun rmsThresholdForSensitivity(sensitivity: Float): Double {
        val clamped = sensitivity.coerceIn(0.2f, 0.95f)
        // Maps 0.2 -> 650 RMS, 0.65 -> 312 RMS, 0.95 -> 88 RMS
        return 800.0 - (clamped * 750.0)
    }

    fun extractTranscript(voskJson: String?, isFinal: Boolean): String {
        if (voskJson.isNullOrBlank()) return ""
        return try {
            val obj = jsonParser.parseToJsonElement(voskJson).jsonObject
            val key = if (isFinal) "text" else "partial"
            obj[key]?.jsonPrimitive?.content?.trim()?.lowercase() ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    fun isWakePhraseMatch(transcript: String, isFinal: Boolean): Boolean {
        val clean = transcript.trim().lowercase()
        if (clean.isEmpty() || clean == "[unk]") return false
        if (clean.contains("hey victor")) return true
        // Require final decode for bare "victor" to minimize false positives on partial speech
        return isFinal && clean == "victor"
    }

    fun canTrigger(nowMs: Long, lastTriggerMs: Long, cooldownMs: Long): Boolean {
        return nowMs - lastTriggerMs >= cooldownMs
    }
}
