package com.velmora.vic.deck

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.*
import androidx.core.content.ContextCompat
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.CropFree
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ScreenRotation
import com.velmora.vic.screen.ScreenProjectionRequestActivity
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
    onNavigateToSettings: () -> Unit = {},
    onSessionExpired: () -> Unit = {}
) {
    val context = LocalContext.current
    val activity = context as? Activity
    var webViewRef by remember { mutableStateOf<WebView?>(null) }
    var isLoading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var isLandscape by remember { mutableStateOf(true) }
    var filePathCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }

    val fileChooserLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris: Array<Uri>? = if (result.resultCode == Activity.RESULT_OK) {
            val data = result.data
            val clip = data?.clipData
            when {
                clip != null && clip.itemCount > 0 -> Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
                data?.data != null -> arrayOf(data.data!!)
                else -> null
            }
        } else {
            null
        }
        filePathCallback?.onReceiveValue(uris)
        filePathCallback = null
    }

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

    // Resolve effective Command Centre URL before creating/loading the WebView (single load)
    var dashboardUrl by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) {
        val effectiveBase = VicConfig.getEffectiveWebApiUrl(context).trimEnd('/')
        dashboardUrl = "$effectiveBase/command"
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(VictorBackground)
    ) {
        val resolvedUrl = dashboardUrl
        if (resolvedUrl != null) {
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
                            useWideViewPort = false
                            setInitialScale(0)
                            cacheMode = WebSettings.LOAD_DEFAULT
                            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
                            userAgentString = "$userAgentString VictorAndroidApp/1.0"
                        }

                        var handledLoginRedirect = false
                        fun isLoginRedirect(url: String?): Boolean {
                            val path = url?.let { runCatching { Uri.parse(it).path }.getOrNull() } ?: return false
                            return path == "/login" || path.startsWith("/login/")
                        }

                        webChromeClient = object : WebChromeClient() {
                            override fun onPermissionRequest(request: PermissionRequest?) {
                                val req = request ?: return
                                val wantsAudio = req.resources?.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) == true
                                val originHost = req.origin?.host?.lowercase() ?: ""
                                val allowedHost = Uri.parse(VicConfig.defaultWebApiUrl).host?.lowercase() ?: "web-kappa-three-yxcipefm7j.vercel.app"
                                val hasMicPerm = ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.RECORD_AUDIO
                                ) == PackageManager.PERMISSION_GRANTED
                                if (wantsAudio && hasMicPerm && (originHost == allowedHost || originHost == "localhost" || originHost == "127.0.0.1")) {
                                    req.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                                } else {
                                    req.deny()
                                }
                            }

                            override fun onShowFileChooser(
                                webView: WebView?,
                                callback: ValueCallback<Array<Uri>>?,
                                fileChooserParams: FileChooserParams?
                            ): Boolean {
                                filePathCallback?.onReceiveValue(null)
                                filePathCallback = callback
                                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                                    addCategory(Intent.CATEGORY_OPENABLE)
                                    type = "*/*"
                                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                                    }
                                }
                                return try {
                                    fileChooserLauncher.launch(Intent.createChooser(intent, "Select file"))
                                    true
                                } catch (_: Exception) {
                                    filePathCallback?.onReceiveValue(null)
                                    filePathCallback = null
                                    false
                                }
                            }
                        }
                        webViewClient = object : WebViewClient() {
                            override fun shouldOverrideUrlLoading(
                                view: WebView?,
                                request: WebResourceRequest?
                            ): Boolean {
                                val target = request?.url?.toString()
                                if (request?.isForMainFrame == true && isLoginRedirect(target)) {
                                    if (!handledLoginRedirect) {
                                        handledLoginRedirect = true
                                        isLoading = false
                                        onSessionExpired()
                                    }
                                    return true
                                }
                                return false
                            }

                            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                                if (isLoginRedirect(url)) {
                                    if (!handledLoginRedirect) {
                                        handledLoginRedirect = true
                                        view?.stopLoading()
                                        isLoading = false
                                        onSessionExpired()
                                    }
                                    return
                                }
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
                                    loadError = error?.description?.toString() ?: "Connection failed"
                                }
                            }
                        }

                        loadUrl(resolvedUrl)
                        webViewRef = this
                    }
                },
                modifier = Modifier.fillMaxSize()
            )
        }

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
                            loadError = null
                            isLoading = true
                            dashboardUrl?.let { webViewRef?.loadUrl(it) }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = VictorCyan)
                    ) {
                        Text("RETRY CONNECTION", color = Color.Black, fontFamily = FontFamily.Monospace)
                    }
                }
            }
        }

        // Compact Floating Control Toolbar positioned clear of header Sign out/Lock & radial dock
        Row(
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(end = 10.dp, bottom = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            IconButton(
                onClick = onNavigateToChat,
                modifier = Modifier
                    .size(34.dp)
                    .background(VictorSurface.copy(alpha = 0.9f), shape = MaterialTheme.shapes.small)
                    .border(1.dp, VictorCyan.copy(alpha = 0.45f), shape = MaterialTheme.shapes.small)
            ) {
                Icon(
                    imageVector = Icons.AutoMirrored.Filled.Chat,
                    contentDescription = "Open Native Chat",
                    tint = VictorCyan,
                    modifier = Modifier.size(16.dp)
                )
            }

            IconButton(
                onClick = {
                    val intent = Intent(context, ScreenProjectionRequestActivity::class.java).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    runCatching { context.startActivity(intent) }
                },
                modifier = Modifier
                    .size(34.dp)
                    .background(VictorSurface.copy(alpha = 0.9f), shape = MaterialTheme.shapes.small)
                    .border(1.dp, VictorCyan.copy(alpha = 0.45f), shape = MaterialTheme.shapes.small)
            ) {
                Icon(
                    imageVector = Icons.Default.CropFree,
                    contentDescription = "Inspect Screen",
                    tint = VictorCyan,
                    modifier = Modifier.size(16.dp)
                )
            }

            IconButton(
                onClick = { webViewRef?.reload() },
                modifier = Modifier
                    .size(34.dp)
                    .background(VictorSurface.copy(alpha = 0.9f), shape = MaterialTheme.shapes.small)
                    .border(1.dp, VictorCyan.copy(alpha = 0.45f), shape = MaterialTheme.shapes.small)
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
                    .size(34.dp)
                    .background(VictorSurface.copy(alpha = 0.9f), shape = MaterialTheme.shapes.small)
                    .border(1.dp, VictorCyan.copy(alpha = 0.45f), shape = MaterialTheme.shapes.small)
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
