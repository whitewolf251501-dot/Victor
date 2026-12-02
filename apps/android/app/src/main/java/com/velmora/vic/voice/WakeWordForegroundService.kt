package com.velmora.vic.voice

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.velmora.vic.MainActivity
import com.velmora.vic.R
import com.velmora.vic.assistant.AssistantInvocationRouter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Android 14 compliant foregroundServiceType="microphone" service for optional
 * offline "Hey Victor" wake-word detection.
 * Shows an explicit ongoing privacy indicator notification with Pause/Stop controls.
 */
class WakeWordForegroundService : Service() {

    private lateinit var wakeWordEngine: WakeWordEngine
    private val serviceScope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val mainHandler = Handler(Looper.getMainLooper())
    private var isUserPaused = false
    private var batterySaverPauseOnScreenOff = true

    private val screenReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (!batterySaverPauseOnScreenOff || isUserPaused) return
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> wakeWordEngine.pause()
                Intent.ACTION_SCREEN_ON -> wakeWordEngine.resume()
            }
        }
    }

    companion object {
        private const val CHANNEL_ID = "victor_wake_word_channel"
        private const val NOTIFICATION_ID = 202612

        const val ACTION_START = "com.velmora.vic.voice.START_WAKE_WORD"
        const val ACTION_STOP = "com.velmora.vic.voice.STOP_WAKE_WORD"
        const val ACTION_PAUSE = "com.velmora.vic.voice.PAUSE_WAKE_WORD"
        const val ACTION_RESUME = "com.velmora.vic.voice.RESUME_WAKE_WORD"

        @Volatile
        var isRunning: Boolean = false
            private set

        fun startSafely(context: Context): Boolean {
            if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                return false
            }
            if (!WakeWordModelManager.isModelInstalled(context)) {
                return false
            }
            val intent = Intent(context, WakeWordForegroundService::class.java).apply {
                action = ACTION_START
            }
            return try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    context.startForegroundService(intent)
                } else {
                    context.startService(intent)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        fun stop(context: Context) {
            val intent = Intent(context, WakeWordForegroundService::class.java).apply {
                action = ACTION_STOP
            }
            try {
                context.startService(intent)
            } catch (_: Exception) {}
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        wakeWordEngine = WakeWordEngine(this)
        createNotificationChannel()

        VoiceSessionCoordinator.onPauseWakeWordRequested = {
            wakeWordEngine.pause()
        }
        VoiceSessionCoordinator.onResumeWakeWordRequested = {
            if (!isUserPaused) {
                mainHandler.postDelayed({ wakeWordEngine.resume() }, 500)
            }
        }

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(screenReceiver, filter)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                wakeWordEngine.stop()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_PAUSE -> {
                isUserPaused = true
                wakeWordEngine.pause()
                updateNotification()
                return START_STICKY
            }
            ACTION_RESUME -> {
                isUserPaused = false
                wakeWordEngine.resume()
                updateNotification()
                return START_STICKY
            }
        }

        val hasMic = ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        if (!hasMic || !WakeWordModelManager.isModelInstalled(this)) {
            stopSelf()
            return START_NOT_STICKY
        }

        startForeground(NOTIFICATION_ID, createNotification())

        serviceScope.launch {
            val settings = WakeWordConfig.get(this@WakeWordForegroundService)
            batterySaverPauseOnScreenOff = settings.batterySaverPauseOnScreenOff
            if (!settings.enabled) {
                stopSelf()
                return@launch
            }

            wakeWordEngine.start(settings) {
                mainHandler.post {
                    AssistantInvocationRouter.invokeAssistant(
                        context = applicationContext,
                        assistQuery = null,
                        assistPackage = null,
                        fromKeyguard = false
                    )
                }
            }
        }

        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Victor Wake Word (Microphone)",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Privacy indicator for optional offline 'Hey Victor' detection"
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    private fun createNotification(): Notification {
        val openAppPending = PendingIntent.getActivity(
            this,
            30,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val pauseOrResumeIntent = Intent(this, WakeWordForegroundService::class.java).apply {
            action = if (isUserPaused) ACTION_RESUME else ACTION_PAUSE
        }
        val pausePending = PendingIntent.getService(
            this,
            31,
            pauseOrResumeIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopPending = PendingIntent.getService(
            this,
            32,
            Intent(this, WakeWordForegroundService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val text = if (isUserPaused) {
            "Wake word paused (microphone idle)"
        } else {
            "Listening offline for \"Hey Victor\""
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Victor Mic Wake Word")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_wolf_logo)
            .setContentIntent(openAppPending)
            .addAction(
                R.drawable.ic_wolf_logo,
                if (isUserPaused) "Resume" else "Pause",
                pausePending
            )
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPending)
            .setOngoing(true)
            .build()
    }

    private fun updateNotification() {
        getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, createNotification())
    }

    override fun onDestroy() {
        isRunning = false
        VoiceSessionCoordinator.onPauseWakeWordRequested = null
        VoiceSessionCoordinator.onResumeWakeWordRequested = null
        mainHandler.removeCallbacksAndMessages(null)
        try {
            unregisterReceiver(screenReceiver)
        } catch (_: Exception) {}
        wakeWordEngine.stop()
        serviceScope.cancel()
        super.onDestroy()
    }
}
