package com.velmora.vic

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import com.velmora.vic.assistant.AssistantInvocationRouter
import com.velmora.vic.core.ImageAttachmentHelper
import com.velmora.vic.core.VictorContextStore
import com.velmora.vic.device.DeviceManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import com.velmora.vic.navigation.VicNavGraph
import com.velmora.vic.overlay.VictorOverlayService
import com.velmora.vic.proactive.VictorProactiveReceiver
import com.velmora.vic.ui.theme.VictorTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val deviceManager by lazy { DeviceManager(this) }
    private var requestedRoute by mutableStateOf<String?>(null)
    private var assistQuery by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        handleLaunchIntent(intent)

        // Only auto-start persistent floating companion if already authenticated and permitted
        if (AssistantInvocationRouter.isAuthenticatedFast(this) && Settings.canDrawOverlays(this)) {
            startVictorOverlaySafely()
        }

        // Schedule proactive autonomous check-ins
        VictorProactiveReceiver.scheduleBriefings(this)

        setContent {
            VictorTheme {
                VicNavGraph(
                    requestedRoute = requestedRoute,
                    initialAssistQuery = assistQuery,
                    onConsumeLaunchIntent = {
                        requestedRoute = null
                        assistQuery = null
                    }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleLaunchIntent(intent)
    }

    private fun handleLaunchIntent(launchIntent: Intent?) {
        if (launchIntent == null) return
        val route = launchIntent.getStringExtra(AssistantInvocationRouter.EXTRA_ROUTE)
        val query = launchIntent.getStringExtra(AssistantInvocationRouter.EXTRA_ASSIST_QUERY)
        if (!route.isNullOrBlank()) {
            requestedRoute = route
        }
        if (!query.isNullOrBlank()) {
            assistQuery = query
        }
        // Android Share Sheet support: route shared text/links or images straight into Victor chat
        if (launchIntent.action == Intent.ACTION_SEND && launchIntent.type == "text/plain") {
            val sharedText = launchIntent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
            val sharedSubject = launchIntent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()
            if (!sharedText.isNullOrBlank()) {
                requestedRoute = "chat"
                assistQuery = if (!sharedSubject.isNullOrBlank()) {
                    "Shared ($sharedSubject): $sharedText"
                } else {
                    sharedText
                }
            }
        } else if (launchIntent.action == Intent.ACTION_SEND && launchIntent.type?.startsWith("image/") == true) {
            val imageUri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                launchIntent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
            } else {
                @Suppress("DEPRECATION")
                launchIntent.getParcelableExtra(Intent.EXTRA_STREAM)
            }
            if (imageUri != null) {
                requestedRoute = "chat"
                lifecycleScope.launch {
                    val base64 = withContext(Dispatchers.IO) {
                        ImageAttachmentHelper.uriToBase64Jpeg(this@MainActivity, imageUri)
                    }
                    if (!base64.isNullOrBlank()) {
                        VictorContextStore.setPendingScreenshot(base64)
                    }
                }
            }
        }
    }

    private fun startVictorOverlaySafely() {
        val overlayIntent = Intent(this, VictorOverlayService::class.java).apply {
            action = VictorOverlayService.ACTION_START
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(overlayIntent)
            } else {
                startService(overlayIntent)
            }
        } catch (_: Exception) {}
    }

    override fun onStart() {
        super.onStart()
        lifecycleScope.launch {
            deviceManager.onAppStart()
        }
    }

    override fun onStop() {
        super.onStop()
        lifecycleScope.launch {
            deviceManager.onAppBackground()
        }
    }
}
