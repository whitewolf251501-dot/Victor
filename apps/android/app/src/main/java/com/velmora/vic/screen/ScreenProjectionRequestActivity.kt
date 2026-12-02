package com.velmora.vic.screen

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Bundle

/**
 * Translucent Activity prompting the user via official MediaProjectionManager dialog
 * before launching ScreenProjectionForegroundService for a single-shot frame capture.
 */
class ScreenProjectionRequestActivity : Activity() {

    companion object {
        private const val REQ_CODE_CAPTURE = 7102

        fun launch(context: Context) {
            val intent = Intent(context, ScreenProjectionRequestActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val projectionManager = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
        @Suppress("DEPRECATION")
        startActivityForResult(projectionManager.createScreenCaptureIntent(), REQ_CODE_CAPTURE)
    }

    @Deprecated("Required for standard Activity result compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_CODE_CAPTURE && resultCode == RESULT_OK && data != null) {
            ScreenProjectionForegroundService.startOneShotCapture(this, resultCode, data)
        }
        finish()
    }
}
