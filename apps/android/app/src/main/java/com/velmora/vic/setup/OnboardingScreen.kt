package com.velmora.vic.setup

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.velmora.vic.assistant.AssistantRoleHelper
import com.velmora.vic.overlay.VictorOverlayService
import com.velmora.vic.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun OnboardingScreen(
    onOnboardingComplete: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    val scrollState = rememberScrollState()

    var hasOverlay by remember { mutableStateOf(Settings.canDrawOverlays(context)) }
    var hasMic by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        )
    }
    var hasNotification by remember {
        mutableStateOf(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                    PackageManager.PERMISSION_GRANTED
            } else {
                true
            }
        )
    }
    var assistantStatus by remember { mutableStateOf(AssistantRoleHelper.getAssistantStatus(context)) }

    fun refreshStatuses() {
        hasOverlay = Settings.canDrawOverlays(context)
        hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        hasNotification = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        assistantStatus = AssistantRoleHelper.getAssistantStatus(context)
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                refreshStatuses()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val micLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { refreshStatuses() }

    val notificationLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { refreshStatuses() }

    val roleLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { refreshStatuses() }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(VictorBackground)
            .padding(20.dp)
            .verticalScroll(scrollState),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text(
            text = "VICTOR NOCTIS",
            fontSize = 22.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.Bold,
            color = VictorCyan,
            letterSpacing = 2.sp
        )
        Text(
            text = "FIRST-RUN COMPANION & ASSISTANT SETUP",
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            color = VictorTextSecondary
        )

        OnboardingStepCard(
            title = "1. Living Floating Wolf Overlay",
            description = "Allows Victor to float above other apps as your persistent companion.",
            statusText = if (hasOverlay) "GRANTED" else "REQUIRED",
            isGranted = hasOverlay,
            buttonText = if (hasOverlay) "OPEN SETTINGS" else "GRANT OVERLAY",
            onClick = {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${context.packageName}")
                )
                context.startActivity(intent)
            }
        )

        OnboardingStepCard(
            title = "2. Microphone Voice Input",
            description = "Enables direct voice directives and assistant conversation.",
            statusText = if (hasMic) "GRANTED" else "REQUIRED",
            isGranted = hasMic,
            buttonText = if (hasMic) "VERIFIED" else "GRANT MICROPHONE",
            onClick = {
                if (!hasMic) micLauncher.launch(Manifest.permission.RECORD_AUDIO)
            }
        )

        OnboardingStepCard(
            title = "3. Foreground Presence Notifications",
            description = "Provides Hide/Show/Stop quick controls and keeps Victor alive cleanly.",
            statusText = if (hasNotification) "GRANTED" else "RECOMMENDED",
            isGranted = hasNotification,
            buttonText = if (hasNotification) "VERIFIED" else "ENABLE NOTIFICATIONS",
            onClick = {
                if (!hasNotification && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    notificationLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            }
        )

        OnboardingStepCard(
            title = "4. Default Digital Assistant",
            description = "Makes Victor selectable for Android's assistant gesture. On Xiaomi/HyperOS, gesture & power-button bindings are configured in System Settings.",
            statusText = assistantStatus.statusLabel,
            isGranted = assistantStatus.isDefaultAssistant,
            buttonText = if (assistantStatus.isDefaultAssistant) "MANAGE DEFAULT" else "SET DEFAULT ASSISTANT",
            onClick = {
                try {
                    roleLauncher.launch(AssistantRoleHelper.createRequestRoleIntent(context))
                } catch (_: Exception) {
                    context.startActivity(AssistantRoleHelper.createAssistantSettingsIntent(context))
                }
            },
            secondaryButtonText = "OPEN SYSTEM SETTINGS",
            onSecondaryClick = {
                context.startActivity(AssistantRoleHelper.createAssistantSettingsIntent(context))
            }
        )

        Spacer(modifier = Modifier.height(6.dp))

        Button(
            onClick = {
                scope.launch {
                    OnboardingPrefs.setOnboardingCompleted(context, true)
                    if (Settings.canDrawOverlays(context)) {
                        val svcIntent = Intent(context, VictorOverlayService::class.java).apply {
                            action = VictorOverlayService.ACTION_START
                        }
                        try {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                context.startForegroundService(svcIntent)
                            } else {
                                context.startService(svcIntent)
                            }
                        } catch (_: Exception) {}
                    }
                    onOnboardingComplete()
                }
            },
            colors = ButtonDefaults.buttonColors(containerColor = VictorCyan, contentColor = Color.Black),
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier
                .fillMaxWidth()
                .height(50.dp)
        ) {
            Text(
                text = "ACTIVATE LIVING COMPANION",
                fontFamily = FontFamily.Monospace,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

@Composable
private fun OnboardingStepCard(
    title: String,
    description: String,
    statusText: String,
    isGranted: Boolean,
    buttonText: String,
    onClick: () -> Unit,
    secondaryButtonText: String? = null,
    onSecondaryClick: (() -> Unit)? = null
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = VictorSurface),
        border = BorderStroke(1.dp, if (isGranted) VictorEmerald.copy(alpha = 0.5f) else VictorBorder),
        shape = RoundedCornerShape(12.dp)
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold,
                    color = VictorTextPrimary,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = statusText,
                    fontSize = 10.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    color = if (isGranted) VictorEmerald else VictorCyan
                )
            }
            Text(
                text = description,
                fontSize = 12.sp,
                color = VictorTextSecondary
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = onClick,
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan)
                ) {
                    Text(text = buttonText, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                }
                if (secondaryButtonText != null && onSecondaryClick != null) {
                    TextButton(onClick = onSecondaryClick) {
                        Text(text = secondaryButtonText, fontSize = 11.sp, color = VictorTextSecondary)
                    }
                }
            }
        }
    }
}
