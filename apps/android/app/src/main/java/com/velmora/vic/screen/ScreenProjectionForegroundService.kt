package com.velmora.vic.screen

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.velmora.vic.R
import com.velmora.vic.core.VictorContextStore

/**
 * Android 14+ compliant Foreground Service holding FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
 * strictly for the duration of a user-initiated single-shot screen capture.
 */
class ScreenProjectionForegroundService : Service() {

    companion object {
        private const val CHANNEL_ID = "victor_screen_capture_channel"
        private const val NOTIFICATION_ID = 2042
        const val EXTRA_RESULT_CODE = "result_code"
        const val EXTRA_RESULT_DATA = "result_data"
        const val ACTION_CAPTURE_COMPLETE = "com.velmora.vic.ACTION_SCREEN_CAPTURED"
        const val EXTRA_CAPTURE_OK = "capture_ok"
        const val EXTRA_CAPTURE_ERROR = "capture_error"

        fun startOneShotCapture(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, ScreenProjectionForegroundService::class.java).apply {
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureNotificationChannel()
        val notification = buildNotification()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        if (resultCode != Activity.RESULT_OK || resultData == null) {
            VictorContextStore.setPendingScreenshot(null)
            sendBroadcast(Intent(ACTION_CAPTURE_COMPLETE).apply {
                setPackage(packageName)
                putExtra(EXTRA_CAPTURE_OK, false)
                putExtra(EXTRA_CAPTURE_ERROR, "Screen projection authorization was missing or cancelled.")
            })
            stopSelf()
            return START_NOT_STICKY
        }

        ScreenCaptureManager.setProjectionResult(resultCode, resultData)
        val manager = ScreenCaptureManager(this)
        manager.captureScreen(
            onSuccess = { base64 ->
                VictorContextStore.setVisionConsentGranted(true)
                VictorContextStore.setPendingScreenshot(base64)
                sendBroadcast(Intent(ACTION_CAPTURE_COMPLETE).apply {
                    setPackage(packageName)
                    putExtra(EXTRA_CAPTURE_OK, true)
                })
                ScreenCaptureManager.clear()
                stopSelf()
            },
            onError = { err ->
                VictorContextStore.setPendingScreenshot(null)
                sendBroadcast(Intent(ACTION_CAPTURE_COMPLETE).apply {
                    setPackage(packageName)
                    putExtra(EXTRA_CAPTURE_OK, false)
                    putExtra(EXTRA_CAPTURE_ERROR, err)
                })
                ScreenCaptureManager.clear()
                stopSelf()
            }
        )

        return START_NOT_STICKY
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(
                NotificationChannel(
                    CHANNEL_ID,
                    "Victor Screen Capture",
                    NotificationManager.IMPORTANCE_LOW
                )
            )
        }
    }

    private fun buildNotification(): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_wolf_logo)
            .setContentTitle("Victor Screen Vision Active")
            .setContentText("Capturing single frame with owner consent...")
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }
}
