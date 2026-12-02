package com.velmora.vic.voice

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import org.vosk.Model
import org.vosk.Recognizer
import java.util.concurrent.atomic.AtomicBoolean

enum class WakeWordEngineState {
    STOPPED,
    PAUSED,
    LISTENING,
    ERROR
}

/**
 * Genuine offline "Hey Victor" keyword-spotting engine powered by Vosk + AudioRecord.
 * Never simulates wake-word detection via a one-shot SpeechRecognizer loop.
 * Uses an RMS energy pre-gate to conserve battery and avoid unnecessary decoding on silence.
 */
class WakeWordEngine(private val context: Context) {

    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private var captureJob: Job? = null
    private var model: Model? = null
    private var recognizer: Recognizer? = null
    private var audioRecord: AudioRecord? = null

    private val isPaused = AtomicBoolean(false)
    private var lastTriggerMs = 0L

    private val _engineState = MutableStateFlow(WakeWordEngineState.STOPPED)
    val engineState: StateFlow<WakeWordEngineState> = _engineState.asStateFlow()

    private val _lastError = MutableStateFlow<String?>(null)
    val lastError: StateFlow<String?> = _lastError.asStateFlow()

    companion object {
        private const val SAMPLE_RATE = 16000
    }

    fun start(
        settings: WakeWordSettings,
        onWakeWordDetected: (phrase: String) -> Unit
    ): Boolean {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            _lastError.value = "RECORD_AUDIO permission required for wake word."
            _engineState.value = WakeWordEngineState.ERROR
            return false
        }

        if (!WakeWordModelManager.isModelInstalled(context)) {
            _lastError.value = "Offline Vosk model not installed."
            _engineState.value = WakeWordEngineState.ERROR
            return false
        }

        stop()
        isPaused.set(false)
        _lastError.value = null

        captureJob = scope.launch {
            try {
                val modelPath = WakeWordModelManager.getModelDir(context).absolutePath
                val loadedModel = Model(modelPath)
                model = loadedModel

                val rec = Recognizer(loadedModel, SAMPLE_RATE.toFloat(), WakeWordDetectorParser.WAKE_GRAMMAR_JSON)
                recognizer = rec

                val minBuffer = AudioRecord.getMinBufferSize(
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                ).coerceAtLeast(4096)

                val record = AudioRecord(
                    MediaRecorder.AudioSource.VOICE_RECOGNITION,
                    SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    minBuffer * 2
                )

                if (record.state != AudioRecord.STATE_INITIALIZED) {
                    record.release()
                    throw IllegalStateException("AudioRecord failed to initialize at 16kHz")
                }

                audioRecord = record
                record.startRecording()
                _engineState.value = WakeWordEngineState.LISTENING
                VoiceSessionCoordinator.setWakeWordActive(true)

                val buffer = ShortArray(2048)
                val rmsThreshold = WakeWordDetectorParser.rmsThresholdForSensitivity(settings.sensitivity)

                while (isActive) {
                    if (isPaused.get() || VoiceOutputManager.isSpeaking.value) {
                        if (_engineState.value != WakeWordEngineState.PAUSED) {
                            _engineState.value = WakeWordEngineState.PAUSED
                        }
                        delay(120)
                        continue
                    } else if (_engineState.value == WakeWordEngineState.PAUSED) {
                        _engineState.value = WakeWordEngineState.LISTENING
                    }

                    val read = record.read(buffer, 0, buffer.size)
                    if (read <= 0) {
                        delay(20)
                        continue
                    }

                    val rms = WakeWordDetectorParser.computePcmRms(buffer, read)
                    if (rms < rmsThreshold) {
                        continue
                    }

                    val isFinal = rec.acceptWaveForm(buffer, read)
                    val json = if (isFinal) rec.result else rec.partialResult
                    val transcript = WakeWordDetectorParser.extractTranscript(json, isFinal)

                    if (WakeWordDetectorParser.isWakePhraseMatch(transcript, isFinal)) {
                        val now = System.currentTimeMillis()
                        if (WakeWordDetectorParser.canTrigger(now, lastTriggerMs, settings.cooldownMs)) {
                            lastTriggerMs = now
                            rec.reset()
                            pause()
                            onWakeWordDetected(transcript)
                        }
                    }
                }
            } catch (e: Exception) {
                _lastError.value = e.message ?: "Wake-word engine error"
                _engineState.value = WakeWordEngineState.ERROR
            } finally {
                releaseNativeResources()
                VoiceSessionCoordinator.setWakeWordActive(false)
            }
        }

        return true
    }

    fun pause() {
        isPaused.set(true)
        if (_engineState.value == WakeWordEngineState.LISTENING) {
            _engineState.value = WakeWordEngineState.PAUSED
        }
    }

    fun resume() {
        isPaused.set(false)
    }

    fun stop() {
        captureJob?.cancel()
        captureJob = null
        releaseNativeResources()
        _engineState.value = WakeWordEngineState.STOPPED
        VoiceSessionCoordinator.setWakeWordActive(false)
    }

    private fun releaseNativeResources() {
        try {
            audioRecord?.stop()
        } catch (_: Exception) {}
        try {
            audioRecord?.release()
        } catch (_: Exception) {}
        audioRecord = null

        try {
            recognizer?.close()
        } catch (_: Exception) {}
        recognizer = null

        try {
            model?.close()
        } catch (_: Exception) {}
        model = null
    }
}
