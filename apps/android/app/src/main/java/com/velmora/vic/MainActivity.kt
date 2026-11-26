package com.velmora.vic

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.lifecycleScope
import com.velmora.vic.device.DeviceManager
import com.velmora.vic.navigation.VicNavGraph
import com.velmora.vic.overlay.VictorOverlayService
import com.velmora.vic.ui.theme.VictorTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val deviceManager by lazy { DeviceManager(this) }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        // Automatically launch persistent companion overlay when permitted
        if (Settings.canDrawOverlays(this)) {
            val overlayIntent = Intent(this, VictorOverlayService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(overlayIntent)
            } else {
                startService(overlayIntent)
            }
        }

        setContent {
            VictorTheme {
                VicNavGraph()
            }
        }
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
