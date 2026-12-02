package com.velmora.vic.navigation

import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavHostController
import androidx.navigation.compose.*
import com.velmora.vic.auth.AuthViewModel
import com.velmora.vic.auth.LoginScreen
import com.velmora.vic.chat.ChatScreen
import com.velmora.vic.chat.ChatViewModel
import com.velmora.vic.deck.ControlDeckScreen
import com.velmora.vic.memories.MemoriesScreen
import com.velmora.vic.memories.MemoriesViewModel
import com.velmora.vic.overlay.VictorOverlayService
import com.velmora.vic.setup.OnboardingPrefs
import com.velmora.vic.setup.OnboardingScreen
import com.velmora.vic.settings.SettingsScreen
import com.velmora.vic.ui.theme.*

sealed class Screen(val route: String, val title: String, val icon: ImageVector) {
    object Deck : Screen("deck", "CONTROL DECK", Icons.Default.Dashboard)
    object Chat : Screen("chat", "DIRECTIVE", Icons.AutoMirrored.Filled.Chat)
    object Memories : Screen("memories", "MEMORY", Icons.Default.Memory)
    object Settings : Screen("settings", "SETTINGS", Icons.Default.Settings)
}

@Composable
fun VicNavGraph(
    navController: NavHostController = rememberNavController(),
    authViewModel: AuthViewModel = viewModel(),
    chatViewModel: ChatViewModel = viewModel(),
    memoriesViewModel: MemoriesViewModel = viewModel(),
    requestedRoute: String? = null,
    initialAssistQuery: String? = null,
    onConsumeLaunchIntent: () -> Unit = {}
) {
    val context = LocalContext.current
    val authState by authViewModel.uiState.collectAsState()
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route

    var onboardingChecked by remember { mutableStateOf(false) }
    var onboardingCompleted by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        onboardingCompleted = OnboardingPrefs.isOnboardingCompleted(context)
        onboardingChecked = true
    }

    LaunchedEffect(authState.isAuthenticated) {
        if (authState.isAuthenticated) {
            if (!com.velmora.vic.settings.ModelConfigManager.isGroqSyncedToBackend(context)) {
                val localGroq = com.velmora.vic.settings.ModelConfigManager.getGroqApiKey(context)
                if (localGroq.isNotBlank()) {
                    com.velmora.vic.chat.ChatRepository(context).syncGroqKeyToBackend(localGroq, "openai/gpt-oss-120b")
                }
            }
            chatViewModel.initializeConversation()
            memoriesViewModel.loadMemories()
        }
    }

    // Handle warm launch route/assist query when authenticated
    LaunchedEffect(authState.isAuthChecked, authState.isAuthenticated, onboardingChecked, requestedRoute, initialAssistQuery) {
        if (!authState.isAuthChecked || !onboardingChecked) return@LaunchedEffect

        if (!authState.isAuthenticated) {
            if (currentRoute != null && currentRoute != "login") {
                navController.navigate("login") {
                    popUpTo(0) { inclusive = true }
                }
            }
            return@LaunchedEffect
        }

        if (!initialAssistQuery.isNullOrBlank()) {
            chatViewModel.sendMessage(initialAssistQuery)
        }

        if (!requestedRoute.isNullOrBlank()) {
            val target = if (requestedRoute == "login" && authState.isAuthenticated) {
                if (onboardingCompleted) Screen.Chat.route else "onboarding"
            } else {
                requestedRoute
            }
            if (currentRoute != target) {
                navController.navigate(target) {
                    launchSingleTop = true
                }
            }
            onConsumeLaunchIntent()
        }
    }

    if (!authState.isAuthChecked || !onboardingChecked) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(VictorBackground),
            contentAlignment = Alignment.Center
        ) {
            CircularProgressIndicator(color = VictorCyan)
        }
        return
    }

    val startDestination = when {
        !authState.isAuthenticated -> "login"
        !onboardingCompleted -> "onboarding"
        else -> Screen.Chat.route
    }

    val bottomNavItems = listOf(
        Screen.Chat,
        Screen.Memories,
        Screen.Deck,
        Screen.Settings
    )

    Scaffold(
        containerColor = VictorBackground,
        bottomBar = {
            if (authState.isAuthenticated && currentRoute in bottomNavItems.map { it.route }) {
                NavigationBar(
                    containerColor = VictorSurface,
                    modifier = Modifier.border(1.dp, VictorBorder)
                ) {
                    bottomNavItems.forEach { screen ->
                        val isSelected = currentRoute == screen.route
                        NavigationBarItem(
                            icon = {
                                Icon(
                                    imageVector = screen.icon,
                                    contentDescription = screen.title,
                                    modifier = Modifier.size(20.dp)
                                )
                            },
                            label = {
                                Text(
                                    text = screen.title,
                                    fontFamily = FontFamily.Monospace,
                                    fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                                    fontSize = 9.sp
                                )
                            },
                            selected = isSelected,
                            colors = NavigationBarItemDefaults.colors(
                                selectedIconColor = VictorCyan,
                                selectedTextColor = VictorCyan,
                                unselectedIconColor = VictorTextTertiary,
                                unselectedTextColor = VictorTextTertiary,
                                indicatorColor = VictorCyan.copy(alpha = 0.15f)
                            ),
                            onClick = {
                                if (currentRoute != screen.route) {
                                    navController.navigate(screen.route) {
                                        popUpTo(navController.graph.findStartDestination().id) {
                                            saveState = true
                                        }
                                        launchSingleTop = true
                                        restoreState = true
                                    }
                                }
                            }
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        NavHost(
            navController = navController,
            startDestination = startDestination,
            modifier = Modifier.padding(innerPadding)
        ) {
            composable("login") {
                LoginScreen(
                    viewModel = authViewModel,
                    onLoginSuccess = {
                        val dest = if (onboardingCompleted) Screen.Chat.route else "onboarding"
                        if (onboardingCompleted && Settings.canDrawOverlays(context)) {
                            val overlayIntent = Intent(context, VictorOverlayService::class.java).apply {
                                action = VictorOverlayService.ACTION_START
                            }
                            try {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                    context.startForegroundService(overlayIntent)
                                } else {
                                    context.startService(overlayIntent)
                                }
                            } catch (_: Exception) {}
                        }
                        navController.navigate(dest) {
                            popUpTo("login") { inclusive = true }
                        }
                    }
                )
            }

            composable("onboarding") {
                OnboardingScreen(
                    onOnboardingComplete = {
                        onboardingCompleted = true
                        navController.navigate(Screen.Chat.route) {
                            popUpTo("onboarding") { inclusive = true }
                        }
                    }
                )
            }

            composable(Screen.Deck.route) {
                ControlDeckScreen(
                    onNavigateToChat = { navController.navigate(Screen.Chat.route) },
                    onNavigateToMemories = { navController.navigate(Screen.Memories.route) },
                    onNavigateToSettings = { navController.navigate(Screen.Settings.route) }
                )
            }

            composable(Screen.Chat.route) {
                ChatScreen(viewModel = chatViewModel)
            }

            composable(Screen.Memories.route) {
                MemoriesScreen(viewModel = memoriesViewModel)
            }

            composable(Screen.Settings.route) {
                SettingsScreen(
                    authViewModel = authViewModel,
                    onSignedOut = {
                        navController.navigate("login") {
                            popUpTo(0) { inclusive = true }
                        }
                    },
                    onOpenOnboarding = {
                        navController.navigate("onboarding")
                    }
                )
            }
        }
    }
}
