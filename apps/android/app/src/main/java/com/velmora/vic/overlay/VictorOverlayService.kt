package com.velmora.vic.overlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import com.velmora.vic.MainActivity
import com.velmora.vic.R
import com.velmora.vic.chat.ChatRepository
import com.velmora.vic.chat.Companion3DState
import com.velmora.vic.voice.VoiceInputManager
import com.velmora.vic.voice.VoiceOutputManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class VictorOverlayService : Service() {

    private lateinit var windowManager: WindowManager
    private var overlayContainer: LinearLayout? = null
    private var bubbleCard: FrameLayout? = null
    private var bubbleText: TextView? = null
    private var wolf3DView: WolfOverlay3DView? = null

    private lateinit var voiceInputManager: VoiceInputManager
    private lateinit var chatRepository: ChatRepository
    private val serviceScope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val mainHandler = Handler(Looper.getMainLooper())

    private var initialX = 0
    private var initialY = 0
    private var initialTouchX = 0f
    private var initialTouchY = 0f
    private var lastTapTime = 0L
    private var isInteracting = false
    private var isOverlayVisible = true
    private var windowLayoutParams: WindowManager.LayoutParams? = null

    companion object {
        private const val CHANNEL_ID = "victor_overlay_channel"
        private const val NOTIFICATION_ID = 202611
        private const val PREFS_NAME = "vic_overlay_prefs"
        private const val KEY_POS_X = "pos_x"
        private const val KEY_POS_Y = "pos_y"

        const val ACTION_START = "com.velmora.vic.action.START_OVERLAY"
        const val ACTION_STOP = "com.velmora.vic.action.STOP_OVERLAY"
        const val ACTION_HIDE = "com.velmora.vic.action.HIDE_OVERLAY"
        const val ACTION_SHOW = "com.velmora.vic.action.SHOW_OVERLAY"
        const val ACTION_TOGGLE = "com.velmora.vic.action.TOGGLE_OVERLAY"
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        voiceInputManager = VoiceInputManager(this)
        chatRepository = ChatRepository(this)
        VoiceOutputManager.initialize(this)
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_HIDE -> {
                hideOverlay()
                updateNotification()
                return START_STICKY
            }
            ACTION_SHOW -> {
                showOverlay()
                updateNotification()
                return START_STICKY
            }
            ACTION_TOGGLE -> {
                if (isOverlayVisible) hideOverlay() else showOverlay()
                updateNotification()
                return START_STICKY
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !android.provider.Settings.canDrawOverlays(this)) {
            stopSelf()
            return START_NOT_STICKY
        }

        startForeground(NOTIFICATION_ID, createNotification())
        showOverlay()
        return START_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Victor Noctis Companion Overlay",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps Victor active and floating across applications"
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun createNotification(): Notification {
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            launchIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val toggleIntent = Intent(this, VictorOverlayService::class.java).apply {
            action = ACTION_TOGGLE
        }
        val togglePending = PendingIntent.getService(
            this,
            1,
            toggleIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = Intent(this, VictorOverlayService::class.java).apply {
            action = ACTION_STOP
        }
        val stopPending = PendingIntent.getService(
            this,
            2,
            stopIntent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val statusText = if (isOverlayVisible) "Companion floating active" else "Companion hidden (tap toggle to show)"

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Victor Noctis Companion")
            .setContentText(statusText)
            .setSmallIcon(R.drawable.ic_wolf_logo)
            .setContentIntent(pendingIntent)
            .addAction(R.drawable.ic_wolf_logo, if (isOverlayVisible) "Hide" else "Show", togglePending)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Stop", stopPending)
            .setOngoing(true)
            .build()
    }

    private fun updateNotification() {
        val manager = getSystemService(NotificationManager::class.java)
        manager.notify(NOTIFICATION_ID, createNotification())
    }

    private fun hideOverlay() {
        isOverlayVisible = false
        overlayContainer?.visibility = View.GONE
        dismissBubble()
    }

    private fun showOverlay() {
        isOverlayVisible = true
        if (overlayContainer != null) {
            overlayContainer?.visibility = View.VISIBLE
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !android.provider.Settings.canDrawOverlays(this)) {
            return
        }

        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val savedX = prefs.getInt(KEY_POS_X, 60)
        val savedY = prefs.getInt(KEY_POS_Y, 260)

        val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                    WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = savedX
            y = savedY
        }
        windowLayoutParams = params

        // Horizontal container holding Wolf Icon + Floating Speech Card
        val rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        // Transparent Hardware-Accelerated 3D Living Companion View
        val wolf = WolfOverlay3DView(this).apply {
            layoutParams = LinearLayout.LayoutParams(170, 170).apply {
                setMargins(4, 4, 4, 4)
            }
            contentDescription = "Victor Living 3D Companion"
        }
        wolf3DView = wolf

        // Floating HUD Speech & Quick Action Bubble (initially hidden)
        val bubble = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            val bg = GradientDrawable().apply {
                setColor(Color.parseColor("#091321"))
                setStroke(2, Color.parseColor("#20caff"))
                cornerRadius = 24f
            }
            background = bg
            setPadding(24, 18, 24, 18)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(8, 0, 16, 0)
            }
        }
        bubbleCard = FrameLayout(this).apply { addView(bubble) }

        val textView = TextView(this).apply {
            setTextColor(Color.parseColor("#e8f2ff"))
            textSize = 13f
            maxWidth = 520
            text = "Victor Noctis standing by."
        }
        bubbleText = textView
        bubble.addView(textView)

        // Quick Actions Row
        val actionsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(0, 12, 0, 0)
            }
        }

        fun createQuickBtn(label: String, colorHex: String, onClick: () -> Unit): TextView {
            return TextView(this).apply {
                text = label
                textSize = 10f
                setTextColor(Color.parseColor(colorHex))
                setPadding(16, 8, 16, 8)
                val btnBg = GradientDrawable().apply {
                    setColor(Color.parseColor("#122338"))
                    setStroke(1, Color.parseColor(colorHex))
                    cornerRadius = 12f
                }
                background = btnBg
                isClickable = true
                isFocusable = true
                setOnClickListener { onClick() }
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    setMargins(0, 0, 10, 0)
                }
            }
        }

        actionsRow.addView(createQuickBtn("MIC", "#20caff") { handleSingleTapVoice() })
        actionsRow.addView(createQuickBtn("DECK", "#a855f7") {
            val intent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            startActivity(intent)
            dismissBubble()
        })
        actionsRow.addView(createQuickBtn("HIDE", "#64748b") { hideOverlay() })
        actionsRow.addView(createQuickBtn("X", "#ef4444") { dismissBubble() })
        bubble.addView(actionsRow)

        rootLayout.addView(wolf)
        rootLayout.addView(bubbleCard)

        // GestureDetector for flawless single tap, double tap, and long press
        val gestureDetector = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
            override fun onSingleTapConfirmed(e: MotionEvent): Boolean {
                toggleQuickActionsPanel()
                return true
            }

            override fun onDoubleTap(e: MotionEvent): Boolean {
                val intent = Intent(this@VictorOverlayService, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
                }
                startActivity(intent)
                dismissBubble()
                return true
            }

            override fun onLongPress(e: MotionEvent) {
                wolf.animate().scaleX(1.18f).scaleY(1.18f).setDuration(120).start()
            }
        })

        // Drag & Touch listener
        wolf.setOnTouchListener { _, event ->
            gestureDetector.onTouchEvent(event)

            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - initialTouchX).toInt()
                    val dy = (event.rawY - initialTouchY).toInt()
                    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
                        params.x = initialX + dx
                        params.y = initialY + dy
                        try {
                            windowManager.updateViewLayout(rootLayout, params)
                        } catch (_: Exception) {}
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    wolf.animate().scaleX(1.0f).scaleY(1.0f).setDuration(120).start()
                    val totalDeltaX = Math.abs(event.rawX - initialTouchX)
                    val totalDeltaY = Math.abs(event.rawY - initialTouchY)
                    if (totalDeltaX > 10 || totalDeltaY > 10) {
                        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                            .edit()
                            .putInt(KEY_POS_X, params.x)
                            .putInt(KEY_POS_Y, params.y)
                            .apply()
                    }
                    true
                }
                else -> true
            }
        }

        overlayContainer = rootLayout
        windowManager.addView(rootLayout, params)
    }

    private fun toggleQuickActionsPanel() {
        if (bubbleCard?.visibility == View.VISIBLE && !isInteracting) {
            dismissBubble()
        } else {
            isInteracting = false
            bubbleText?.text = "Victor Noctis standing by."
            bubbleCard?.visibility = View.VISIBLE
            updateOverlayLayout()
            scheduleDismiss(8000)
        }
    }

    private fun handleSingleTapVoice() {
        if (isInteracting) {
            // Dismiss active interaction
            dismissBubble()
            voiceInputManager.stopListening()
            wolf3DView?.setState(Companion3DState.IDLE)
            return
        }

        isInteracting = true
        bubbleText?.text = "Listening..."
        bubbleCard?.visibility = View.VISIBLE
        wolf3DView?.setState(Companion3DState.LISTENING)

        voiceInputManager.startListening(
            onPermissionNeeded = {
                bubbleText?.text = "Microphone permission required."
                wolf3DView?.setAnimation("Dizzy")
                scheduleDismiss(3000)
            },
            onAutoSubmit = { transcript ->
                if (transcript.isBlank()) {
                    dismissBubble()
                    return@startListening
                }

                bubbleText?.text = "Victor: Thinking..."
                wolf3DView?.setState(Companion3DState.THINKING)
                serviceScope.launch {
                    try {
                        val result = chatRepository.sendMessage(transcript, null)
                        if (result.isSuccess) {
                            val reply = result.getOrNull()?.response ?: "Understood, boss."
                            bubbleText?.text = reply
                            wolf3DView?.setState(Companion3DState.SPEAKING)
                            VoiceOutputManager.speak(reply)
                            scheduleDismiss(5000)
                        } else {
                            bubbleText?.text = "Could not reach Victor core."
                            wolf3DView?.setAnimation("Dizzy")
                            scheduleDismiss(3000)
                        }
                    } catch (e: Exception) {
                        bubbleText?.text = "Neural link timeout."
                        wolf3DView?.setAnimation("Dizzy")
                        scheduleDismiss(3000)
                    }
                }
            }
        )
    }

    private fun scheduleDismiss(delayMs: Long) {
        mainHandler.removeCallbacksAndMessages(null)
        mainHandler.postDelayed({
            dismissBubble()
        }, delayMs)
    }

    private fun dismissBubble() {
        isInteracting = false
        bubbleCard?.visibility = View.GONE
        wolf3DView?.setState(Companion3DState.IDLE)
        updateOverlayLayout()
    }

    private fun updateOverlayLayout() {
        val container = overlayContainer ?: return
        val lp = windowLayoutParams ?: return
        try {
            windowManager.updateViewLayout(container, lp)
            container.requestLayout()
        } catch (_: Exception) {}
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
        voiceInputManager.stopListening()
        overlayContainer?.let {
            windowManager.removeView(it)
            overlayContainer = null
        }
    }
}
