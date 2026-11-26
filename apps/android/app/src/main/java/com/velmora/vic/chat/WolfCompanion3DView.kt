package com.velmora.vic.chat

import android.annotation.SuppressLint
import android.graphics.Color
import android.view.ViewGroup
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.velmora.vic.core.VicConfig
import com.velmora.vic.ui.theme.VictorTextTertiary

enum class Companion3DState {
    IDLE,
    SLEEPING,
    WAKING,
    LISTENING,
    THINKING,
    SPEAKING,
    WALKING,
    CELEBRATING
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun WolfCompanion3DView(
    state: Companion3DState = Companion3DState.IDLE,
    isThinking: Boolean = false,
    isListening: Boolean = false,
    modifier: Modifier = Modifier,
    enable3D: Boolean = true,
    onToggle3D: (() -> Unit)? = null
) {
    val context = LocalContext.current
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var effectiveState by remember { mutableStateOf(state) }

    LaunchedEffect(isThinking, isListening, state) {
        effectiveState = when {
            isListening -> Companion3DState.LISTENING
            isThinking -> Companion3DState.THINKING
            else -> state
        }

        val animName = when (effectiveState) {
            Companion3DState.SLEEPING -> "Sleeping"
            Companion3DState.WAKING -> "LayToIdle"
            Companion3DState.LISTENING -> "Idle_Listening"
            Companion3DState.THINKING -> "Meditate"
            Companion3DState.SPEAKING -> "Idle_Talking"
            Companion3DState.WALKING -> "Walk"
            Companion3DState.CELEBRATING -> "Victory"
            Companion3DState.IDLE -> "Idle_A"
        }

        webViewRef?.evaluateJavascript("if (window.setVictorAnimation) { window.setVictorAnimation('$animName'); }", null)
    }

    if (!enable3D) {
        Column(
            modifier = modifier,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            WolfAvatar(
                isThinking = isThinking,
                isListening = isListening
            )
            if (onToggle3D != null) {
                Text(
                    text = "3D MODE: OFF (TAP TO TOGGLE)",
                    color = VictorTextTertiary,
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .clickable { onToggle3D() }
                )
            }
        }
    } else {
        Column(
            modifier = modifier,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .size(140.dp)
                    .padding(4.dp),
                contentAlignment = Alignment.Center
            ) {
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            layoutParams = ViewGroup.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                            )
                            setBackgroundColor(Color.TRANSPARENT)
                            settings.apply {
                                javaScriptEnabled = true
                                domStorageEnabled = true
                                allowFileAccess = true
                                cacheMode = WebSettings.LOAD_DEFAULT
                                mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                            }
                            webViewClient = object : WebViewClient() {
                                override fun onPageFinished(view: WebView?, url: String?) {
                                    super.onPageFinished(view, url)
                                    val initialAnim = when (effectiveState) {
                                        Companion3DState.LISTENING -> "Idle_Listening"
                                        Companion3DState.THINKING -> "Meditate"
                                        Companion3DState.SPEAKING -> "Idle_Talking"
                                        Companion3DState.SLEEPING -> "Sleeping"
                                        else -> "Idle_A"
                                    }
                                    evaluateJavascript("if (window.setVictorAnimation) { window.setVictorAnimation('$initialAnim'); }", null)
                                }
                            }
                            // Load webGL companion view from server or embedded fallback
                            val baseUrl = VicConfig.defaultWebApiUrl
                            val html = """
                                <!DOCTYPE html>
                                <html>
                                <head>
                                  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no">
                                  <style>
                                    body { margin: 0; padding: 0; overflow: hidden; background: transparent; }
                                    canvas { width: 100vw; height: 100vh; display: block; }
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
                                      camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
                                      camera.position.set(0, 0.2, 3.8);

                                      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
                                      renderer.setSize(window.innerWidth, window.innerHeight);
                                      renderer.setPixelRatio(window.devicePixelRatio || 1);
                                      document.body.appendChild(renderer.domElement);

                                      const ambient = new THREE.AmbientLight(0xffffff, 1.2);
                                      scene.add(ambient);
                                      const dir = new THREE.DirectionalLight(0x20caff, 2.0);
                                      dir.position.set(2, 4, 3);
                                      scene.add(dir);

                                      const loader = new THREE.GLTFLoader();
                                      loader.load('$baseUrl/models/wolf.glb', function(gltf) {
                                        const model = gltf.scene;
                                        model.scale.set(1.4, 1.4, 1.4);
                                        model.position.set(0, -1.2, 0);
                                        scene.add(model);

                                        mixer = new THREE.AnimationMixer(model);
                                        gltf.animations.forEach(clip => {
                                          actions[clip.name] = mixer.clipAction(clip);
                                        });

                                        playAnimation('Idle_A');
                                      }, undefined, function(err) {
                                        console.error('Error loading GLB:', err);
                                      });

                                      animate();
                                    }

                                    function playAnimation(name) {
                                      if (!mixer) return;
                                      let target = actions[name];
                                      if (!target) {
                                        const key = Object.keys(actions).find(k => k.toLowerCase().includes(name.toLowerCase()));
                                        if (key) target = actions[key];
                                      }
                                      if (target && target !== activeAction) {
                                        if (activeAction) activeAction.fadeOut(0.25);
                                        target.reset().fadeIn(0.25).play();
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
                            loadDataWithBaseURL(baseUrl, html, "text/html", "UTF-8", null)
                            webViewRef = this
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )
            }

            if (onToggle3D != null) {
                Text(
                    text = "3D MODE: ON (TAP FOR 2D)",
                    color = VictorTextTertiary,
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier
                        .padding(top = 2.dp)
                        .clickable { onToggle3D() }
                )
            }
        }
    }
}
