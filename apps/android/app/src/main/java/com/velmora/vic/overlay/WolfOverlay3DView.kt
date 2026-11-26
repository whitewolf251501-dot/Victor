package com.velmora.vic.overlay

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.util.AttributeSet
import android.view.MotionEvent
import android.view.View
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import com.velmora.vic.chat.Companion3DState
import com.velmora.vic.core.VicConfig

/**
 * Hardware-accelerated transparent 3D character renderer for Victor Noctis overlay.
 * Uses WebGL / Three.js bridge with transparent background to render retargeted_animations.glb
 * and execute smooth cross-fading between all 178 animation clips without rectangular background clipping.
 */
@SuppressLint("SetJavaScriptEnabled")
class WolfOverlay3DView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    private val webView: WebView = WebView(context)
    private var isPageReady = false
    private var currentState = Companion3DState.IDLE
    private var pendingAnimation: String? = null

    init {
        // Full transparency on container and WebView
        setBackgroundColor(Color.TRANSPARENT)
        setLayerType(View.LAYER_TYPE_HARDWARE, null)
        isClickable = true
        isFocusable = true

        webView.apply {
            setBackgroundColor(Color.TRANSPARENT)
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            // Do not allow child WebView to intercept touch gestures meant for the companion
            isClickable = false
            isFocusable = false

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                cacheMode = WebSettings.LOAD_DEFAULT
                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            }

            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    isPageReady = true
                    val anim = pendingAnimation ?: getClipForState(currentState)
                    evaluateJavascript("if (window.setVictorAnimation) { window.setVictorAnimation('$anim'); }", null)
                    pendingAnimation = null
                }
            }
        }

        addView(webView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
        loadThreeScene()
    }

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
              <script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
              <script src="https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js"></script>
            </head>
            <body>
              <script>
                let scene, camera, renderer, mixer, clock, activeAction;
                const actions = {};

                function init() {
                  clock = new THREE.Clock();
                  scene = new THREE.Scene();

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
                    'http://localhost:3000/retargeted_animations.glb',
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
    }

    fun setState(state: Companion3DState) {
        currentState = state
        val clip = getClipForState(state)
        setAnimation(clip)
    }

    fun setAnimation(clipName: String) {
        if (isPageReady) {
            webView.evaluateJavascript("if (window.setVictorAnimation) { window.setVictorAnimation('$clipName'); }", null)
        } else {
            pendingAnimation = clipName
        }
    }

    private fun getClipForState(state: Companion3DState): String {
        return when (state) {
            Companion3DState.SLEEPING -> "Sleeping"
            Companion3DState.WAKING -> "LayToIdle"
            Companion3DState.LISTENING -> "Idle_Listening"
            Companion3DState.THINKING -> "Meditate"
            Companion3DState.SPEAKING -> "Idle_Talking"
            Companion3DState.WALKING -> "Walk"
            Companion3DState.CELEBRATING -> "Victory"
            Companion3DState.IDLE -> "Idle_A"
        }
    }

    // Intercept touch events so child WebView never consumes taps or drags
    override fun onInterceptTouchEvent(ev: MotionEvent?): Boolean {
        return true
    }

    override fun onTouchEvent(event: MotionEvent?): Boolean {
        return super.onTouchEvent(event)
    }
}
