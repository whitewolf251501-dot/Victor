package com.velmora.vic.assistant

import android.app.assist.AssistContent
import android.app.assist.AssistStructure
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import com.velmora.vic.core.VictorContextStore

class VictorVoiceInteractionSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession {
        return VictorVoiceSession(this)
    }
}

class VictorVoiceSession(context: Context) : VoiceInteractionSession(context) {

    private var assistQuery: String? = null
    private var assistPackage: String? = null
    private var fromKeyguard: Boolean = false
    private var statusTextView: TextView? = null

    override fun onCreate() {
        super.onCreate()
    }

    override fun onPrepareShow(args: Bundle?, showFlags: Int) {
        super.onPrepareShow(args, showFlags)
        val (q, pkg) = AssistantInvocationRouter.extractAssistBundleArgs(args)
        assistQuery = q
        assistPackage = pkg
        fromKeyguard = args?.getBoolean("from_keyguard", false) == true
    }

    override fun onShow(args: Bundle?, showFlags: Int) {
        super.onShow(args, showFlags)
        val (q, pkg) = AssistantInvocationRouter.extractAssistBundleArgs(args)
        if (!q.isNullOrBlank()) assistQuery = q
        if (!pkg.isNullOrBlank()) assistPackage = pkg
        if (args?.getBoolean("from_keyguard", false) == true) fromKeyguard = true

        val isAuthenticated = AssistantInvocationRouter.isAuthenticatedFast(context)
        val hasOverlay = Settings.canDrawOverlays(context)

        if (!isAuthenticated) {
            AssistantInvocationRouter.launchMainActivity(
                context = context,
                route = "login",
                assistantTrigger = true,
                assistQuery = assistQuery,
                assistPackage = assistPackage
            )
            hide()
            return
        }

        if (hasOverlay && !fromKeyguard) {
            val woken = AssistantInvocationRouter.wakeLivingCompanion(
                context = context,
                assistQuery = assistQuery,
                assistPackage = assistPackage,
                fromKeyguard = false
            )
            if (woken) {
                hide()
                return
            }
        }

        // If overlay isn't granted yet (or on keyguard), keep the session HUD active
        statusTextView?.text = if (fromKeyguard) {
            "Victor Noctis ready (unlock device for full overlay & actions)."
        } else {
            "Grant Floating Overlay to summon the 3D wolf over any app, or open Victor directly."
        }
    }

    override fun onCreateContentView(): View {
        val density = context.resources.displayMetrics.density
        fun dp(v: Float): Int = (v * density + 0.5f).toInt()

        val root = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.BOTTOM
            setPadding(dp(16f), dp(16f), dp(16f), dp(24f))
        }

        val card = LinearLayout(context).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20f), dp(18f), dp(20f), dp(18f))
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#EE091321"))
                setStroke(dp(1.5f), Color.parseColor("#20CAFF"))
                cornerRadius = dp(20f).toFloat()
            }
        }

        val title = TextView(context).apply {
            text = "VICTOR NOCTIS • ASSISTANT"
            textSize = 13f
            typeface = android.graphics.Typeface.MONOSPACE
            setTextColor(Color.parseColor("#20CAFF"))
        }

        val status = TextView(context).apply {
            text = "Victor Noctis standing by."
            textSize = 14f
            setTextColor(Color.parseColor("#E8F2FF"))
            setPadding(0, dp(8f), 0, dp(14f))
        }
        statusTextView = status

        val buttonRow = LinearLayout(context).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.END
        }

        val openAppBtn = Button(context).apply {
            text = "OPEN VICTOR"
            setOnClickListener {
                AssistantInvocationRouter.launchMainActivity(
                    context = context,
                    route = "chat",
                    assistantTrigger = true,
                    assistQuery = assistQuery,
                    assistPackage = assistPackage
                )
                hide()
            }
        }

        val overlayBtn = Button(context).apply {
            text = "ENABLE WOLF"
            setOnClickListener {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${context.packageName}")
                ).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                context.startActivity(intent)
                hide()
            }
        }

        val dismissBtn = Button(context).apply {
            text = "DISMISS"
            setOnClickListener { hide() }
        }

        buttonRow.addView(overlayBtn)
        buttonRow.addView(openAppBtn)
        buttonRow.addView(dismissBtn)

        card.addView(title)
        card.addView(status)
        card.addView(buttonRow)
        root.addView(card)
        return root
    }

    @Suppress("OVERRIDE_DEPRECATION")
    override fun onHandleAssist(
        data: Bundle?,
        structure: AssistStructure?,
        content: AssistContent?
    ) {
        super.onHandleAssist(data, structure, content)
        val pkg = structure?.activityComponent?.packageName
            ?: data?.getString("android.intent.extra.ASSIST_PACKAGE")
        if (!pkg.isNullOrBlank()) {
            assistPackage = pkg
        }
        val webUri = content?.webUri?.toString()
        val intentText = content?.intent?.getStringExtra(Intent.EXTRA_TEXT)
        if (!intentText.isNullOrBlank()) {
            assistQuery = intentText
        } else if (!webUri.isNullOrBlank() && assistQuery.isNullOrBlank()) {
            assistQuery = "Context URL: $webUri"
        }

        // Only update screen context when screen observation has been explicitly enabled by owner
        if (!pkg.isNullOrBlank() && VictorContextStore.isScreenContextOptedIn()) {
            VictorContextStore.updateScreenContext(
                text = assistQuery.orEmpty(),
                packageName = pkg
            )
        }
    }

    override fun onHandleScreenshot(screenshot: Bitmap?) {
        super.onHandleScreenshot(screenshot)
        // Do not retain raw assist screenshots unless explicitly enabled in Mission 6
        screenshot?.recycle()
    }

    override fun onHide() {
        super.onHide()
        assistQuery = null
        assistPackage = null
        fromKeyguard = false
    }

    override fun onDestroy() {
        statusTextView = null
        super.onDestroy()
    }
}
