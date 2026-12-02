package com.velmora.vic.assistant

import android.Manifest
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionService
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat

/**
 * Delegating RecognitionService so Android systems that route speech queries through
 * Victor's VoiceInteractionService recognitionService metadata receive real recognition callbacks.
 * Strictly excludes Victor's own package to avoid recursive self-binding.
 */
class VictorRecognitionService : RecognitionService() {

    private var activeRecognizer: SpeechRecognizer? = null
    private val mainHandler = Handler(Looper.getMainLooper())

    data class RecognitionServiceCandidate(
        val packageName: String,
        val className: String
    )

    companion object {
        fun selectExternalRecognitionComponent(
            candidates: List<RecognitionServiceCandidate>,
            ownPackageName: String
        ): RecognitionServiceCandidate? {
            val external = candidates.filter { it.packageName != ownPackageName }
            if (external.isEmpty()) return null
            return external.firstOrNull {
                it.packageName.contains("google", ignoreCase = true)
            } ?: external.first()
        }

        fun findExternalRecognitionComponent(context: Context): ComponentName? {
            val pm = context.packageManager
            val services = pm.queryIntentServices(
                Intent(RecognitionService.SERVICE_INTERFACE),
                PackageManager.GET_META_DATA
            )
            val candidates = services.mapNotNull { info ->
                val svc = info.serviceInfo ?: return@mapNotNull null
                RecognitionServiceCandidate(svc.packageName, svc.name)
            }
            val selected = selectExternalRecognitionComponent(candidates, context.packageName)
                ?: return null
            return ComponentName(selected.packageName, selected.className)
        }
    }

    override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
        if (listener == null) return

        val hasAudioPermission = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED

        if (!hasAudioPermission) {
            try {
                listener.error(SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS)
            } catch (_: Exception) {}
            return
        }

        mainHandler.post {
            cleanupRecognizer()

            val externalComponent = findExternalRecognitionComponent(this)
            val recognizer = if (externalComponent != null) {
                SpeechRecognizer.createSpeechRecognizer(this, externalComponent)
            } else if (SpeechRecognizer.isRecognitionAvailable(this)) {
                SpeechRecognizer.createSpeechRecognizer(this)
            } else {
                null
            }

            if (recognizer == null) {
                try {
                    listener.error(SpeechRecognizer.ERROR_CLIENT)
                } catch (_: Exception) {}
                return@post
            }

            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {
                    try { listener.readyForSpeech(params ?: Bundle()) } catch (_: Exception) {}
                }

                override fun onBeginningOfSpeech() {
                    try { listener.beginningOfSpeech() } catch (_: Exception) {}
                }

                override fun onRmsChanged(rmsdB: Float) {
                    try { listener.rmsChanged(rmsdB) } catch (_: Exception) {}
                }

                override fun onBufferReceived(buffer: ByteArray?) {
                    try { listener.bufferReceived(buffer ?: ByteArray(0)) } catch (_: Exception) {}
                }

                override fun onEndOfSpeech() {
                    try { listener.endOfSpeech() } catch (_: Exception) {}
                }

                override fun onError(error: Int) {
                    try { listener.error(error) } catch (_: Exception) {}
                    cleanupRecognizer()
                }

                override fun onResults(results: Bundle?) {
                    try { listener.results(results ?: Bundle()) } catch (_: Exception) {}
                    cleanupRecognizer()
                }

                override fun onPartialResults(partialResults: Bundle?) {
                    try { listener.partialResults(partialResults ?: Bundle()) } catch (_: Exception) {}
                }

                override fun onEvent(eventType: Int, params: Bundle?) {}
            })

            activeRecognizer = recognizer
            val intentToUse = recognizerIntent ?: Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            recognizer.startListening(intentToUse)
        }
    }

    override fun onCancel(listener: Callback?) {
        mainHandler.post {
            try { activeRecognizer?.cancel() } catch (_: Exception) {}
            cleanupRecognizer()
        }
    }

    override fun onStopListening(listener: Callback?) {
        mainHandler.post {
            try { activeRecognizer?.stopListening() } catch (_: Exception) {}
        }
    }

    private fun cleanupRecognizer() {
        try {
            activeRecognizer?.destroy()
        } catch (_: Exception) {}
        activeRecognizer = null
    }

    override fun onDestroy() {
        mainHandler.post { cleanupRecognizer() }
        super.onDestroy()
    }
}
