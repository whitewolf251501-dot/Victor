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
            visibility = View.GONE
        }

        createAndAttachWebView()
        addView(fallback2DView)
        addView(loadingSpinner)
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

<<<<<<< Updated upstream
    private fun loadThreeScene() {
        val baseUrl = VicConfig.defaultWebApiUrl
        val html = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
              <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                html, body {
                  width: 100%;
                  height: 100%;
                  overflow: hidden;
                  background-color: transparent !important;
                }
                canvas {
                  width: 100% !important;
                  height: 100% !important;
                  display: block;
                  background: transparent !important;
                  pointer-events: none;
                }
              </style>
              <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js"></script>
              <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>
            </head>
            <body>
              <script>
                let scene, camera, renderer, mixer, clock, activeAction;
                const actions = {};
=======
    private fun activateFallback2D() {
        loadingSpinner.visibility = View.GONE
        webView?.visibility = View.INVISIBLE
        fallback2DView.visibility = View.VISIBLE
        fallback2DView.setState(currentState)
        CompanionStateController.setRenderMode(CompanionRenderMode.TWO_D_FALLBACK)
    }
>>>>>>> Stashed changes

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

<<<<<<< Updated upstream
                  camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.1, 100);
                  camera.position.set(0, 0.35, 3.8);

                  renderer = new THREE.WebGLRenderer({
                    alpha: true,
                    antialias: true,
                    powerPreference: 'high-performance'
                  });
                  renderer.setClearColor(0x000000, 0);
                  renderer.setSize(window.innerWidth, window.innerHeight);
                  renderer.setPixelRatio(window.devicePixelRatio || 1);
                  document.body.appendChild(renderer.domElement);

                  // Cyberpunk lighting
                  const ambient = new THREE.AmbientLight(0xd0e8ff, 1.4);
                  scene.add(ambient);

                  const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
                  keyLight.position.set(2, 4, 3);
                  scene.add(keyLight);

                  const cyanRim = new THREE.PointLight(0x00f0ff, 25, 8);
                  cyanRim.position.set(-2, 1.5, 2);
                  scene.add(cyanRim);

                  const loader = new THREE.GLTFLoader();
                  const modelUrls = [
                    '$baseUrl/retargeted_animations.glb',
                    '$baseUrl/models/wolf.glb'
                  ];

                  function tryLoad(index) {
                    if (index >= modelUrls.length) return;
                    loader.load(
                      modelUrls[index],
                      function(gltf) {
                        const model = gltf.scene;
                        const box = new THREE.Box3().setFromObject(model);
                        const size = box.getSize(new THREE.Vector3());
                        const center = box.getCenter(new THREE.Vector3());
                        const maxDim = Math.max(size.x, size.y, size.z) || 1;
                        const scale = 2.4 / maxDim;

                        model.scale.set(scale, scale, scale);
                        model.position.set(-center.x * scale, -box.min.y * scale - 1.25, -center.z * scale);
                        scene.add(model);

                        mixer = new THREE.AnimationMixer(model);
                        gltf.animations.forEach(function(clip) {
                          actions[clip.name] = mixer.clipAction(clip);
                        });

                        playAnimation('Idle_A');
                      },
                      undefined,
                      function() {
                        tryLoad(index + 1);
                      }
                    );
                  }

                  tryLoad(0);
                  animate();
                }

                function playAnimation(name) {
                  if (!mixer) return;
                  let target = actions[name];
                  if (!target) {
                    const key = Object.keys(actions).find(function(k) {
                      return k.toLowerCase().includes(name.toLowerCase());
                    });
                    if (key) target = actions[key];
                  }
                  if (!target) {
                    target = actions['Idle_A'] || actions[Object.keys(actions)[0]];
                  }
                  if (target && target !== activeAction) {
                    if (activeAction) activeAction.fadeOut(0.3);
                    target.reset().fadeIn(0.3).play();
                    activeAction = target;
                  }
                }

                window.setVictorAnimation = playAnimation;

                function animate() {
                  requestAnimationFrame(animate);
                  const delta = clock ? clock.getDelta() : 0.016;
                  if (mixer) mixer.update(delta);
                  renderer.render(scene, camera);
                }

                init();
              </script>
            </body>
            </html>
        """.trimIndent()

        webView.loadDataWithBaseURL(baseUrl, html, "text/html", "UTF-8", null)
=======
    fun setCompanionState(state: CompanionState) {
        currentState = state
        fallback2DView.setState(state)
        val stateKey = CompanionStateController.clipForState(state)
        if (isPageReady) {
            applyStateToWeb(stateKey)
        } else {
            pendingState = stateKey
        }
>>>>>>> Stashed changes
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
    }
}
