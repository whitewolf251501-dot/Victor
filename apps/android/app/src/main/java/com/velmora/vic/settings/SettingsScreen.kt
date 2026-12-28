package com.velmora.vic.settings

import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.PhoneAndroid
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import com.velmora.vic.assistant.AssistantRoleHelper
import com.velmora.vic.auth.AuthViewModel
import com.velmora.vic.core.ScreenCaptureStatus
import com.velmora.vic.core.VicConfig
import com.velmora.vic.core.VicSupabase
import com.velmora.vic.core.VictorContextStore
import com.velmora.vic.device.DeviceManager
import com.velmora.vic.screen.ScreenProjectionRequestActivity
import com.velmora.vic.ui.theme.*
import com.velmora.vic.voice.VoiceOutputManager
import com.velmora.vic.voice.WakeWordConfig
import com.velmora.vic.voice.WakeWordForegroundService
import com.velmora.vic.voice.WakeWordModelManager
import com.velmora.vic.voice.WakeWordModelStatus
import com.velmora.vic.voice.WakeWordSettings
import io.github.jan.supabase.gotrue.auth
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(
    authViewModel: AuthViewModel,
    onSignedOut: () -> Unit,
    onOpenOnboarding: () -> Unit = {},
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val coroutineScope = rememberCoroutineScope()
    val scrollState = rememberScrollState()
    val deviceManager = remember { DeviceManager(context) }
    var deviceId by remember { mutableStateOf("Resolving...") }
    var ttsEnabled by remember { mutableStateOf(true) }
    var customPrompt by remember { mutableStateOf("") }
    var promptSaved by remember { mutableStateOf(false) }
    var groqApiKey by remember { mutableStateOf("") }
    var groqKeySaved by remember { mutableStateOf(false) }
    var groqStatusMessage by remember { mutableStateOf<String?>(null) }
    var groqSyncing by remember { mutableStateOf(false) }
    var assistantStatus by remember { mutableStateOf(AssistantRoleHelper.getAssistantStatus(context)) }
    var wakeWordSettings by remember { mutableStateOf(WakeWordSettings()) }
    var gatewayUrlInput by remember { mutableStateOf(VicConfig.defaultWebApiUrl) }
    var activeGatewayUrl by remember { mutableStateOf(VicConfig.defaultWebApiUrl) }
    var gatewaySaved by remember { mutableStateOf(false) }
    val wakeModelStatus by WakeWordModelManager.status.collectAsState()
    val user = remember { VicSupabase.get().auth.currentUserOrNull() }

    val roleLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) {
        assistantStatus = AssistantRoleHelper.getAssistantStatus(context)
    }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted && wakeWordSettings.enabled) {
            WakeWordForegroundService.startSafely(context)
        }
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                assistantStatus = AssistantRoleHelper.getAssistantStatus(context)
                WakeWordModelManager.refreshStatus(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(Unit) {
        deviceId = deviceManager.getOrCreateDeviceId()
        ttsEnabled = VoiceOutputManager.isTtsEnabled(context)
        customPrompt = PersonalityConfigManager.getCustomPrompt(context)
        groqApiKey = ModelConfigManager.getGroqApiKey(context)
        assistantStatus = AssistantRoleHelper.getAssistantStatus(context)
        wakeWordSettings = WakeWordConfig.get(context)
        WakeWordModelManager.refreshStatus(context)
        val effUrl = VicConfig.getEffectiveWebApiUrl(context)
        activeGatewayUrl = effUrl
        gatewayUrlInput = effUrl
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = VictorBackground
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .verticalScroll(scrollState)
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Header
            Column {
                Text(
                    text = "TERMINAL CONFIGURATION",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    color = VictorCyan,
                    letterSpacing = 1.sp
                )
                Text(
                    text = "SYSTEM 07 • HARDWARE & AUTH STATUS",
                    fontSize = 11.sp,
                    fontFamily = FontFamily.Monospace,
                    color = VictorTextTertiary
                )
            }

            Spacer(modifier = Modifier.height(4.dp))

            // Device Info Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.PhoneAndroid, contentDescription = null, tint = VictorCyan, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("DEVICE PROFILE", fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = VictorCyan)
                    }

                    SettingsRow("Device Name", "${Build.MANUFACTURER} ${Build.MODEL}")
                    SettingsRow("Android Version", "Android ${Build.VERSION.RELEASE} (API ${Build.VERSION.SDK_INT})")
                    SettingsRow("Device ID", deviceId.take(16) + "...")
                    SettingsRow("Status", "ONLINE", statusColor = VictorEmerald)
                }
            }

            // AI Model & Groq Configuration Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "AI INFERENCE ENGINE (GROQ)",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                            color = VictorCyan
                        )
                        if (groqKeySaved) {
                            Text("SAVED", fontSize = 11.sp, color = VictorEmerald, fontFamily = FontFamily.Monospace)
                        }
                    }

                    SettingsRow("Active Model", "openai/gpt-oss-120b", statusColor = VictorCyan)

                    OutlinedTextField(
                        value = groqApiKey,
                        onValueChange = {
                            groqApiKey = it
                            groqKeySaved = false
                        },
                        placeholder = {
                            Text("Enter Groq API Key (gsk_...)", fontSize = 11.sp, color = VictorTextTertiary)
                        },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = VictorCyan,
                            unfocusedBorderColor = VictorBorder,
                            focusedTextColor = VictorTextPrimary,
                            unfocusedTextColor = VictorTextPrimary
                        )
                    )

                    Button(
                        onClick = {
                            coroutineScope.launch {
                                val trimmedKey = groqApiKey.trim()
                                ModelConfigManager.setGroqApiKey(context, trimmedKey)
                                groqKeySaved = true
                                groqSyncing = true
                                groqStatusMessage = "Syncing & verifying with backend..."
                                val syncRes = com.velmora.vic.chat.ChatRepository(context)
                                    .syncGroqKeyToBackend(trimmedKey, "openai/gpt-oss-120b")
                                groqSyncing = false
                                groqStatusMessage = syncRes.fold(
                                    onSuccess = { it },
                                    onFailure = { it.message ?: "Backend sync failed" }
                                )
                            }
                        },
                        enabled = !groqSyncing,
                        colors = ButtonDefaults.buttonColors(containerColor = VictorCyan.copy(alpha = 0.2f), contentColor = VictorCyan),
                        shape = RoundedCornerShape(8.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, VictorCyan.copy(alpha = 0.5f)),
                        modifier = Modifier.align(Alignment.End)
                    ) {
                        Text(
                            if (groqSyncing) "VERIFYING..." else "SAVE MODEL KEY",
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold
                        )
                    }

                    groqStatusMessage?.let { statusMsg ->
                        Text(
                            text = statusMsg,
                            fontSize = 10.sp,
                            fontFamily = FontFamily.Monospace,
                            color = if (statusMsg.contains("verified", ignoreCase = true)) VictorEmerald else VictorRose
                        )
                    }
                }
            }

            // Security & VTE Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Security, contentDescription = null, tint = VictorPurple, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("SECURITY & VTE ENGINE", fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = VictorPurple)
                    }

                    SettingsRow("Owner Email", user?.email ?: "Authorized Commander")
                    SettingsRow("Authority Policy", "L0–L4 ACTIVE", statusColor = VictorEmerald)
                    SettingsRow("Web API Gateway", activeGatewayUrl)

                    OutlinedTextField(
                        value = gatewayUrlInput,
                        onValueChange = {
                            gatewayUrlInput = it
                            gatewaySaved = false
                        },
                        placeholder = { Text("https://... or http://127.0.0.1:3000", fontSize = 11.sp, color = VictorTextTertiary) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = VictorPurple,
                            unfocusedBorderColor = VictorBorder,
                            focusedTextColor = VictorTextPrimary,
                            unfocusedTextColor = VictorTextPrimary
                        )
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedButton(
                            onClick = {
                                coroutineScope.launch {
                                    val clean = gatewayUrlInput.trim().trimEnd('/')
                                    VicConfig.setCustomWebApiUrl(context, clean)
                                    activeGatewayUrl = VicConfig.getEffectiveWebApiUrl(context)
                                    gatewayUrlInput = activeGatewayUrl
                                    gatewaySaved = true
                                }
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan)
                        ) {
                            Text("SAVE URL", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                        }
                        OutlinedButton(
                            onClick = {
                                coroutineScope.launch {
                                    VicConfig.setCustomWebApiUrl(context, "http://127.0.0.1:3000")
                                    activeGatewayUrl = VicConfig.getEffectiveWebApiUrl(context)
                                    gatewayUrlInput = activeGatewayUrl
                                    gatewaySaved = true
                                }
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorPurple)
                        ) {
                            Text("ADB LOCAL", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                        }
                        TextButton(
                            onClick = {
                                coroutineScope.launch {
                                    VicConfig.setCustomWebApiUrl(context, "")
                                    activeGatewayUrl = VicConfig.getEffectiveWebApiUrl(context)
                                    gatewayUrlInput = activeGatewayUrl
                                    gatewaySaved = true
                                }
                            }
                        ) {
                            Text("DEFAULT", fontSize = 10.sp, color = VictorTextSecondary, fontFamily = FontFamily.Monospace)
                        }
                    }
                    if (gatewaySaved) {
                        Text(
                            "Gateway updated: $activeGatewayUrl",
                            fontSize = 10.sp,
                            color = VictorEmerald,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                }
            }

            // Custom Personality & Prompt Directives Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            "CUSTOM PERSONALITY & DIRECTIVES",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace,
                            color = VictorPurple
                        )
                        if (promptSaved) {
                            Text("SAVED", fontSize = 11.sp, color = VictorEmerald, fontFamily = FontFamily.Monospace)
                        }
                    }

                    Text(
                        "Inject specific rules, tone tweaks, or secret codenames directly into Victor's intelligence core prompt.",
                        fontSize = 11.sp,
                        color = VictorTextSecondary
                    )

                    OutlinedTextField(
                        value = customPrompt,
                        onValueChange = {
                            customPrompt = it
                            promptSaved = false
                        },
                        placeholder = {
                            Text(
                                "e.g., Call me Commander Shlok. Keep answers under 2 sentences. Speak more Gujarati...",
                                fontSize = 11.sp,
                                color = VictorTextTertiary
                            )
                        },
                        modifier = Modifier.fillMaxWidth(),
                        maxLines = 4,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = VictorPurple,
                            unfocusedBorderColor = VictorBorder,
                            focusedTextColor = VictorTextPrimary,
                            unfocusedTextColor = VictorTextPrimary
                        )
                    )

                    Button(
                        onClick = {
                            coroutineScope.launch {
                                PersonalityConfigManager.setCustomPrompt(context, customPrompt)
                                promptSaved = true
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = VictorPurple.copy(alpha = 0.2f), contentColor = VictorPurple),
                        shape = RoundedCornerShape(8.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, VictorPurple.copy(alpha = 0.5f)),
                        modifier = Modifier.align(Alignment.End)
                    ) {
                        Text("SAVE DIRECTIVES", fontSize = 11.sp, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold)
                    }
                }
            }

            // Voice Output Settings Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("VICTOR SPEAKS RESPONSES", fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace, color = VictorCyan)
                        Text("Vocalizes incoming directives using synthesized audio", fontSize = 11.sp, color = VictorTextSecondary)
                    }
                    Switch(
                        checked = ttsEnabled,
                        onCheckedChange = { checked ->
                            ttsEnabled = checked
                            coroutineScope.launch {
                                VoiceOutputManager.setTtsEnabled(context, checked)
                            }
                        },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = VictorCyan,
                            checkedTrackColor = VictorCyan.copy(alpha = 0.3f),
                            uncheckedThumbColor = VictorTextTertiary,
                            uncheckedTrackColor = VictorSurfaceVariant
                        )
                    )
                }
            }

            // Offline Wake Word ("Hey Victor") Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                "\"HEY VICTOR\" OFFLINE WAKE WORD",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace,
                                color = VictorCyan
                            )
                            Text(
                                "Uses on-device Vosk + AudioRecord (hardware AlwaysOnHotwordDetector requires OEM system signature).",
                                fontSize = 11.sp,
                                color = VictorTextSecondary
                            )
                        }
                        Switch(
                            checked = wakeWordSettings.enabled,
                            onCheckedChange = { checked ->
                                coroutineScope.launch {
                                    WakeWordConfig.setEnabled(context, checked)
                                    wakeWordSettings = wakeWordSettings.copy(enabled = checked)
                                    if (checked) {
                                        val started = WakeWordForegroundService.startSafely(context)
                                        if (!started) {
                                            micPermLauncher.launch(android.Manifest.permission.RECORD_AUDIO)
                                        }
                                    } else {
                                        WakeWordForegroundService.stop(context)
                                    }
                                }
                            }
                        )
                    }

                    val modelLabel = when (val st = wakeModelStatus) {
                        is WakeWordModelStatus.Ready -> "INSTALLED (OFFLINE READY)"
                        is WakeWordModelStatus.Downloading -> "DOWNLOADING ${st.progressPercent}%"
                        is WakeWordModelStatus.Error -> "ERROR: ${st.message}"
                        WakeWordModelStatus.NotInstalled -> "NOT INSTALLED (~36 MB)"
                    }
                    SettingsRow(
                        "Offline Voice Model",
                        modelLabel,
                        statusColor = if (wakeModelStatus is WakeWordModelStatus.Ready) VictorEmerald else VictorTextSecondary
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (wakeModelStatus !is WakeWordModelStatus.Ready && wakeModelStatus !is WakeWordModelStatus.Downloading) {
                            OutlinedButton(
                                onClick = {
                                    coroutineScope.launch {
                                        WakeWordModelManager.downloadAndInstallDefaultModel(context)
                                    }
                                },
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan)
                            ) {
                                Text("DOWNLOAD VOSK MODEL", fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                            }
                        } else if (wakeModelStatus is WakeWordModelStatus.Ready) {
                            TextButton(
                                onClick = {
                                    WakeWordForegroundService.stop(context)
                                    WakeWordModelManager.deleteModel(context)
                                }
                            ) {
                                Text("REMOVE MODEL", fontSize = 11.sp, color = VictorRose)
                            }
                        }
                    }

                    Text(
                        "Sensitivity: ${(wakeWordSettings.sensitivity * 100).toInt()}%",
                        fontSize = 11.sp,
                        fontFamily = FontFamily.Monospace,
                        color = VictorTextSecondary
                    )
                    Slider(
                        value = wakeWordSettings.sensitivity,
                        onValueChange = { value ->
                            wakeWordSettings = wakeWordSettings.copy(sensitivity = value)
                        },
                        onValueChangeFinished = {
                            coroutineScope.launch {
                                WakeWordConfig.setSensitivity(context, wakeWordSettings.sensitivity)
                            }
                        },
                        valueRange = 0.25f..0.95f
                    )
                }
            }

            // Default Assistant & Onboarding Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        "ANDROID DEFAULT ASSISTANT",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        color = VictorCyan
                    )
                    SettingsRow(
                        "Assistant Role",
                        assistantStatus.statusLabel,
                        statusColor = if (assistantStatus.isDefaultAssistant) VictorEmerald else VictorRose
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                try {
                                    roleLauncher.launch(AssistantRoleHelper.createRequestRoleIntent(context))
                                } catch (_: Exception) {
                                    context.startActivity(AssistantRoleHelper.createAssistantSettingsIntent(context))
                                }
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan)
                        ) {
                            Text(
                                if (assistantStatus.isDefaultAssistant) "MANAGE ASSISTANT" else "SET DEFAULT",
                                fontSize = 11.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        TextButton(onClick = onOpenOnboarding) {
                            Text("PERMISSIONS WIZARD", fontSize = 11.sp, color = VictorTextSecondary)
                        }
                    }
                }
            }

            // Screen Intelligence & Privacy Control Card (Mission 6)
            val captureStatus by VictorContextStore.captureStatus.collectAsState()
            val excludedPackages by VictorContextStore.excludedPackages.collectAsState()
            var screenOptedIn by remember { mutableStateOf(VictorContextStore.isScreenContextOptedIn()) }
            var newExcludedPkg by remember { mutableStateOf("") }

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                "SCREEN INTELLIGENCE & PRIVACY",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace,
                                color = VictorCyan
                            )
                            Text(
                                "Opt-in screen reading. Banking apps, UPI, password fields, and Settings are excluded automatically. Never authorizes clicks.",
                                fontSize = 11.sp,
                                color = VictorTextSecondary
                            )
                        }
                        Switch(
                            checked = screenOptedIn,
                            onCheckedChange = { enabled ->
                                VictorContextStore.init(context)
                                VictorContextStore.setScreenContextOptedIn(enabled)
                                screenOptedIn = enabled
                            }
                        )
                    }

                    val statusColor = when (captureStatus) {
                        ScreenCaptureStatus.ACTIVE -> VictorEmerald
                        ScreenCaptureStatus.PAUSED -> androidx.compose.ui.graphics.Color(0xFFF59E0B)
                        ScreenCaptureStatus.EXCLUDED_APP -> VictorPurple
                        ScreenCaptureStatus.OFF -> VictorTextTertiary
                    }
                    SettingsRow("Capture Status", captureStatus.name, statusColor)

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                if (captureStatus == ScreenCaptureStatus.PAUSED) {
                                    VictorContextStore.resumeCapture()
                                } else {
                                    VictorContextStore.pauseTemporarily(5 * 60 * 1000L)
                                }
                            },
                            enabled = screenOptedIn,
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan)
                        ) {
                            Text(
                                if (captureStatus == ScreenCaptureStatus.PAUSED) "RESUME CAPTURE" else "PAUSE 5 MIN",
                                fontSize = 10.sp,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                        OutlinedButton(
                            onClick = { ScreenProjectionRequestActivity.launch(context) },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorPurple)
                        ) {
                            Text("CAPTURE FRAME", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        OutlinedTextField(
                            value = newExcludedPkg,
                            onValueChange = { newExcludedPkg = it },
                            placeholder = { Text("Exclude package (e.g. com.example.app)", fontSize = 11.sp, color = VictorTextTertiary) },
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = VictorCyan,
                                unfocusedBorderColor = VictorBorder,
                                focusedTextColor = VictorTextPrimary,
                                unfocusedTextColor = VictorTextPrimary
                            )
                        )
                        Button(
                            onClick = {
                                if (newExcludedPkg.isNotBlank()) {
                                    VictorContextStore.addExcludedPackage(newExcludedPkg)
                                    newExcludedPkg = ""
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = VictorCyan.copy(alpha = 0.2f), contentColor = VictorCyan)
                        ) {
                            Text("ADD", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                        }
                    }

                    if (excludedPackages.isNotEmpty()) {
                        Text(
                            "Custom Exclusions: ${excludedPackages.joinToString(", ")}",
                            fontSize = 10.sp,
                            color = VictorTextSecondary,
                            fontFamily = FontFamily.Monospace
                        )
                    }
                }
            }

            // HyperOS / MIUI Reliability & Boot Recovery Card (Mission 7)
            val batteryExempt = remember { mutableStateOf(com.velmora.vic.reliability.HyperOsHelper.isBatteryOptimizationIgnored(context)) }
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        "BACKGROUND & HYPEROS RELIABILITY",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        color = VictorCyan
                    )
                    SettingsRow(
                        "Battery Exemption",
                        if (batteryExempt.value) "UNRESTRICTED" else "OPTIMIZED (MAY SLEEP)",
                        if (batteryExempt.value) VictorEmerald else androidx.compose.ui.graphics.Color(0xFFF59E0B)
                    )
                    Text(
                        "For Xiaomi / Redmi HyperOS: Enable Autostart, select 'No restrictions' under Battery Saver, and lock Victor in Recents for uninterrupted floating presence and wake word.",
                        fontSize = 11.sp,
                        color = VictorTextSecondary
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { com.velmora.vic.reliability.HyperOsHelper.openBatteryOptimizationSettings(context) },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan)
                        ) {
                            Text("BATTERY SETTINGS", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                        }
                        OutlinedButton(
                            onClick = { com.velmora.vic.reliability.HyperOsHelper.openHyperOsAutostartSettings(context) },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorPurple)
                        ) {
                            Text("HYPEROS AUTOSTART", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                        }
                    }
                }
            }

            // Integrations & Device Permissions Card (real OS checks + direct settings intents)
            var permRefreshTick by remember { mutableStateOf(0) }
            val integrationsLifecycle = LocalLifecycleOwner.current
            DisposableEffect(integrationsLifecycle) {
                val obs = LifecycleEventObserver { _, event ->
                    if (event == Lifecycle.Event.ON_RESUME) {
                        permRefreshTick++
                    }
                }
                integrationsLifecycle.lifecycle.addObserver(obs)
                onDispose { integrationsLifecycle.lifecycle.removeObserver(obs) }
            }

            val runtimePermLauncher = rememberLauncherForActivityResult(
                ActivityResultContracts.RequestMultiplePermissions()
            ) { permRefreshTick++ }

            val contactsGranted = remember(permRefreshTick) {
                androidx.core.content.ContextCompat.checkSelfPermission(
                    context,
                    android.Manifest.permission.READ_CONTACTS
                ) == android.content.pm.PackageManager.PERMISSION_GRANTED
            }
            val cameraGranted = remember(permRefreshTick) {
                androidx.core.content.ContextCompat.checkSelfPermission(
                    context,
                    android.Manifest.permission.CAMERA
                ) == android.content.pm.PackageManager.PERMISSION_GRANTED
            }
            val smsGranted = remember(permRefreshTick) {
                androidx.core.content.ContextCompat.checkSelfPermission(
                    context,
                    android.Manifest.permission.READ_SMS
                ) == android.content.pm.PackageManager.PERMISSION_GRANTED
            }
            val notifListenerGranted = remember(permRefreshTick) {
                androidx.core.app.NotificationManagerCompat
                    .getEnabledListenerPackages(context)
                    .contains(context.packageName)
            }
            val dndGranted = remember(permRefreshTick) {
                val nm = context.getSystemService(android.content.Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
                nm.isNotificationPolicyAccessGranted
            }
            val writeSettingsGranted = remember(permRefreshTick) {
                android.provider.Settings.System.canWrite(context)
            }

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(containerColor = VictorSurface),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        "INTEGRATIONS & DEVICE PERMISSIONS",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        fontFamily = FontFamily.Monospace,
                        color = VictorCyan
                    )
                    Text(
                        "Grant permissions below so Victor can execute real actions on this phone.",
                        fontSize = 11.sp,
                        color = VictorTextSecondary
                    )
                    SettingsRow(
                        "Contacts (Call/WA by name)",
                        if (contactsGranted) "GRANTED" else "NOT GRANTED",
                        if (contactsGranted) VictorEmerald else VictorRose
                    )
                    SettingsRow(
                        "Camera / Flashlight",
                        if (cameraGranted) "GRANTED" else "NOT GRANTED",
                        if (cameraGranted) VictorEmerald else VictorRose
                    )
                    SettingsRow(
                        "SMS Read Inbox",
                        if (smsGranted) "GRANTED" else "NOT GRANTED",
                        if (smsGranted) VictorEmerald else VictorRose
                    )
                    OutlinedButton(
                        onClick = {
                            runtimePermLauncher.launch(
                                arrayOf(
                                    android.Manifest.permission.READ_CONTACTS,
                                    android.Manifest.permission.CAMERA,
                                    android.Manifest.permission.READ_SMS
                                )
                            )
                        },
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("REQUEST CONTACTS / CAMERA / SMS", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                    }

                    HorizontalDivider(color = VictorBorder.copy(alpha = 0.5f))

                    SettingsRow(
                        "Notification Listener",
                        if (notifListenerGranted) "ENABLED" else "DISABLED",
                        if (notifListenerGranted) VictorEmerald else androidx.compose.ui.graphics.Color(0xFFF59E0B)
                    )
                    SettingsRow(
                        "Do Not Disturb (DND)",
                        if (dndGranted) "ENABLED" else "DISABLED",
                        if (dndGranted) VictorEmerald else androidx.compose.ui.graphics.Color(0xFFF59E0B)
                    )
                    SettingsRow(
                        "Write System Settings (Brightness)",
                        if (writeSettingsGranted) "ENABLED" else "DISABLED",
                        if (writeSettingsGranted) VictorEmerald else androidx.compose.ui.graphics.Color(0xFFF59E0B)
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = {
                                context.startActivity(
                                    android.content.Intent(android.provider.Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                                )
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("NOTIF ACCESS", fontSize = 9.sp, fontFamily = FontFamily.Monospace)
                        }
                        OutlinedButton(
                            onClick = {
                                context.startActivity(
                                    android.content.Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                                )
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("DND ACCESS", fontSize = 9.sp, fontFamily = FontFamily.Monospace)
                        }
                        OutlinedButton(
                            onClick = {
                                context.startActivity(
                                    android.content.Intent(
                                        android.provider.Settings.ACTION_MANAGE_WRITE_SETTINGS,
                                        android.net.Uri.parse("package:${context.packageName}")
                                    )
                                )
                            },
                            colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorCyan),
                            modifier = Modifier.weight(1f)
                        ) {
                            Text("BRIGHTNESS", fontSize = 9.sp, fontFamily = FontFamily.Monospace)
                        }
                    }

                    HorizontalDivider(color = VictorBorder.copy(alpha = 0.5f))

                    SettingsRow(
                        "Google (Gmail / Calendar / Drive)",
                        "CONFIGURE ON WEB",
                        androidx.compose.ui.graphics.Color(0xFFF59E0B)
                    )
                    Text(
                        "Requires your Google OAuth Client ID & consent on the Victor web backend. Opens /settings in browser.",
                        fontSize = 10.sp,
                        color = VictorTextSecondary
                    )
                    OutlinedButton(
                        onClick = {
                            val webUrl = VicConfig.defaultWebApiUrl.trimEnd('/') + "/settings"
                            context.startActivity(
                                android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(webUrl))
                            )
                        },
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = VictorPurple),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text("OPEN WEB SETTINGS / INTEGRATIONS", fontSize = 10.sp, fontFamily = FontFamily.Monospace)
                    }
                }
            }

            // Sign Out Button
            Button(
                onClick = {
                    authViewModel.signOut()
                    onSignedOut()
                },
                colors = ButtonDefaults.buttonColors(
                    containerColor = VictorRose.copy(alpha = 0.2f),
                    contentColor = VictorRose
                ),
                shape = RoundedCornerShape(10.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorRose.copy(alpha = 0.5f)),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
            ) {
                Icon(Icons.AutoMirrored.Filled.ExitToApp, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(modifier = Modifier.width(8.dp))
                Text(
                    text = "DE-AUTHORIZE TERMINAL (SIGN OUT)",
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Bold,
                    fontSize = 12.sp
                )
            }
        }
    }
}

@Composable
fun SettingsRow(
    label: String,
    value: String,
    statusColor: androidx.compose.ui.graphics.Color = VictorTextPrimary
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, fontSize = 12.sp, color = VictorTextSecondary)
        Text(value, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, fontFamily = FontFamily.Monospace, color = statusColor)
    }
}
