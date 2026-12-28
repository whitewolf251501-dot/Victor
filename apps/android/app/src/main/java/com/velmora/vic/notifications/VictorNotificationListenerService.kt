package com.velmora.vic.notifications

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.CopyOnWriteArrayList

data class CapturedNotification(
    val packageName: String,
    val appLabel: String,
    val title: String,
    val text: String,
    val postTime: Long
)

/**
 * Listens for incoming Android notifications so Victor can read/summarize them on request.
 * User must enable Notification Access in Android Settings.
 */
class VictorNotificationListenerService : NotificationListenerService() {

    companion object {
        private const val MAX_BUFFER_SIZE = 25
        private val buffer = CopyOnWriteArrayList<CapturedNotification>()

        @Volatile
        var isConnected: Boolean = false
            private set

        fun getRecentNotifications(limit: Int = 5): List<CapturedNotification> {
            return buffer.sortedByDescending { it.postTime }.take(limit.coerceIn(1, MAX_BUFFER_SIZE))
        }

        fun clearBuffer() {
            buffer.clear()
        }
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        isConnected = true
    }

    override fun onListenerDisconnected() {
        isConnected = false
        super.onListenerDisconnected()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null || sbn.isOngoing) return
        val extras = sbn.notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        if (title.isBlank() && text.isBlank()) return

        val appLabel = try {
            val ai = packageManager.getApplicationInfo(sbn.packageName, 0)
            packageManager.getApplicationLabel(ai).toString()
        } catch (_: Exception) {
            sbn.packageName
        }

        buffer.add(
            CapturedNotification(
                packageName = sbn.packageName,
                appLabel = appLabel,
                title = title,
                text = text,
                postTime = sbn.postTime
            )
        )
        while (buffer.size > MAX_BUFFER_SIZE) {
            buffer.removeAt(0)
        }
    }
}
