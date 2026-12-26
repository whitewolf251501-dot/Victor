package com.velmora.vic.overlay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.view.GestureDetector
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.RelativeLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import com.velmora.vic.MainActivity
import com.velmora.vic.R
import com.velmora.vic.assistant.AssistantInvocationRouter
import com.velmora.vic.chat.ChatRepository
import com.velmora.vic.chat.ActionPayload
import com.velmora.vic.companion.CompanionState
import com.velmora.vic.companion.CompanionStateController
import com.velmora.vic.execution.DeviceActionExecutor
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
    private var approvalRow: LinearLayout? = null
    private var pendingApprovalToken: String? = null
    private var wolf3DView: WolfOverlay3DView? = null
    private var arcLayout: RelativeLayout? = null
    private val arcButtons = mutableListOf<View>()
    private var isArcMenuOpen = false

    private lateinit var voiceInputManager: VoiceInputManager
    private lateinit var chatRepository: ChatRepository
    private lateinit var deviceActionExecutor: DeviceActionExecutor
    private val serviceScope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val mainHandler = Handler(Looper.getMainLooper())

    private var initialX = 0
    private var initialY = 0
    private var initialTouchX = 0f
    private var initialTouchY = 0f
    private var isDragging = false
    private var isInteracting = false
    private var isOverlayVisible = true
    private var windowLayoutParams: WindowManager.LayoutParams? = null
    private var activeConversationId: String? = null

    private val sleepTimerRunnable = Runnable {
        if (!isInteracting && isOverlayVisible) {
            setCompanionState(CompanionState.SLEEPING)
            wolf3DView?.setPowerMode("sleeping")
        }
    }

    private val dismissBubbleRunnable = Runnable {
        dismissBubble()
    }

    private val screenPowerReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    CompanionStateController.setBatteryPaused(true)
                    wolf3DView?.onOverlayHidden()
                }
                Intent.ACTION_SCREEN_ON -> {
                    CompanionStateController.setBatteryPaused(false)
                    if (isOverlayVisible) {
                        wolf3DView?.onOverlayShown()
                        resetSleepTimer()
                    }
                }
            }
        }
    }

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
        const val ACTION_ACTIVATE_ASSISTANT_HUD = "com.velmora.vic.ACTION_ACTIVATE_ASSISTANT_HUD"

        @Volatile
        var isRunning: Boolean = false
            private set
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        com.velmora.vic.reliability.VictorBootReceiver.setOverlayAutoResume(this, true)
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        voiceInputManager = VoiceInputManager(this)
        chatRepository = ChatRepository(this)
        deviceActionExecutor = DeviceActionExecutor(this)
        VoiceOutputManager.initialize(this)
        createNotificationChannel()

        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_SCREEN_ON)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(screenPowerReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(screenPowerReceiver, filter)
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                com.velmora.vic.reliability.VictorBootReceiver.setOverlayAutoResume(this, false)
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
                if (!Settings.canDrawOverlays(this)) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startForeground(NOTIFICATION_ID, createNotification())
                showOverlay()
                updateNotification()
                return START_STICKY
            }
            ACTION_TOGGLE -> {
                if (isOverlayVisible) hideOverlay() else showOverlay()
                updateNotification()
                return START_STICKY
            }
            ACTION_ACTIVATE_ASSISTANT_HUD -> {
                if (!Settings.canDrawOverlays(this)) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startForeground(NOTIFICATION_ID, createNotification())
                showOverlay()
                updateNotification()
                val query = intent.getStringExtra(AssistantInvocationRouter.EXTRA_ASSIST_QUERY)
                activateAssistantHud(query)
                return START_STICKY
            }
        }

        if (!Settings.canDrawOverlays(this)) {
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

        val statusText = if (isOverlayVisible) {
            "Living companion active"
        } else {
            "Companion hidden (tap Show to summon)"
        }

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
        CompanionStateController.setOverlayVisible(false)
        overlayContainer?.visibility = View.GONE
        wolf3DView?.onOverlayHidden()
        dismissBubble()
    }

    private fun showOverlay() {
        isOverlayVisible = true
        CompanionStateController.setOverlayVisible(true)
        if (overlayContainer != null) {
            overlayContainer?.visibility = View.VISIBLE
            wolf3DView?.onOverlayShown()
            resetSleepTimer()
            return
        }

        if (!Settings.canDrawOverlays(this)) {
            return
        }

        val density = resources.displayMetrics.density
        fun dp(v: Float): Int = (v * density + 0.5f).toInt()

        val prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
        val screenW = resources.displayMetrics.widthPixels
        val screenH = resources.displayMetrics.heightPixels
        val defaultX = dp(16f)
        val defaultY = (screenH * 0.25f).toInt()
        val safeTopY = dp(36f)
        val savedX = prefs.getInt(KEY_POS_X, defaultX).coerceIn(dp(4f), maxOf(dp(4f), screenW - dp(128f)))
        val savedY = prefs.getInt(KEY_POS_Y, defaultY).coerceIn(safeTopY, maxOf(safeTopY, screenH - dp(180f)))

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
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = savedX
            y = savedY
        }
        windowLayoutParams = params

        val rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            clipChildren = false
            clipToPadding = false
        }

        val wolfPx = dp(112f)
        val arcWidth = dp(240f)
        val arcHeight = dp(175f)
        val arcRadius = dp(92f)
        val cx = arcWidth / 2
        val cy = arcHeight - (wolfPx / 2) - dp(8f)

        val wolf = WolfOverlay3DView(this).apply {
            layoutParams = FrameLayout.LayoutParams(wolfPx, wolfPx).apply {
                gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                setMargins(dp(4f), dp(4f), dp(4f), dp(4f))
            }
            contentDescription = "Victor Living 3D Companion"
        }
        wolf3DView = wolf

        val arcMenu = RelativeLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(arcWidth, arcHeight).apply {
                gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            }
            visibility = View.GONE
        }
        arcLayout = arcMenu

        data class ArcButtonConfig(
            val label: String,
            val letter: String,
            val colorHex: String,
            val angleDeg: Double,
            val onClick: () -> Unit
        )

        val buttonConfigs = listOf(
            ArcButtonConfig("MIC", "M", "#00f0ff", -160.0) { handleSingleTapVoice() },
            ArcButtonConfig("VISION", "V", "#f59e0b", -125.0) {
                hideArcMenu()
                bubbleText?.text = "Requesting single-shot screen vision..."
                setBubbleVisible(true)
                com.velmora.vic.screen.ScreenProjectionRequestActivity.launch(this)
                scheduleDismiss(4000)
            },
            ArcButtonConfig("CHAT", "C", "#38bdf8", -90.0) {
                openMainAppRoute("chat")
            },
            ArcButtonConfig("DECK", "D", "#a855f7", -55.0) {
                openMainAppRoute("deck")
            },
            ArcButtonConfig("HIDE", "H", "#64748b", -20.0) {
                hideOverlay()
                updateNotification()
            }
        )

        arcButtons.clear()
        val btnCircleSize = dp(48f)

        for (config in buttonConfigs) {
            val angleRad = Math.toRadians(config.angleDeg)
            val bx = cx + (arcRadius * Math.cos(angleRad)).toInt()
            val by = cy + (arcRadius * Math.sin(angleRad)).toInt()

            val btnContainer = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                isClickable = true
                isFocusable = true
                scaleX = 0f
                scaleY = 0f
                visibility = View.GONE
            }

            val circleFrame = FrameLayout(this).apply {
                layoutParams = LinearLayout.LayoutParams(btnCircleSize, btnCircleSize)
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.parseColor("#EE091321"))
                    setStroke(dp(1.5f), Color.parseColor(config.colorHex))
                }
            }

            val letterView = TextView(this).apply {
                text = config.letter
                textSize = 15f
                setTextColor(Color.parseColor(config.colorHex))
                typeface = android.graphics.Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
            }
            circleFrame.addView(
                letterView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    FrameLayout.LayoutParams.WRAP_CONTENT,
                    Gravity.CENTER
                )
            )

            val labelView = TextView(this).apply {
                text = config.label
                textSize = 9f
                setTextColor(Color.parseColor(config.colorHex))
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    setMargins(0, dp(2f), 0, 0)
                }
            }

            btnContainer.addView(circleFrame)
            btnContainer.addView(labelView)
            btnContainer.setOnClickListener {
                resetSleepTimer()
                config.onClick()
            }

            val lp = RelativeLayout.LayoutParams(
                RelativeLayout.LayoutParams.WRAP_CONTENT,
                RelativeLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                leftMargin = bx - (btnCircleSize / 2)
                topMargin = by - (btnCircleSize / 2)
            }

            arcMenu.addView(btnContainer, lp)
            arcButtons.add(btnContainer)
        }

        val wolfContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
            addView(wolf)
            addView(arcMenu)
        }

        val bubble = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#EE091321"))
                setStroke(dp(1.5f), Color.parseColor("#20caff"))
                cornerRadius = dp(16f).toFloat()
            }
            setPadding(dp(14f), dp(10f), dp(14f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(dp(6f), 0, dp(10f), 0)
            }
        }
        bubbleCard = FrameLayout(this).apply { addView(bubble) }

        val textView = TextView(this).apply {
            setTextColor(Color.parseColor("#e8f2ff"))
            textSize = 13f
            maxWidth = dp(230f)
            text = "Victor Noctis standing by."
        }
        bubbleText = textView
        bubble.addView(textView)

        val approvalActions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            visibility = View.GONE
            setPadding(0, dp(8f), 0, 0)
        }
        val approveButton = TextView(this).apply {
            text = "APPROVE"
            textSize = 11f
            setTextColor(Color.BLACK)
            setPadding(dp(10f), dp(5f), dp(10f), dp(5f))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#34d399"))
                cornerRadius = dp(8f).toFloat()
            }
            setOnClickListener {
                pendingApprovalToken?.let { tok -> submitOverlayApproval(tok, "approve") }
            }
        }
        val denyButton = TextView(this).apply {
            text = "DENY"
            textSize = 11f
            setTextColor(Color.parseColor("#fda4af"))
            setPadding(dp(10f), dp(5f), dp(10f), dp(5f))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#3f0a17"))
                setStroke(dp(1f), Color.parseColor("#f43f5e"))
                cornerRadius = dp(8f).toFloat()
            }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(dp(8f), 0, 0, 0)
            }
            setOnClickListener {
                pendingApprovalToken?.let { tok -> submitOverlayApproval(tok, "deny") }
            }
        }
        approvalActions.addView(approveButton)
        approvalActions.addView(denyButton)
        approvalRow = approvalActions
        bubble.addView(approvalActions)

        rootLayout.addView(wolfContainer)
        rootLayout.addView(bubbleCard)

        val touchSlop = ViewConfiguration.get(this).scaledTouchSlop

        val gestureDetector = GestureDetector(this, object : GestureDetector.SimpleOnGestureListener() {
            override fun onSingleTapConfirmed(e: MotionEvent): Boolean {
                if (CompanionStateController.getState() == CompanionState.SLEEPING) {
                    wakeWolfToIdle()
                    return true
                }
                toggleQuickActionsPanel()
                return true
            }

            override fun onDoubleTap(e: MotionEvent): Boolean {
                openMainAppRoute("deck")
                return true
            }

            override fun onLongPress(e: MotionEvent) {
                wolf.animate().scaleX(1.12f).scaleY(1.12f).setDuration(120).start()
            }
        })

        wolf.setOnTouchListener { _, event ->
            gestureDetector.onTouchEvent(event)

            when (event.actionMasked) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    initialTouchX = event.rawX
                    initialTouchY = event.rawY
                    isDragging = false
                    resetSleepTimer()
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - initialTouchX).toInt()
                    val dy = (event.rawY - initialTouchY).toInt()
                    if (isDragging || Math.abs(dx) > touchSlop || Math.abs(dy) > touchSlop) {
                        isDragging = true
                        val maxX = maxOf(0, resources.displayMetrics.widthPixels - dp(100f))
                        val maxY = maxOf(0, resources.displayMetrics.heightPixels - dp(120f))
                        params.x = (initialX + dx).coerceIn(-dp(20f), maxX)
                        params.y = (initialY + dy).coerceIn(0, maxY)
                        try {
                            windowManager.updateViewLayout(rootLayout, params)
                        } catch (_: Exception) {}
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    wolf.animate().scaleX(1.0f).scaleY(1.0f).setDuration(120).start()
                    if (isDragging) {
                        isDragging = false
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
        setCompanionState(CompanionState.IDLE)
        resetSleepTimer()
    }

    private fun wakeWolfToIdle() {
        setCompanionState(CompanionState.WAKING)
        resetSleepTimer()
        mainHandler.postDelayed({
            if (CompanionStateController.getState() == CompanionState.WAKING) {
                setCompanionState(CompanionState.IDLE)
            }
        }, 1200)
    }

    private fun openMainAppRoute(route: String) {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(AssistantInvocationRouter.EXTRA_ROUTE, route)
        }
        startActivity(intent)
        dismissBubble()
    }

    private fun showArcMenu() {
        isArcMenuOpen = true
        arcLayout?.visibility = View.VISIBLE
        arcButtons.forEachIndexed { index, btn ->
            btn.visibility = View.VISIBLE
            btn.scaleX = 0f
            btn.scaleY = 0f
            btn.animate()
                .scaleX(1.0f)
                .scaleY(1.0f)
                .setDuration(180)
                .setStartDelay(index * 45L)
                .start()
        }
    }

    private fun hideArcMenu() {
        if (!isArcMenuOpen && arcLayout?.visibility != View.VISIBLE) return
        isArcMenuOpen = false
        arcButtons.forEach { btn ->
            btn.animate()
                .scaleX(0f)
                .scaleY(0f)
                .setDuration(140)
                .setStartDelay(0)
                .withEndAction {
                    btn.visibility = View.GONE
                    if (!isArcMenuOpen) {
                        arcLayout?.visibility = View.GONE
                        updateOverlayLayout()
                    }
                }
                .start()
        }
    }

    private fun toggleQuickActionsPanel() {
        if ((bubbleCard?.visibility == View.VISIBLE || isArcMenuOpen) && !isInteracting) {
            dismissBubble()
        } else {
            isInteracting = false
            val captureStatus = com.velmora.vic.core.VictorContextStore.captureStatus.value
            bubbleText?.text = "Victor Noctis standing by.\n[Screen Context: ${captureStatus.name}]"
            setBubbleVisible(true)
            showArcMenu()
            updateOverlayLayout()
            scheduleDismiss(8000)
        }
    }

    private fun setBubbleVisible(visible: Boolean) {
        bubbleCard?.visibility = if (visible) View.VISIBLE else View.GONE
        val inner = bubbleCard?.getChildAt(0)
        inner?.visibility = if (visible) View.VISIBLE else View.GONE
    }

    private fun activateAssistantHud(assistQuery: String?) {
        resetSleepTimer()
        if (CompanionStateController.getState() == CompanionState.SLEEPING) {
            setCompanionState(CompanionState.WAKING)
        }
        if (!assistQuery.isNullOrBlank()) {
            submitOverlayDirective(assistQuery)
        } else {
            if (isInteracting) {
                isInteracting = false
                voiceInputManager.stopListening()
            }
            handleSingleTapVoice()
        }
    }

    private fun handleSingleTapVoice() {
        if (isInteracting) {
            dismissBubble()
            voiceInputManager.stopListening()
            setCompanionState(CompanionState.IDLE)
            return
        }

        isInteracting = true
        hideArcMenu()
        bubbleText?.text = "Listening..."
        setBubbleVisible(true)
        setCompanionState(CompanionState.LISTENING)
        updateOverlayLayout()

        voiceInputManager.startListening(
            source = "overlay_voice",
            onPermissionNeeded = {
                isInteracting = false
                bubbleText?.text = "Microphone permission required."
                setCompanionState(CompanionState.CONFUSED)
                scheduleDismiss(3200)
            },
            onError = { msg ->
                isInteracting = false
                bubbleText?.text = msg
                setCompanionState(CompanionState.ERROR, errorMessage = msg)
                updateOverlayLayout()
                scheduleDismiss(3500)
            },
            onAutoSubmit = { transcript ->
                if (transcript.isBlank()) {
                    dismissBubble()
                    return@startListening
                }
                submitOverlayDirective(transcript)
            }
        )
    }

    private fun submitOverlayDirective(text: String) {
        isInteracting = true
        pendingApprovalToken = null
        approvalRow?.visibility = View.GONE
        bubbleText?.text = "Thinking..."
        setBubbleVisible(true)
        setCompanionState(CompanionState.THINKING)
        updateOverlayLayout()

        serviceScope.launch {
            try {
                val result = chatRepository.sendMessage(text, activeConversationId)
                if (result.isFailure) {
                    android.util.Log.w("VictorOverlayAuth", "Overlay chat failed: ${result.exceptionOrNull()?.message}")
                }
                handleOverlayChatOutcome(result, originalText = text)
            } catch (e: Exception) {
                android.util.Log.e("VictorOverlayAuth", "Overlay chat exception: ${e.message}")
                handleOverlayChatOutcome(Result.failure(e), originalText = text)
            }
        }
    }

    private fun submitOverlayApproval(token: String, decision: String) {
        isInteracting = true
        pendingApprovalToken = null
        approvalRow?.visibility = View.GONE
        bubbleText?.text = if (decision == "approve") "Authorizing..." else "Cancelling..."
        setCompanionState(CompanionState.THINKING)
        updateOverlayLayout()

        serviceScope.launch {
            try {
                val result = chatRepository.sendApprovalDecision(token, decision, activeConversationId)
                handleOverlayChatOutcome(result, originalText = null)
            } catch (e: Exception) {
                bubbleText?.text = "Approval link timeout."
                setCompanionState(CompanionState.ERROR, errorMessage = e.message)
                scheduleDismiss(3800)
            }
        }
    }

    private suspend fun handleOverlayChatOutcome(
        result: Result<com.velmora.vic.chat.ChatResponsePayload>,
        originalText: String? = null
    ) {
        if (result.isSuccess) {
            val payload = result.getOrNull()
            if (payload != null) {
                activeConversationId = payload.conversationId
                CompanionStateController.setActiveConversationId(payload.conversationId)
            }
            val token = payload?.pendingAction?.token ?: payload?.approvalToken
            pendingApprovalToken = token
            approvalRow?.visibility = if (!token.isNullOrBlank()) View.VISIBLE else View.GONE

            var displayReply = payload?.response ?: "Understood, Commander."
            val action = payload?.action
            if (action != null) {
                val execOutcome = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                    deviceActionExecutor.execute(action)
                }
                chatRepository.reportExecutionReceipt(
                    executionId = execOutcome.executionId,
                    capabilityId = execOutcome.capabilityId,
                    status = execOutcome.status,
                    verified = execOutcome.verified,
                    verificationMethod = execOutcome.verificationMethod,
                    summary = execOutcome.summary,
                    output = execOutcome.output,
                    error = execOutcome.error,
                    durationMs = execOutcome.durationMs
                )
                displayReply = execOutcome.summary
                bubbleText?.text = displayReply
                if (execOutcome.verified && execOutcome.status == "succeeded") {
                    setCompanionState(CompanionState.CELEBRATING, verifiedExecutionId = execOutcome.executionId)
                } else {
                    setCompanionState(CompanionState.ERROR, errorMessage = execOutcome.error)
                }
            } else {
                bubbleText?.text = displayReply
                setCompanionState(CompanionState.SPEAKING)
            }

            updateOverlayLayout()
            if (VoiceOutputManager.isTtsEnabled(this@VictorOverlayService)) {
                VoiceOutputManager.speak(displayReply)
            }
            scheduleDismiss(if (!token.isNullOrBlank()) 20000L else 6000L)
        } else {
            val offlineResult = originalText?.let {
                com.velmora.vic.reliability.OfflineDirectiveFallback.tryExecuteOffline(this@VictorOverlayService, it)
            }
            if (offlineResult != null) {
                val offlineSummary = "[OFFLINE MODE] ${offlineResult.summary}"
                bubbleText?.text = offlineSummary
                approvalRow?.visibility = View.GONE
                if (offlineResult.verified && offlineResult.status == "succeeded") {
                    setCompanionState(CompanionState.CELEBRATING, verifiedExecutionId = offlineResult.executionId)
                } else {
                    setCompanionState(CompanionState.CONFUSED)
                }
                if (VoiceOutputManager.isTtsEnabled(this@VictorOverlayService)) {
                    VoiceOutputManager.speak(offlineResult.summary)
                }
                updateOverlayLayout()
                scheduleDismiss(6000L)
                return
            }

            val errMsg = result.exceptionOrNull()?.message ?: "Could not reach Victor core."
            bubbleText?.text = errMsg.take(140)
            approvalRow?.visibility = View.GONE
            setCompanionState(CompanionState.ERROR, errorMessage = errMsg)
            scheduleDismiss(3800)
        }
    }

    private fun setCompanionState(
        state: CompanionState,
        verifiedExecutionId: String? = null,
        errorMessage: String? = null
    ) {
        if (!CompanionStateController.transition(
                state,
                verifiedExecutionId = verifiedExecutionId,
                errorMessage = errorMessage
            )
        ) {
            if (state == CompanionState.IDLE) {
                CompanionStateController.forceResetToIdle()
            }
        }
        wolf3DView?.setCompanionState(CompanionStateController.getState())
    }

    private fun scheduleDismiss(delayMs: Long) {
        mainHandler.removeCallbacks(dismissBubbleRunnable)
        mainHandler.postDelayed(dismissBubbleRunnable, delayMs)
    }

    private fun resetSleepTimer() {
        mainHandler.removeCallbacks(sleepTimerRunnable)
        mainHandler.postDelayed(sleepTimerRunnable, 120000)
    }

    private fun dismissBubble() {
        isInteracting = false
        setBubbleVisible(false)
        hideArcMenu()
        if (CompanionStateController.getState() != CompanionState.SLEEPING) {
            setCompanionState(CompanionState.IDLE)
        }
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
        isRunning = false
        CompanionStateController.setOverlayVisible(false)
        mainHandler.removeCallbacksAndMessages(null)
        try {
            unregisterReceiver(screenPowerReceiver)
        } catch (_: Exception) {}
        serviceScope.cancel()
        voiceInputManager.stopListening()
        arcButtons.clear()
        arcLayout = null
        wolf3DView?.release()
        wolf3DView = null
        overlayContainer?.let {
            try {
                windowManager.removeView(it)
            } catch (_: Exception) {}
            overlayContainer = null
        }
        super.onDestroy()
    }
}
