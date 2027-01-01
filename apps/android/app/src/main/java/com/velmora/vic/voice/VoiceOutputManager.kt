package com.velmora.vic.voice

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.floatPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import com.velmora.vic.core.dataStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import java.util.Locale

object VoiceOutputManager : TextToSpeech.OnInitListener {
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var pendingUtterance: String? = null
    private var tts: TextToSpeech? = null
    private var appContext: Context? = null
    private var audioManager: AudioManager? = null
    private var focusRequest: AudioFocusRequest? = null
    private var isInitialized = false
    private var initError: String? = null
    private var speakRequestedAtMs: Long = 0L

    private val focusChangeListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            stop()
        }
    }

    private val TTS_ENABLED_KEY = booleanPreferencesKey("tts_enabled")
    private val TTS_RATE_KEY = floatPreferencesKey("tts_rate")
    private val TTS_PITCH_KEY = floatPreferencesKey("tts_pitch")
    private val TTS_LANG_KEY = stringPreferencesKey("tts_language")

    private val _isSpeaking = MutableStateFlow(false)
    val isSpeaking: StateFlow<Boolean> = _isSpeaking.asStateFlow()

    private var currentRate = 1.02f
    private var currentPitch = 0.95f
    private var currentLangTag = "en-IN"

    fun getCurrentLanguageTag(): String = currentLangTag

    fun initialize(context: Context) {
        appContext = context.applicationContext
        audioManager = appContext?.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        appContext?.let { ctx ->
            ioScope.launch {
                val prefs = ctx.dataStore.data.firstOrNull()
                val savedRate = prefs?.get(TTS_RATE_KEY)
                val savedPitch = prefs?.get(TTS_PITCH_KEY)
                val savedLang = prefs?.get(TTS_LANG_KEY)
                updateVoiceParams(rate = savedRate, pitch = savedPitch, langTag = savedLang)
            }
        }
        if (tts == null) {
            tts = TextToSpeech(appContext, this)
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            tts?.let { engine ->
                applyLanguage(engine, currentLangTag)
                engine.setPitch(currentPitch)
                engine.setSpeechRate(currentRate)

                engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        _isSpeaking.value = true
                        val ttsLatency = if (speakRequestedAtMs > 0L) System.currentTimeMillis() - speakRequestedAtMs else null
                        if (ttsLatency != null) {
                            VoiceSessionCoordinator.recordLatency(ttsStartMs = ttsLatency)
                        }
                        VoiceSessionCoordinator.onSpeakingStarted()
                    }

                    override fun onDone(utteranceId: String?) {
                        _isSpeaking.value = false
                        abandonAudioFocus()
                        VoiceSessionCoordinator.onSpeakingFinished()
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        _isSpeaking.value = false
                        abandonAudioFocus()
                        VoiceSessionCoordinator.onError("Text-to-Speech playback failed.")
                    }

                    override fun onError(utteranceId: String?, errorCode: Int) {
                        _isSpeaking.value = false
                        abandonAudioFocus()
                        VoiceSessionCoordinator.onError("Text-to-Speech playback error ($errorCode).")
                    }
                })

                isInitialized = true
                initError = null
                pendingUtterance?.let { queued ->
                    pendingUtterance = null
                    speak(queued)
                }
            }
        } else {
            isInitialized = false
            initError = "Text-to-Speech initialization failed (status $status)."
        }
    }

    private fun applyLanguage(engine: TextToSpeech, langTag: String) {
        val locale = Locale.forLanguageTag(langTag)
        val res = engine.setLanguage(locale)
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
            val fallback = engine.setLanguage(Locale("en", "IN"))
            if (fallback == TextToSpeech.LANG_MISSING_DATA || fallback == TextToSpeech.LANG_NOT_SUPPORTED) {
                engine.setLanguage(Locale.US)
            }
        }
    }

    fun isHeadsetOrBluetoothConnected(): Boolean {
        val am = audioManager ?: return false
        val outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        return outputs.any { dev ->
            dev.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                dev.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                dev.type == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
                dev.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && dev.type == AudioDeviceInfo.TYPE_BLE_HEADSET)
        }
    }

    fun speak(text: String) {
        if (!isInitialized || tts == null) {
            val cleaned = cleanTextForSpeech(text)
            if (cleaned.isNotBlank() && initError == null) {
                pendingUtterance = cleaned
                return
            }
            VoiceSessionCoordinator.onError(initError ?: "Text-to-Speech engine is not ready on this device.")
            return
        }
        val cleaned = cleanTextForSpeech(text)
        if (cleaned.isBlank()) return

        speakRequestedAtMs = System.currentTimeMillis()
        requestAudioFocus()
        tts?.setPitch(currentPitch)
        tts?.setSpeechRate(currentRate)
        val res = tts?.speak(cleaned, TextToSpeech.QUEUE_FLUSH, null, "vic_tts_output_${System.currentTimeMillis()}")
        if (res == TextToSpeech.ERROR) {
            _isSpeaking.value = false
            abandonAudioFocus()
            VoiceSessionCoordinator.onError("Failed to queue Text-to-Speech playback.")
        }
    }

    fun stop() {
        if (isInitialized) {
            tts?.stop()
        }
        _isSpeaking.value = false
        abandonAudioFocus()
    }

    fun updateVoiceParams(rate: Float? = null, pitch: Float? = null, langTag: String? = null) {
        if (rate != null) currentRate = rate.coerceIn(0.5f, 1.6f)
        if (pitch != null) currentPitch = pitch.coerceIn(0.5f, 1.5f)
        if (!langTag.isNullOrBlank()) {
            currentLangTag = langTag
            tts?.let { if (isInitialized) applyLanguage(it, langTag) }
        }
    }

    private fun requestAudioFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val req = focusRequest ?: AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ASSISTANT)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                        .build()
                )
                .setOnAudioFocusChangeListener(focusChangeListener)
                .build()
                .also { focusRequest = it }
            am.requestAudioFocus(req)
        }
    }

    private fun abandonAudioFocus() {
        val am = audioManager ?: return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest?.let { am.abandonAudioFocusRequest(it) }
        }
    }

    suspend fun isTtsEnabled(context: Context): Boolean {
        return context.dataStore.data.map { it[TTS_ENABLED_KEY] }.firstOrNull() ?: true
    }

    suspend fun setTtsEnabled(context: Context, enabled: Boolean) {
        context.dataStore.edit { prefs -> prefs[TTS_ENABLED_KEY] = enabled }
    }

    suspend fun saveVoiceParams(context: Context, rate: Float, pitch: Float, langTag: String) {
        updateVoiceParams(rate, pitch, langTag)
        context.dataStore.edit { prefs ->
            prefs[TTS_RATE_KEY] = currentRate
            prefs[TTS_PITCH_KEY] = currentPitch
            prefs[TTS_LANG_KEY] = currentLangTag
        }
    }

    fun cleanTextForSpeech(raw: String): String {
        return raw
            .replace(Regex("\\[([^\\]]+)\\]\\([^)]+\\)"), "$1")
            .replace(Regex("[*_#`~>]"), "")
            .replace("•", ", ")
            .replace(Regex("\\n+"), ". ")
            .replace(Regex("\\s{2,}"), " ")
            .trim()
    }

    fun shutdown() {
        stop()
        tts?.shutdown()
        tts = null
        isInitialized = false
    }
}
