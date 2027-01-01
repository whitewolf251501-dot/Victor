package com.velmora.vic.voice

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class VoiceInputState {
    IDLE,
    LISTENING,
    PROCESSING,
    ERROR
}

class VoiceInputManager(private val context: Context) {
    private var speechRecognizer: SpeechRecognizer? = null
    private val handler = Handler(Looper.getMainLooper())
    private var silenceRunnable: Runnable? = null
    private var currentTranscript: String = ""
    private var hasSubmittedCurrentSession = false
    private var listenStartedAtMs: Long = 0L

    private val _state = MutableStateFlow(VoiceInputState.IDLE)
    val state: StateFlow<VoiceInputState> = _state.asStateFlow()

    private val _transcript = MutableStateFlow("")
    val transcript: StateFlow<String> = _transcript.asStateFlow()

    private val _rmsDb = MutableStateFlow(0f)
    val rmsDb: StateFlow<Float> = _rmsDb.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    fun isPermissionGranted(): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun startListening(
        source: String = "voice_input",
        allowSingleRetry: Boolean = true,
        onPermissionNeeded: () -> Unit,
        onError: ((String) -> Unit)? = null,
        onAutoSubmit: (String) -> Unit
    ) {
        if (!isPermissionGranted()) {
            onPermissionNeeded()
            return
        }

        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            val msg = "Speech recognition service is not available on this device."
            _error.value = msg
            _state.value = VoiceInputState.ERROR
            VoiceSessionCoordinator.onError(msg)
            onError?.invoke(msg)
            return
        }

        if (!VoiceSessionCoordinator.tryBeginVoiceSession(source)) {
            return
        }

