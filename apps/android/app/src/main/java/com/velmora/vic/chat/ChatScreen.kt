package com.velmora.vic.chat

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.ScreenshotMonitor
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.velmora.vic.core.NetworkMonitor
import com.velmora.vic.core.VictorContextStore
import com.velmora.vic.screen.ScreenProjectionForegroundService
import com.velmora.vic.screen.ScreenProjectionRequestActivity
import com.velmora.vic.ui.theme.*
import com.velmora.vic.voice.VoiceInputManager
import com.velmora.vic.voice.VoiceInputState
import com.velmora.vic.voice.VoiceOutputManager
import com.velmora.vic.voice.VoicePipelineState
import com.velmora.vic.voice.VoiceSessionCoordinator
import kotlinx.coroutines.launch

@Composable
fun ChatScreen(
    viewModel: ChatViewModel,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()
    val listState = rememberLazyListState()
    val coroutineScope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }

    val voiceInputManager = remember { VoiceInputManager(context) }
    val networkMonitor = remember { NetworkMonitor(context) }
    val isOnline by networkMonitor.isOnline.collectAsState()
    val voiceState by voiceInputManager.state.collectAsState()
    val voiceTranscript by voiceInputManager.transcript.collectAsState()
    val voiceError by voiceInputManager.error.collectAsState()
    val coordinatorSnapshot by VoiceSessionCoordinator.snapshot.collectAsState()
    val isSpeaking by VoiceOutputManager.isSpeaking.collectAsState()

    var inputText by remember { mutableStateOf("") }
    var screenAttached by remember { mutableStateOf(VictorContextStore.hasPendingScreenshot()) }

    DisposableEffect(context) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(ctx: Context?, intent: Intent?) {
                screenAttached = VictorContextStore.hasPendingScreenshot()
            }
        }
        val filter = IntentFilter(ScreenProjectionForegroundService.ACTION_CAPTURE_COMPLETE)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            context.registerReceiver(receiver, filter)
        }
        onDispose {
            try { context.unregisterReceiver(receiver) } catch (_: Exception) {}
        }
    }

    // Permission launcher for microphone
    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted ->
        if (isGranted) {
            voiceInputManager.startListening(
                source = "chat_voice",
                onPermissionNeeded = {},
                onAutoSubmit = { transcript ->
                    inputText = ""
                    viewModel.sendMessage(transcript)
                }
            )
        } else {
            coroutineScope.launch {
                snackbarHostState.showSnackbar("Microphone permission needed for voice")
            }
        }
    }

    // Keep inputText updated with live voice transcript
    LaunchedEffect(voiceTranscript) {
        if (voiceState == VoiceInputState.LISTENING && voiceTranscript.isNotBlank()) {
            inputText = voiceTranscript
        }
    }

    // Handle voice errors
    LaunchedEffect(voiceError) {
        voiceError?.let { err ->
            snackbarHostState.showSnackbar(err)
        }
    }

    // Auto-scroll to bottom when messages update
    LaunchedEffect(uiState.messages.size, uiState.isThinking) {
        if (uiState.messages.isNotEmpty()) {
            listState.animateScrollToItem(uiState.messages.size - 1)
        }
    }

    DisposableEffect(Unit) {
        VoiceSessionCoordinator.onContinueConversationRequested = {
            voiceInputManager.startListening(
                source = "chat_voice_loop",
                onPermissionNeeded = {
                    permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                },
                onAutoSubmit = { transcript ->
                    inputText = ""
                    viewModel.sendMessage(transcript)
                }
            )
        }
        onDispose {
            VoiceSessionCoordinator.onContinueConversationRequested = null
            VoiceSessionCoordinator.setHandsFreeMode(false)
            voiceInputManager.stopListening()
            VoiceOutputManager.stop()
        }
    }

    Scaffold(
        modifier = modifier
            .fillMaxSize()
            .imePadding(),
        containerColor = VictorBackground,
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            // Wolf Avatar Status Header
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = VictorBackground,
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                var enable3d by remember { mutableStateOf(true) }
                WolfCompanion3DView(
                    isThinking = uiState.isThinking,
                    isListening = voiceState == VoiceInputState.LISTENING,
                    enable3D = enable3d,
                    onToggle3D = { enable3d = !enable3d },
                    modifier = Modifier.padding(vertical = 8.dp)
                )
            }

            // Offline Network Banner
            AnimatedVisibility(visible = !isOnline) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    color = VictorRose.copy(alpha = 0.15f),
                    shape = RoundedCornerShape(8.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, VictorRose.copy(alpha = 0.5f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .background(VictorRose, CircleShape)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "NETWORK DISCONNECTED • DIRECTIVES QUEUED LOCALLY",
                            fontFamily = FontFamily.Monospace,
                            fontWeight = FontWeight.Bold,
                            fontSize = 11.sp,
                            color = VictorRose
                        )
                    }
                }
            }

            // Pending L3 Approval Banner (Explicit User Authorization Gate)
            AnimatedVisibility(visible = uiState.activeApprovalToken != null) {
                val amberAccent = Color(0xFFF59E0B)
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    color = amberAccent.copy(alpha = 0.14f),
                    shape = RoundedCornerShape(10.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, amberAccent.copy(alpha = 0.6f))
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(
                            text = "AUTHORIZATION REQUIRED: ${uiState.pendingAction?.actionName ?: "Consequential Action"}",
                            color = amberAccent,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = FontFamily.Monospace
                        )
                        val targetLabel = uiState.pendingAction?.params?.entries?.joinToString(", ") { "${it.key}=${it.value}" }
                        if (!targetLabel.isNullOrBlank()) {
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = targetLabel,
                                color = VictorTextPrimary,
                                fontSize = 12.sp
                            )
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Button(
                                onClick = { viewModel.approvePendingAction() },
                                enabled = !uiState.isThinking,
                                colors = ButtonDefaults.buttonColors(containerColor = VictorEmerald, contentColor = Color.Black),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                            ) {
                                Text("APPROVE", fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                            }
                            OutlinedButton(
                                onClick = { viewModel.denyPendingAction() },
                                enabled = !uiState.isThinking,
                                border = androidx.compose.foundation.BorderStroke(1.dp, VictorRose),
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                            ) {
                                Text("DENY", color = VictorRose, fontSize = 11.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                            }
                        }
                    }
                }
            }

            // Verified Device Execution Outcome Banner
            AnimatedVisibility(visible = uiState.lastExecutionSummary != null && uiState.error == null) {
                uiState.lastExecutionSummary?.let { summary ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 4.dp),
                        color = VictorEmerald.copy(alpha = 0.12f),
                        shape = RoundedCornerShape(8.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, VictorEmerald.copy(alpha = 0.5f))
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = summary,
                                color = VictorEmerald,
                                fontSize = 12.sp,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(onClick = { viewModel.clearExecutionSummary() }) {
                                Text("OK", color = VictorEmerald, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            // Error Message Banner (if present)
            AnimatedVisibility(visible = uiState.error != null) {
                uiState.error?.let { err ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 6.dp),
                        color = VictorRose.copy(alpha = 0.15f),
                        shape = RoundedCornerShape(8.dp),
                        border = androidx.compose.foundation.BorderStroke(1.dp, VictorRose.copy(alpha = 0.5f))
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = err,
                                color = VictorRose,
                                fontSize = 12.sp,
                                modifier = Modifier.weight(1f)
                            )
                            TextButton(onClick = { viewModel.clearError() }) {
                                Text("Dismiss", color = VictorRose, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }

            // Messages Stream
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
            ) {
                if (uiState.messages.isEmpty() && !uiState.isThinking) {
                    Box(
                        modifier = Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "Victor Noctis standing by.\nTransmit a directive or question via text or voice.",
                            color = VictorTextTertiary,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 13.sp,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                            lineHeight = 20.sp
                        )
                    }
                } else {
                    LazyColumn(
                        state = listState,
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(horizontal = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                        contentPadding = PaddingValues(vertical = 16.dp)
                    ) {
                        items(uiState.messages, key = { it.id }) { msg ->
                            val isUser = msg.role == "user"
                            MessageBubble(
                                message = msg,
                                isUser = isUser
                            )
                        }

                        if (uiState.isThinking) {
                            item {
                                ThinkingBubble()
                            }
                        }
                    }
                }
            }

            // Voice Pipeline Status, 2-Way Loop & Latency HUD
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = VictorSurfaceVariant.copy(alpha = 0.7f)
            ) {
                val stageLabel = when {
                    voiceState == VoiceInputState.PROCESSING -> "PROCESSING"
                    coordinatorSnapshot.pipelineState == VoicePipelineState.LISTENING || voiceState == VoiceInputState.LISTENING -> "LISTENING"
                    coordinatorSnapshot.pipelineState == VoicePipelineState.THINKING || uiState.isThinking -> "THINKING"
                    coordinatorSnapshot.pipelineState == VoicePipelineState.SPEAKING || isSpeaking -> "SPEAKING"
                    coordinatorSnapshot.pipelineState == VoicePipelineState.INTERRUPTED -> "INTERRUPTED"
                    coordinatorSnapshot.pipelineState == VoicePipelineState.ERROR || voiceState == VoiceInputState.ERROR -> "ERROR"
                    else -> "VOICE READY"
                }
                val lat = coordinatorSnapshot.latency
                val latencySummary = listOfNotNull(
                    lat.sttMs?.let { "STT ${it}ms" },
                    lat.chatFirstTokenMs?.let { "LLM ${it}ms" },
                    lat.ttsStartMs?.let { "TTS ${it}ms" }
                ).joinToString(" · ")

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = stageLabel,
                            color = if (stageLabel == "ERROR") VictorRose else VictorCyan,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                        if (latencySummary.isNotBlank()) {
                            Text(
                                text = latencySummary,
                                color = VictorTextTertiary,
                                fontFamily = FontFamily.Monospace,
                                fontSize = 10.sp
                            )
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        if (isSpeaking || coordinatorSnapshot.pipelineState == VoicePipelineState.SPEAKING) {
                            OutlinedButton(
                                onClick = { VoiceSessionCoordinator.interruptSpeech() },
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                                modifier = Modifier.height(28.dp)
                            ) {
                                Text("Interrupt", fontSize = 11.sp, color = VictorRose)
                            }
                        }
                        OutlinedButton(
                            onClick = {
                                val next = !coordinatorSnapshot.handsFreeMode
                                VoiceSessionCoordinator.setHandsFreeMode(next)
                                if (next && voiceState != VoiceInputState.LISTENING) {
                                    voiceInputManager.startListening(
                                        source = "chat_voice_loop",
                                        onPermissionNeeded = {
                                            permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                        },
                                        onAutoSubmit = { transcript ->
                                            inputText = ""
                                            viewModel.sendMessage(transcript)
                                        }
                                    )
                                } else if (!next) {
                                    voiceInputManager.stopListening()
                                    VoiceOutputManager.stop()
                                }
                            },
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 2.dp),
                            modifier = Modifier.height(28.dp)
                        ) {
                            Text(
                                text = if (coordinatorSnapshot.handsFreeMode) "2-Way: ON" else "2-Way: OFF",
                                fontSize = 11.sp,
                                color = if (coordinatorSnapshot.handsFreeMode) VictorCyan else VictorTextSecondary
                            )
                        }
                    }
                }
            }

            // Bottom Input HUD Bar
            Surface(
                modifier = Modifier.fillMaxWidth(),
                color = VictorSurface,
                border = androidx.compose.foundation.BorderStroke(1.dp, VictorBorder)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    // Inspect Screen (authorized one-shot screenshot) button
                    IconButton(
                        onClick = { ScreenProjectionRequestActivity.launch(context) },
                        modifier = Modifier
                            .size(42.dp)
                            .clip(CircleShape)
                            .background(if (screenAttached) VictorCyan.copy(alpha = 0.22f) else VictorSurfaceVariant)
                            .border(
                                1.dp,
                                if (screenAttached) VictorCyan else VictorBorder,
                                CircleShape
                            )
                    ) {
                        Icon(
                            imageVector = Icons.Default.ScreenshotMonitor,
                            contentDescription = "Capture Screen for Vision",
                            tint = if (screenAttached) VictorCyan else VictorTextSecondary,
                            modifier = Modifier.size(20.dp)
                        )
                    }

                    // Voice mic button
                    IconButton(
                        onClick = {
                            if (voiceState == VoiceInputState.LISTENING) {
                                voiceInputManager.stopListening()
                            } else {
                                VoiceOutputManager.stop()
                                voiceInputManager.startListening(
                                    source = "chat_voice",
                                    onPermissionNeeded = {
                                        permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                                    },
                                    onAutoSubmit = { transcript ->
                                        inputText = ""
                                        viewModel.sendMessage(transcript)
                                    }
                                )
                            }
                        },
                        modifier = Modifier
                            .size(42.dp)
                            .clip(CircleShape)
                            .background(
                                if (voiceState == VoiceInputState.LISTENING) VictorCyan else VictorSurfaceVariant
                            )
                            .border(
                                1.dp,
                                if (voiceState == VoiceInputState.LISTENING) VictorCyan else VictorBorder,
                                CircleShape
                            )
                    ) {
                        Icon(
                            imageVector = Icons.Default.Mic,
                            contentDescription = "Voice Directive",
                            tint = if (voiceState == VoiceInputState.LISTENING) Color.Black else VictorTextSecondary,
                            modifier = Modifier.size(20.dp)
                        )
                    }

                    // Text Input
                    OutlinedTextField(
                        value = inputText,
                        onValueChange = {
                            VoiceOutputManager.stop()
                            inputText = it
                        },
                        placeholder = {
                            Text(
                                if (voiceState == VoiceInputState.LISTENING) "Listening..." else "Directive or inquiry...",
                                color = VictorTextTertiary,
                                fontSize = 14.sp
                            )
                        },
                        singleLine = false,
                        maxLines = 4,
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(20.dp)),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = VictorCyan,
                            unfocusedBorderColor = VictorBorder,
                            focusedTextColor = VictorTextPrimary,
                            unfocusedTextColor = VictorTextPrimary,
                            cursorColor = VictorCyan
                        ),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                        keyboardActions = KeyboardActions(
                            onSend = {
                                if (inputText.isNotBlank() && !uiState.isThinking) {
                                    val text = inputText
                                    inputText = ""
                                    viewModel.sendMessage(text)
                                }
                            }
                        ),
                        shape = RoundedCornerShape(20.dp)
                    )

                    // Send Button
                    IconButton(
                        onClick = {
                            if (inputText.isNotBlank() && !uiState.isThinking) {
                                val text = inputText
                                inputText = ""
                                viewModel.sendMessage(text)
                            }
                        },
                        enabled = inputText.isNotBlank() && !uiState.isThinking,
                        modifier = Modifier
                            .size(42.dp)
                            .clip(CircleShape)
                            .background(if (inputText.isNotBlank() && !uiState.isThinking) VictorCyan else VictorSurfaceVariant)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.Send,
                            contentDescription = "Send Directive",
                            tint = if (inputText.isNotBlank() && !uiState.isThinking) Color.Black else VictorTextTertiary,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun MessageBubble(
    message: MessageRecord,
    isUser: Boolean,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = if (isUser) Arrangement.End else Arrangement.Start
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 300.dp)
                .clip(
                    RoundedCornerShape(
                        topStart = 14.dp,
                        topEnd = 14.dp,
                        bottomStart = if (isUser) 14.dp else 2.dp,
                        bottomEnd = if (isUser) 2.dp else 14.dp
                    )
                )
                .background(if (isUser) VictorCyan.copy(alpha = 0.15f) else VictorSurfaceVariant)
                .border(
                    1.dp,
                    if (isUser) VictorCyan.copy(alpha = 0.5f) else VictorBorderBright,
                    RoundedCornerShape(
                        topStart = 14.dp,
                        topEnd = 14.dp,
                        bottomStart = if (isUser) 14.dp else 2.dp,
                        bottomEnd = if (isUser) 2.dp else 14.dp
                    )
                )
                .padding(12.dp)
        ) {
            Text(
                text = if (isUser) "OWNER" else "VICTOR NOCTIS",
                fontSize = 9.sp,
                fontWeight = FontWeight.Bold,
                fontFamily = FontFamily.Monospace,
                color = if (isUser) VictorCyan else VictorPurple,
                letterSpacing = 1.sp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = message.content,
                fontSize = 14.sp,
                color = VictorTextPrimary,
                lineHeight = 20.sp
            )
        }
    }
}

@Composable
fun ThinkingBubble() {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.Start
    ) {
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(12.dp))
                .background(VictorSurfaceVariant)
                .border(1.dp, VictorPurple.copy(alpha = 0.6f), RoundedCornerShape(12.dp))
                .padding(horizontal = 14.dp, vertical = 10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CircularProgressIndicator(
                    modifier = Modifier.size(14.dp),
                    strokeWidth = 2.dp,
                    color = VictorPurple
                )
                Text(
                    text = "Processing directive...",
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace,
                    color = VictorPurple
                )
            }
        }
    }
}
