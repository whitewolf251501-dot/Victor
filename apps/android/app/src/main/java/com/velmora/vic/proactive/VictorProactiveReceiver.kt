package com.velmora.vic.proactive

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.SystemClock
import androidx.core.app.NotificationCompat
import com.velmora.vic.MainActivity
import com.velmora.vic.R
import java.util.Calendar

/**
 * VictorProactiveReceiver delivers periodic proactive briefings and health status
 * checks to the user without waiting for manual prompts.
 */
class VictorProactiveReceiver : BroadcastReceiver() {

    companion object {
        const val CHANNEL_ID = "victor_proactive_briefings"
        const val NOTIFICATION_ID = 4040
        const val ACTION_BRIEFING = "com.velmora.vic.ACTION_PROACTIVE_BRIEFING"

        fun scheduleBriefings(context: Context) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
            val intent = Intent(context, VictorProactiveReceiver::class.java).apply {
                action = ACTION_BRIEFING
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                101,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            // Trigger every 4 hours for proactive companion check-ins
            val intervalMillis = AlarmManager.INTERVAL_HALF_DAY / 3 // 4 hours
            val triggerAtMillis = SystemClock.elapsedRealtime() + intervalMillis

            alarmManager.setInexactRepeating(
                AlarmManager.ELAPSED_REALTIME_WAKEUP,
                triggerAtMillis,
                intervalMillis,
                pendingIntent
            )
        }
    }

    override fun onReceive(context: Context, intent: Intent?) {
        showProactiveBriefing(context)
    }

    private fun showProactiveBriefing(context: Context) {
        val notificationManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Victor Proactive Briefings",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Proactive situational briefs and companion reminders from Victor Noctis."
            }
            notificationManager.createNotificationChannel(channel)
        }

        val tapIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingTap = PendingIntent.getActivity(
            context,
            102,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        val greeting = when (hour) {
            in 5..11 -> "Morning tactical check-in, Commander."
            in 12..17 -> "Midday status active. Ready for your directives."
            in 18..22 -> "Evening briefing ready. What shall we review tonight?"
            else -> "Night watch active. Systems standing by."
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_wolf_logo)
            .setContentTitle("Victor Noctis • Proactive Watch")
            .setContentText(greeting)
            .setStyle(NotificationCompat.BigTextStyle().bigText("$greeting Tap to open Victor or activate voice HUD."))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(pendingTap)
            .setAutoCancel(true)
            .build()

        notificationManager.notify(NOTIFICATION_ID, notification)
    }
}
