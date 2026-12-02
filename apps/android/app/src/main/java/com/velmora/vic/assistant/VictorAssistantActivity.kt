package com.velmora.vic.assistant

import android.app.Activity
import android.app.SearchManager
import android.content.Intent
import android.os.Bundle

/**
 * VictorAssistantActivity handles:
 * - android.intent.action.ASSIST
 * - android.intent.action.VOICE_COMMAND
 * Supports both cold start and warm invocation, routing cleanly through AssistantInvocationRouter
 * to wake the single Living Companion overlay (or auth/in-app fallback if needed).
 */
class VictorAssistantActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        dispatchAssistantIntent(intent)
        finish()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        dispatchAssistantIntent(intent)
        finish()
    }

    private fun dispatchAssistantIntent(incomingIntent: Intent?) {
        val query = incomingIntent?.getStringExtra(SearchManager.QUERY)
            ?: incomingIntent?.getStringExtra(Intent.EXTRA_TEXT)
            ?: incomingIntent?.getStringExtra(AssistantInvocationRouter.EXTRA_ASSIST_QUERY)
        val assistPkg = incomingIntent?.getStringExtra("android.intent.extra.ASSIST_PACKAGE")
            ?: incomingIntent?.getStringExtra(AssistantInvocationRouter.EXTRA_ASSIST_PACKAGE)

        AssistantInvocationRouter.invokeAssistant(
            context = applicationContext,
            assistQuery = query,
            assistPackage = assistPkg,
            fromKeyguard = false
        )
    }
}
