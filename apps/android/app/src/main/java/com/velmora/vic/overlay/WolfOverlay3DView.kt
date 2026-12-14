package com.velmora.vic.overlay

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.os.Handler
import android.os.Looper
import android.util.AttributeSet
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import android.widget.ProgressBar
import com.velmora.vic.chat.Companion3DState
import com.velmora.vic.companion.CompanionRenderMode
import com.velmora.vic.companion.CompanionState
import com.velmora.vic.companion.CompanionStateController

/**
 * Hardware-accelerated transparent 3D character renderer for Victor Noctis overlay.
 * Loads Three.js ESM + retargeted_animations.glb locally from APK assets via VictorLocalAssetClient,
 * with WebGL context-loss recovery, render-process crash recovery, battery throttling, and 2D fallback.
 */
@SuppressLint("SetJavaScriptEnabled")
class WolfOverlay3DView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    private var webView: WebView? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val loadingSpinner: ProgressBar
    private val fallback2DView: FallbackWolfCanvasView

    private var isPageReady = false
    private var isModelReady = false
    private var currentState: CompanionState = CompanionState.IDLE
    private var pendingState: String? = null
    private var isReleased = false

    inner class VictorJsBridge {
        @JavascriptInterface
        fun onModelReady(clipCountStr: String) {
            val count = clipCountStr.toIntOrNull() ?: 0
            mainHandler.post {
                if (isReleased) return@post
                isModelReady = true
                loadingSpinner.visibility = View.GONE
                fallback2DView.visibility = View.GONE
                webView?.visibility = View.VISIBLE
                CompanionStateController.setRenderMode(CompanionRenderMode.THREE_D_WEBGL, count)
                applyStateToWeb(CompanionStateController.clipForState(currentState))
            }
        }

        @JavascriptInterface
        fun onModelError(errorMsg: String) {
            mainHandler.post {
                if (isReleased) return@post
                activateFallback2D()
            }
        }

        @JavascriptInterface
        fun onContextLost(reason: String) {
            mainHandler.post {
                if (isReleased) return@post
                activateFallback2D()
            }
        }

        @JavascriptInterface
        fun onContextRestored(reason: String) {
            mainHandler.post {
                if (isReleased) return@post
                fallback2DView.visibility = View.GONE
                webView?.visibility = View.VISIBLE
                CompanionStateController.setRenderMode(CompanionRenderMode.THREE_D_WEBGL)
                applyStateToWeb(CompanionStateController.clipForState(currentState))
            }
        }
    }

    init {
        setBackgroundColor(Color.TRANSPARENT)
        setLayerType(View.LAYER_TYPE_HARDWARE, null)
        isClickable = true
        isFocusable = true

        val density = resources.displayMetrics.density
        val spinnerSize = (34 * density + 0.5f).toInt()
        loadingSpinner = ProgressBar(context).apply {
            isIndeterminate = true
            layoutParams = LayoutParams(spinnerSize, spinnerSize, Gravity.CENTER)
        }

        fallback2DView = FallbackWolfCanvasView(context).apply {
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
            // Keep crisp HUD wolf visible immediately so HyperOS translucent overlays are never invisible
            visibility = View.VISIBLE
        }

        createAndAttachWebView()
        addView(fallback2DView)
        addView(loadingSpinner)

        // Watchdog: if WebGL inside TYPE_APPLICATION_OVERLAY does not become ready within 3.5s, stay on 2D HUD wolf
        mainHandler.postDelayed({
            if (!isReleased && !isModelReady) {
                activateFallback2D()
            }
        }, 3500L)
    }

    private fun createAndAttachWebView() {
        val wv = WebView(context).apply {
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
            setBackgroundColor(Color.TRANSPARENT)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isClickable = false
            isFocusable = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                allowContentAccess = false
                cacheMode = WebSettings.LOAD_NO_CACHE
            }

            addJavascriptInterface(VictorJsBridge(), "VictorBridge")
            webChromeClient = WebChromeClient()
            webViewClient = VictorLocalAssetClient(
                context = context,
                onPageReady = {
                    isPageReady = true
                    val stateToApply = pendingState ?: CompanionStateController.clipForState(currentState)
                    applyStateToWeb(stateToApply)
                    pendingState = null
                },
                onRenderCrash = {
                    mainHandler.post {
                        if (!isReleased) {
                            recoverFromCrash()
                        }
                    }
                }
            )
        }

        webView = wv
        addView(wv, 0)
        wv.loadUrl("${VictorLocalAssetClient.ASSET_BASE_URL}companion/wolf_scene.html")
    }

    private fun activateFallback2D() {
        loadingSpinner.visibility = View.GONE
        webView?.visibility = View.INVISIBLE
        fallback2DView.visibility = View.VISIBLE
        fallback2DView.setState(currentState)
        CompanionStateController.setRenderMode(CompanionRenderMode.TWO_D_FALLBACK)
    }

    private fun recoverFromCrash() {
        activateFallback2D()
        try {
            webView?.let { old ->
                removeView(old)
                old.destroy()
            }
        } catch (_: Exception) {}
        webView = null
        isPageReady = false
        isModelReady = false
        // Attempt clean 3D WebGL recovery after short cooldown
        mainHandler.postDelayed({
            if (!isReleased && webView == null) {
                createAndAttachWebView()
            }
        }, 2500)
    }

    fun setCompanionState(state: CompanionState) {
        currentState = state
        fallback2DView.setState(state)
        val stateKey = CompanionStateController.clipForState(state)
        if (isPageReady) {
            applyStateToWeb(stateKey)
        } else {
            pendingState = stateKey
        }
    }

    fun setState(state: Companion3DState) {
        val mapped = when (state) {
            Companion3DState.SLEEPING -> CompanionState.SLEEPING
            Companion3DState.WAKING -> CompanionState.WAKING
            Companion3DState.LISTENING -> CompanionState.LISTENING
            Companion3DState.THINKING -> CompanionState.THINKING
            Companion3DState.SPEAKING -> CompanionState.SPEAKING
            Companion3DState.CELEBRATING -> CompanionState.CELEBRATING
            Companion3DState.IDLE, Companion3DState.WALKING -> CompanionState.IDLE
        }
        setCompanionState(mapped)
    }

    fun setAnimation(clipName: String) {
        if (isPageReady) {
            applyStateToWeb(clipName)
        } else {
            pendingState = clipName
        }
    }

    fun setPowerMode(mode: String) {
        if (isPageReady) {
            val safe = mode.replace("'", "")
            webView?.evaluateJavascript("if (window.setPowerMode) { window.setPowerMode('$safe'); }", null)
        }
    }

    fun onOverlayHidden() {
        setPowerMode("paused")
        webView?.onPause()
    }

    fun onOverlayShown() {
        webView?.onResume()
        val mode = if (currentState == CompanionState.SLEEPING) "sleeping" else "idle"
        setPowerMode(mode)
    }

    private fun applyStateToWeb(stateOrClip: String) {
        val safe = stateOrClip.replace("'", "")
        webView?.evaluateJavascript(
            "if (window.setVictorState) { window.setVictorState('$safe'); } else if (window.setVictorAnimation) { window.setVictorAnimation('$safe'); }",
            null
        )
    }

    fun release() {
        isReleased = true
        mainHandler.removeCallbacksAndMessages(null)
        try {
            webView?.evaluateJavascript("if (window.disposeVictorScene) { window.disposeVictorScene(); }", null)
            webView?.removeJavascriptInterface("VictorBridge")
            webView?.stopLoading()
            webView?.destroy()
        } catch (_: Exception) {}
        webView = null
    }

    // Intercept touch events so child WebView never consumes taps or drags
    override fun onInterceptTouchEvent(ev: MotionEvent?): Boolean = true

    override fun onTouchEvent(event: MotionEvent?): Boolean = super.onTouchEvent(event)
}

