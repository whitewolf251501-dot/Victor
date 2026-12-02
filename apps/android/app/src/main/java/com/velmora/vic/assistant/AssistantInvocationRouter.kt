package com.velmora.vic.assistant

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import com.velmora.vic.MainActivity
import com.velmora.vic.core.VicSessionManager
import com.velmora.vic.core.VicSupabase
import com.velmora.vic.overlay.VictorOverlayService
import io.github.jan.supabase.gotrue.auth

enum class AssistantInvocationTarget {
    REQUIRE_AUTH,
    WAKE_OVERLAY_HUD,
    OPEN_IN_APP_ASSISTANT
}

object AssistantInvocationRouter {

    const val EXTRA_ROUTE = "victor_route"
    const val EXTRA_ASSISTANT_TRIGGER = "victor_assistant_trigger"
    const val EXTRA_ASSIST_QUERY = "victor_assist_query"
    const val EXTRA_ASSIST_PACKAGE = "victor_assist_package"

    fun decideInvocationTarget(
        isAuthenticated: Boolean,
        hasOverlayPermission: Boolean
    ): AssistantInvocationTarget {
        if (!isAuthenticated) return AssistantInvocationTarget.REQUIRE_AUTH
        return if (hasOverlayPermission) {
            AssistantInvocationTarget.WAKE_OVERLAY_HUD
        } else {
            AssistantInvocationTarget.OPEN_IN_APP_ASSISTANT
        }
    }

    fun isAuthenticatedFast(context: Context): Boolean {
        val hasSupabaseSession = try {
            VicSupabase.get().auth.currentSessionOrNull() != null
        } catch (_: Exception) {
            false
        }
        if (hasSupabaseSession) return true
        return VicSessionManager.hasCachedAccessToken(context)
    }

    fun invokeAssistant(
        context: Context,
        assistQuery: String? = null,
        assistPackage: String? = null,
        fromKeyguard: Boolean = false
    ): AssistantInvocationTarget {
        val isAuthenticated = isAuthenticatedFast(context)
        val hasOverlay = Settings.canDrawOverlays(context)
        val target = decideInvocationTarget(isAuthenticated, hasOverlay)

        when (target) {
            AssistantInvocationTarget.REQUIRE_AUTH -> {
                launchMainActivity(
                    context = context,
                    route = "login",
                    assistantTrigger = true,
                    assistQuery = assistQuery,
                    assistPackage = assistPackage
                )
            }

            AssistantInvocationTarget.WAKE_OVERLAY_HUD -> {
                val woken = wakeLivingCompanion(
                    context = context,
                    assistQuery = assistQuery,
                    assistPackage = assistPackage,
                    fromKeyguard = fromKeyguard
                )
                if (!woken) {
                    launchMainActivity(
                        context = context,
                        route = "chat",
                        assistantTrigger = true,
                        assistQuery = assistQuery,
                        assistPackage = assistPackage
                    )
                }
            }

            AssistantInvocationTarget.OPEN_IN_APP_ASSISTANT -> {
                launchMainActivity(
                    context = context,
                    route = "chat",
                    assistantTrigger = true,
                    assistQuery = assistQuery,
                    assistPackage = assistPackage
                )
            }
        }

        return target
    }

    fun wakeLivingCompanion(
        context: Context,
        assistQuery: String? = null,
        assistPackage: String? = null,
        fromKeyguard: Boolean = false
    ): Boolean {
        if (!Settings.canDrawOverlays(context)) return false
        val overlayIntent = Intent(context, VictorOverlayService::class.java).apply {
            action = VictorOverlayService.ACTION_ACTIVATE_ASSISTANT_HUD
            if (!assistQuery.isNullOrBlank()) putExtra(EXTRA_ASSIST_QUERY, assistQuery)
            if (!assistPackage.isNullOrBlank()) putExtra(EXTRA_ASSIST_PACKAGE, assistPackage)
            putExtra("from_keyguard", fromKeyguard)
        }
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(overlayIntent)
            } else {
                context.startService(overlayIntent)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    fun launchMainActivity(
        context: Context,
        route: String,
        assistantTrigger: Boolean,
        assistQuery: String? = null,
        assistPackage: String? = null
    ) {
        val intent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(EXTRA_ROUTE, route)
            putExtra(EXTRA_ASSISTANT_TRIGGER, assistantTrigger)
            if (!assistQuery.isNullOrBlank()) putExtra(EXTRA_ASSIST_QUERY, assistQuery)
            if (!assistPackage.isNullOrBlank()) putExtra(EXTRA_ASSIST_PACKAGE, assistPackage)
        }
        context.startActivity(intent)
    }

    fun extractAssistBundleArgs(args: Bundle?): Pair<String?, String?> {
        if (args == null) return null to null
        val query = args.getString(EXTRA_ASSIST_QUERY)
            ?: args.getString(Intent.EXTRA_TEXT)
            ?: args.getString("query")
        val pkg = args.getString(EXTRA_ASSIST_PACKAGE)
            ?: args.getString("android.intent.extra.ASSIST_PACKAGE")
        return query to pkg
    }
}
