package com.velmora.vic.overlay

import android.content.Context
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream

/**
 * Intercepts https://appassets.androidplatform.net/assets/... requests inside WebView
 * and serves bundled local APK assets with proper MIME types and CORS headers for offline 3D WebGL.
 */
class VictorLocalAssetClient(
    private val context: Context,
    private val onPageReady: () -> Unit,
    private val onRenderCrash: () -> Unit
) : WebViewClient() {

    companion object {
        const val ASSET_BASE_URL = "https://appassets.androidplatform.net/assets/"

        fun resolveMimeType(path: String): String {
            val lower = path.lowercase()
            return when {
                lower.endsWith(".html") -> "text/html"
                lower.endsWith(".js") || lower.endsWith(".mjs") -> "application/javascript"
                lower.endsWith(".css") -> "text/css"
                lower.endsWith(".glb") -> "model/gltf-binary"
                lower.endsWith(".gltf") -> "model/gltf+json"
                lower.endsWith(".json") -> "application/json"
                lower.endsWith(".png") -> "image/png"
                lower.endsWith(".svg") -> "image/svg+xml"
                else -> "application/octet-stream"
            }
        }
    }

    override fun shouldInterceptRequest(
        view: WebView?,
        request: WebResourceRequest?
    ): WebResourceResponse? {
        val url = request?.url?.toString() ?: return null
        if (!url.startsWith(ASSET_BASE_URL)) return null

        val relativePath = url.removePrefix(ASSET_BASE_URL).substringBefore("?").substringBefore("#")
        return try {
            val stream = context.assets.open(relativePath)
            val mime = resolveMimeType(relativePath)
            val headers = mapOf(
                "Access-Control-Allow-Origin" to "*",
                "Cache-Control" to "no-cache"
            )
            WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream)
        } catch (_: Exception) {
            WebResourceResponse(
                "text/plain",
                "UTF-8",
                404,
                "Not Found",
                emptyMap(),
                ByteArrayInputStream(ByteArray(0))
            )
        }
    }

    override fun onPageFinished(view: WebView?, url: String?) {
        super.onPageFinished(view, url)
        onPageReady()
    }

    override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
        onRenderCrash()
        return true
    }
}
