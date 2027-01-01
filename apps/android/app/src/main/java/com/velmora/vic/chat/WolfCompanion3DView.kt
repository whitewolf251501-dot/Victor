package com.velmora.vic.chat

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.velmora.vic.companion.CompanionState
import com.velmora.vic.companion.CompanionStateController
import com.velmora.vic.overlay.VictorLocalAssetClient
import com.velmora.vic.ui.theme.VictorCyan
import com.velmora.vic.ui.theme.VictorTextTertiary
import kotlinx.coroutines.delay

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
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var isLoaded by remember { mutableStateOf(false) }
    var has3DError by remember { mutableStateOf(false) }
    val mainHandler = remember { Handler(Looper.getMainLooper()) }

    val effectiveState = when {
        isListening -> CompanionState.LISTENING
        isThinking -> CompanionState.THINKING
        else -> when (state) {
            Companion3DState.SLEEPING -> CompanionState.SLEEPING
            Companion3DState.WAKING -> CompanionState.WAKING
            Companion3DState.LISTENING -> CompanionState.LISTENING
            Companion3DState.THINKING -> CompanionState.THINKING
            Companion3DState.SPEAKING -> CompanionState.SPEAKING
            Companion3DState.CELEBRATING -> CompanionState.CELEBRATING
            Companion3DState.IDLE, Companion3DState.WALKING -> CompanionState.IDLE
        }
    }

    LaunchedEffect(enable3D, isLoaded, has3DError) {
        if (enable3D && !isLoaded && !has3DError) {
            delay(3500L)
            if (!isLoaded) {
                has3DError = true
            }
        }
    }

    LaunchedEffect(effectiveState, isLoaded) {
        val clipKey = CompanionStateController.clipForState(effectiveState)
        if (isLoaded) {
            webViewRef?.evaluateJavascript(
                "if (window.setVictorState) { window.setVictorState('$clipKey'); }",
                null
            )
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            try {
                webViewRef?.evaluateJavascript("if (window.disposeVictorScene) { window.disposeVictorScene(); }", null)
                webViewRef?.removeJavascriptInterface("VictorBridge")
                webViewRef?.destroy()
            } catch (_: Exception) {}
            webViewRef = null
        }
    }

    if (!enable3D || has3DError) {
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
                    text = if (has3DError) "2D FALLBACK ACTIVE (TAP TO RETRY 3D)" else "3D MODE: OFF (TAP TO TOGGLE)",
                    color = VictorTextTertiary,
                    fontSize = 9.sp,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier
                        .padding(top = 4.dp)
                        .clickable {
                            has3DError = false
                            onToggle3D()
                        }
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
                            setLayerType(View.LAYER_TYPE_HARDWARE, null)
                            settings.apply {
                                javaScriptEnabled = true
                                domStorageEnabled = true
                                allowFileAccess = false
                                allowContentAccess = false
                                cacheMode = WebSettings.LOAD_NO_CACHE
                            }
                            addJavascriptInterface(object {
                                @JavascriptInterface
                                fun onModelReady(clipCount: String) {
                                    mainHandler.post { isLoaded = true }
                                }

                                @JavascriptInterface
                                fun onModelError(msg: String) {
                                    mainHandler.post { has3DError = true }
                                }

                                @JavascriptInterface
                                fun onContextLost(reason: String) {
                                    mainHandler.post { has3DError = true }
                                }

                                @JavascriptInterface
                                fun onContextRestored(reason: String) {
                                    mainHandler.post { has3DError = false }
                                }
                            }, "VictorBridge")

                            webChromeClient = WebChromeClient()
                            webViewClient = VictorLocalAssetClient(
                                context = ctx,
                                onPageReady = {
                                    val clipKey = CompanionStateController.clipForState(effectiveState)
                                    evaluateJavascript("if (window.setVictorState) { window.setVictorState('$clipKey'); }", null)
                                },
                                onRenderCrash = {
                                    mainHandler.post { has3DError = true }
                                }
                            )

                            loadUrl("${VictorLocalAssetClient.ASSET_BASE_URL}companion/wolf_scene.html")
                            webViewRef = this
                        }
                    },
                    modifier = Modifier.fillMaxSize()
                )

                if (!isLoaded) {
                    CircularProgressIndicator(
                        color = VictorCyan,
                        modifier = Modifier.size(26.dp),
                        strokeWidth = 2.dp
                    )
                }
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
