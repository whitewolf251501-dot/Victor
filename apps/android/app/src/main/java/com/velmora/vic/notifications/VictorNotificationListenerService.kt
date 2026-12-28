package com.velmora.vic.notifications

import android.app.Notification
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.concurrent.CopyOnWriteArrayList

data class CapturedNotification(
    val key: String,
    val packageName: String,
    val appLabel: String,
    val title: String,
    val text: String,
    val postTime: Long,
    val replyAction: Notification.Action? = null
)

/**
 * Listens for incoming Android notifications so Victor can read/summarize and reply to them on request.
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

        fun replyToLatest(context: android.content.Context, query: String, replyText: String): Boolean {
            val match = buffer.sortedByDescending { it.postTime }.firstOrNull { n ->
                n.replyAction != null &&
                    (query.isBlank() ||
                        n.title.contains(query, ignoreCase = true) ||
                        n.appLabel.contains(query, ignoreCase = true))
            } ?: return false
            val action = match.replyAction ?: return false
            val remoteInputs = action.remoteInputs ?: return false
            if (remoteInputs.isEmpty()) return false
            return try {
                val intent = Intent()
                val bundle = Bundle()
                for (ri in remoteInputs) {
                    bundle.putCharSequence(ri.resultKey, replyText)
                }
                RemoteInput.addResultsToIntent(remoteInputs, intent, bundle)
                action.actionIntent.send(context, 0, intent)
                true
            } catch (_: PendingIntent.CanceledException) {
                false
            } catch (_: Exception) {
                false
            }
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

        val replyAction = sbn.notification.actions?.firstOrNull { act ->
            act.remoteInputs?.isNotEmpty() == true && act.actionIntent != null
        }

        buffer.add(
            CapturedNotification(
                key = sbn.key,
                packageName = sbn.packageName,
                appLabel = appLabel,
                title = title,
                text = text,
                postTime = sbn.postTime,
                replyAction = replyAction
            )
        )
        while (buffer.size > MAX_BUFFER_SIZE) {
            buffer.removeAt(0)
        }
    }
}