        startInternal(allowSingleRetry, onError, onAutoSubmit)
    }

    private fun startInternal(
        allowSingleRetry: Boolean,
        onError: ((String) -> Unit)?,
        onAutoSubmit: (String) -> Unit
    ) {
        cleanupRecognizer()
        _error.value = null
        _transcript.value = ""
        _rmsDb.value = 0f
        currentTranscript = ""
        hasSubmittedCurrentSession = false
        listenStartedAtMs = System.currentTimeMillis()

        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    _state.value = VoiceInputState.LISTENING
                }

                override fun onBeginningOfSpeech() {
                    cancelSilenceTimer()
                }

                override fun onRmsChanged(rmsdB: Float) {
                    _rmsDb.value = rmsdB
                }

                override fun onBufferReceived(buffer: ByteArray?) {}

                override fun onEndOfSpeech() {
                    scheduleSilenceSubmit(onAutoSubmit)
                }

                override fun onError(errorCode: Int) {
                    cancelSilenceTimer()
                    // Recover gracefully if Google Speech Services returned ERROR_NO_MATCH after capturing partial speech
                    if (errorCode == SpeechRecognizer.ERROR_NO_MATCH && !hasSubmittedCurrentSession && currentTranscript.isNotBlank()) {
                        val recovered = currentTranscript.trim()
                        hasSubmittedCurrentSession = true
                        _transcript.value = recovered
                        _state.value = VoiceInputState.PROCESSING
                        val sttMs = if (listenStartedAtMs > 0L) System.currentTimeMillis() - listenStartedAtMs else null
                        if (sttMs != null) VoiceSessionCoordinator.recordLatency(sttMs = sttMs)
                        VoiceSessionCoordinator.onThinking(recovered)
                        cleanupRecognizer()
                        onAutoSubmit(recovered)
                        return
                    }
                    val isTransientBusy = errorCode == SpeechRecognizer.ERROR_RECOGNIZER_BUSY
                    if (isTransientBusy && allowSingleRetry) {
                        handler.postDelayed({
                            startInternal(allowSingleRetry = false, onError = onError, onAutoSubmit = onAutoSubmit)
                        }, 300)
                        return
                    }

                    val msg = mapErrorCode(errorCode)
                    _error.value = msg
                    _state.value = VoiceInputState.ERROR
                    VoiceSessionCoordinator.onError(msg)
                    onError?.invoke(msg)
                    cleanupRecognizer()
                }

                override fun onResults(results: Bundle?) {
                    cancelSilenceTimer()
                    if (hasSubmittedCurrentSession) {
                        cleanupRecognizer()
                        return
                    }
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim() ?: currentTranscript
                    if (text.isNotBlank()) {
                        hasSubmittedCurrentSession = true
                        _transcript.value = text
                        _state.value = VoiceInputState.PROCESSING
                        val sttMs = if (listenStartedAtMs > 0L) System.currentTimeMillis() - listenStartedAtMs else null
                        if (sttMs != null) VoiceSessionCoordinator.recordLatency(sttMs = sttMs)
                        VoiceSessionCoordinator.onThinking(text)
                        onAutoSubmit(text)
                    } else {
                        _state.value = VoiceInputState.IDLE
                        VoiceSessionCoordinator.onSessionCancelledOrIdle()
                    }
                    cleanupRecognizer()
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val partial = matches?.firstOrNull()?.trim() ?: ""
                    if (partial.isNotBlank()) {
                        currentTranscript = partial
                        _transcript.value = partial
                        VoiceSessionCoordinator.onTranscriptPartial(partial)
                        scheduleSilenceSubmit(onAutoSubmit)
                    }
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            val locale = java.util.Locale.getDefault()
            val langTag = when {
                VoiceOutputManager.getCurrentLanguageTag().isNotBlank() -> VoiceOutputManager.getCurrentLanguageTag()
                locale.language == "hi" -> "hi-IN"
                locale.language == "gu" -> "gu-IN"
                locale.country == "IN" -> "en-IN"
                else -> locale.toLanguageTag()
            }
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, langTag)
            putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 3000L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 2200L)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1800L)
        }

        speechRecognizer?.startListening(intent)
    }

    private fun scheduleSilenceSubmit(onAutoSubmit: (String) -> Unit) {
        cancelSilenceTimer()
        silenceRunnable = Runnable {
            val text = currentTranscript.trim()
            if (!hasSubmittedCurrentSession && text.isNotBlank() && _state.value == VoiceInputState.LISTENING) {
                hasSubmittedCurrentSession = true
                _state.value = VoiceInputState.PROCESSING
                val sttMs = if (listenStartedAtMs > 0L) System.currentTimeMillis() - listenStartedAtMs else null
                if (sttMs != null) VoiceSessionCoordinator.recordLatency(sttMs = sttMs)
                VoiceSessionCoordinator.onThinking(text)
                cleanupRecognizer()
                onAutoSubmit(text)
            }
        }
        handler.postDelayed(silenceRunnable!!, 1500L)
    }

    private fun cancelSilenceTimer() {
        silenceRunnable?.let { handler.removeCallbacks(it) }
        silenceRunnable = null
    }

    private fun cleanupRecognizer() {
        cancelSilenceTimer()
        try {
            if (_state.value == VoiceInputState.LISTENING) {
                speechRecognizer?.stopListening()
            }
            speechRecognizer?.destroy()
        } catch (_: Exception) {}
        speechRecognizer = null
    }

    fun stopListening() {
        cleanupRecognizer()
        if (_state.value == VoiceInputState.LISTENING || _state.value == VoiceInputState.ERROR) {
            _state.value = VoiceInputState.IDLE
            VoiceSessionCoordinator.onSessionCancelledOrIdle()
        }
    }

    companion object {
        fun mapErrorCode(errorCode: Int): String {
            return when (errorCode) {
                SpeechRecognizer.ERROR_AUDIO -> "Audio recording error."
                SpeechRecognizer.ERROR_CLIENT -> "Speech client error."
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission required."
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Speech network error."
                SpeechRecognizer.ERROR_NO_MATCH -> "Didn't catch that. Tap mic to retry."
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Speech recognizer busy."
                SpeechRecognizer.ERROR_SERVER -> "Speech server error."
                SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected. Tap mic to retry."
                else -> "Speech recognition error ($errorCode)."
            }
        }
    }
}
