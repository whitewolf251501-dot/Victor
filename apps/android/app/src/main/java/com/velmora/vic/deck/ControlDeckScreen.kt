package com.velmora.vic.deck

import android.annotation.SuppressLint
import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.view.View
import android.view.ViewGroup
import android.webkit.*
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ScreenRotation
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.velmora.vic.core.VicConfig
import com.velmora.vic.ui.theme.VictorBackground
import com.velmora.vic.ui.theme.VictorCyan
import com.velmora.vic.ui.theme.VictorSurface

/**
 * Mobile Landscape Control Deck screen.
 * Embeds the full futuristic Victor Control Deck with 3D wolf companion,
 * curved holographic orbit navigation, live waveform HUD, and 12 operational sections.
 */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun ControlDeckScreen(
    onNavigateToChat: () -> Unit = {},
    onNavigateToMemories: () -> Unit = {},
    onNavigateToSettings: () -> Unit = {}
) {
    val context = LocalContext.current
    val activity = context as? Activity
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var isLandscape by remember { mutableStateOf(true) }

    // Lock to landscape by default for optimal Control Deck cockpit experience
    DisposableEffect(Unit) {
        val originalOrientation = activity?.requestedOrientation ?: ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        onDispose {
            activity?.requestedOrientation = originalOrientation
        }
    }

    val toggleOrientation = {
        if (isLandscape) {
            activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
            isLandscape = false
        } else {
            activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            isLandscape = true
        }
    }

    // Resolve effective Command Centre URL dynamically from VicConfig
    var dashboardUrl by remember { mutableStateOf("${VicConfig.defaultWebApiUrl}/command") }
    LaunchedEffect(Unit) {
        val effectiveBase = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')
        val resolved = "$effectiveBase/command"
        dashboardUrl = resolved
        webViewRef?.loadUrl(resolved)
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(VictorBackground)
    ) {
        AndroidView(
            factory = { ctx ->
                WebView(ctx).apply {
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(android.graphics.Color.parseColor("#070b12"))
                    setLayerType(View.LAYER_TYPE_HARDWARE, null)

                    CookieManager.getInstance().setAcceptCookie(true)
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
                    settings.apply {
                        javaScriptEnabled = true
                        domStorageEnabled = true
                        databaseEnabled = true
                        allowFileAccess = true
                        allowContentAccess = true
                        loadWithOverviewMode = true
                        useWideViewPort = true
                        cacheMode = WebSettings.LOAD_DEFAULT
                        mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                        userAgentString = "$userAgentString VictorAndroidApp/1.0"
                    }

                    webChromeClient = WebChromeClient()
                    webViewClient = object : WebViewClient() {
                        override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                            isLoading = true
                            loadError = null
                        }

                        override fun onPageFinished(view: WebView?, url: String?) {
                            isLoading = false
                        }

                        override fun onReceivedError(
                            view: WebView?,
                            request: WebResourceRequest?,
                            error: WebResourceError?
                        ) {
                            if (request?.isForMainFrame == true) {
                                isLoading = false
                                // Fallback to remote webApiUrl if localhost:3000 is unavailable
                                val fallbackUrl = "${VicConfig.defaultWebApiUrl}/command"
                                if (view?.url != fallbackUrl && fallbackUrl != dashboardUrl) {
                                    view?.loadUrl(fallbackUrl)
                                } else {
                                    loadError = error?.description?.toString() ?: "Connection failed"
                                }
                            }
                        }
                    }

                    loadUrl(dashboardUrl)
                    webViewRef = this
                }
            },
            modifier = Modifier.fillMaxSize()
        )

        // Loading Indicator
        if (isLoading) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xCC070B12)),
                contentAlignment = Alignment.Center
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(
                        color = VictorCyan,
                        modifier = Modifier.size(36.dp),
                        strokeWidth = 3.dp
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = "LINKING TO VICTOR CONTROL DECK...",
                        color = VictorCyan,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 11.sp,
                        letterSpacing = 2.sp
                    )
                }
            }
        }

        // Error Retry Overlay
        if (loadError != null) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xEE070B12)),
                contentAlignment = Alignment.Center
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.padding(24.dp)
                ) {
                    Text(
                        text = "CONTROL DECK OFFLINE",
                        color = Color.Red,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 14.sp,
                        letterSpacing = 1.sp
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "Unable to reach Victor Control Deck ($dashboardUrl).\nCheck network connectivity or update Gateway URL in Settings.\n$loadError",
                        color = Color.LightGray,
                        fontFamily = FontFamily.Monospace,
                        fontSize = 10.sp
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Button(
                        onClick = {
                            webViewRef?.loadUrl(dashboardUrl)
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = VictorCyan)
                    ) {
                        Text("RETRY CONNECTION", color = Color.Black, fontFamily = FontFamily.Monospace)
                    }
                }
            }
        }

        // Top Floating Control Toolbar (Orientation Toggle & Reload)
        Row(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            IconButton(
                onClick = { webViewRef?.reload() },
                modifier = Modifier
                    .size(32.dp)
                    .background(VictorSurface.copy(alpha = 0.85f), shape = MaterialTheme.shapes.small)
                    .border(1.dp, VictorCyan.copy(alpha = 0.4f), shape = MaterialTheme.shapes.small)
            ) {
                Icon(
                    imageVector = Icons.Default.Refresh,
                    contentDescription = "Reload Dashboard",
                    tint = VictorCyan,
                    modifier = Modifier.size(16.dp)
                )
            }

            IconButton(
                onClick = toggleOrientation,
                modifier = Modifier
                    .size(32.dp)
                    .background(VictorSurface.copy(alpha = 0.85f), shape = MaterialTheme.shapes.small)
                    .border(1.dp, VictorCyan.copy(alpha = 0.4f), shape = MaterialTheme.shapes.small)
            ) {
                Icon(
                    imageVector = Icons.Default.ScreenRotation,
                    contentDescription = "Rotate Orientation",
                    tint = VictorCyan,
                    modifier = Modifier.size(16.dp)
                )
            }
        }
    }
}