/**
 * Crisp HUD geometric wolf fallback rendered if WebGL or GPU render process is unavailable.
 */
private class FallbackWolfCanvasView(context: Context) : View(context) {
    private var state: CompanionState = CompanionState.IDLE

    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 5f
        color = Color.parseColor("#20CAFF")
    }
    private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
        color = Color.parseColor("#DD091321")
    }
    private val wolfPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = 4.5f
        strokeJoin = Paint.Join.ROUND
        strokeCap = Paint.Cap.ROUND
        color = Color.parseColor("#20CAFF")
    }

    fun setState(newState: CompanionState) {
        state = newState
        val accent = when (state) {
            CompanionState.THINKING -> Color.parseColor("#A855F7")
            CompanionState.ERROR, CompanionState.CONFUSED -> Color.parseColor("#EF4444")
            CompanionState.SLEEPING, CompanionState.OFFLINE -> Color.parseColor("#64748B")
            CompanionState.CELEBRATING -> Color.parseColor("#10B981")
            else -> Color.parseColor("#20CAFF")
        }
        ringPaint.color = accent
        wolfPaint.color = accent
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val cx = width / 2f
        val cy = height / 2f
        val r = (minOf(width, height) * 0.4f).coerceAtLeast(16f)

        canvas.drawCircle(cx, cy, r, bgPaint)
        canvas.drawCircle(cx, cy, r, ringPaint)

        // Geometric wolf silhouette
        val s = r * 0.55f
        val path = Path().apply {
            moveTo(cx - s * 0.7f, cy - s * 0.9f) // left ear tip
            lineTo(cx - s * 0.35f, cy - s * 0.3f)
            lineTo(cx + s * 0.35f, cy - s * 0.3f)
            lineTo(cx + s * 0.7f, cy - s * 0.9f) // right ear tip
            lineTo(cx + s * 0.8f, cy + s * 0.1f)
            lineTo(cx, cy + s * 0.95f) // snout
            lineTo(cx - s * 0.8f, cy + s * 0.1f)
            close()
        }
        canvas.drawPath(path, wolfPaint)

        // Glowing tactical eyes for high-contrast visibility over any wallpaper
        val eyePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = wolfPaint.color
        }
        canvas.drawCircle(cx - s * 0.28f, cy + s * 0.05f, (r * 0.09f).coerceAtLeast(3f), eyePaint)
        canvas.drawCircle(cx + s * 0.28f, cy + s * 0.05f, (r * 0.09f).coerceAtLeast(3f), eyePaint)
    }
}
