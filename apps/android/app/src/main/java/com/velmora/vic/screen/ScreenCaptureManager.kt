package com.velmora.vic.screen

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.util.DisplayMetrics
import android.view.WindowManager
import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeoutException

class ScreenCaptureManager(private val context: Context) {

    private val windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
    private val projectionManager = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
    private val handler = Handler(Looper.getMainLooper())

    companion object {
        var mediaProjection: MediaProjection? = null
        var resultCode: Int = 0
        var resultData: Intent? = null

        fun hasPermission(): Boolean {
            return mediaProjection != null || (resultCode != 0 && resultData != null)
        }

        fun setProjectionResult(code: Int, data: Intent) {
            resultCode = code
            resultData = data
        }

        fun clear() {
            try {
                mediaProjection?.stop()
            } catch (_: Exception) {}
            mediaProjection = null
            resultCode = 0
            resultData = null
        }
    }

    fun getOrCreateMediaProjection(): MediaProjection? {
        if (mediaProjection != null) return mediaProjection
        val data = resultData
        if (resultCode != 0 && data != null) {
            try {
                val mp = projectionManager.getMediaProjection(resultCode, data)
                mediaProjection = mp
                return mp
            } catch (e: Exception) {
                return null
            }
        }
        return null
    }

    fun captureScreen(
        onSuccess: (base64Image: String) -> Unit,
        onError: (String) -> Unit
    ) {
        val mp = getOrCreateMediaProjection()
        if (mp == null) {
            onError("MediaProjection permission not granted")
            return
        }
        captureWithProjection(mp, onSuccess, onError)
    }

    fun captureWithProjection(
        projection: MediaProjection,
        onSuccess: (base64Image: String) -> Unit,
        onError: (String) -> Unit
    ) {
        try {
            val metrics = DisplayMetrics()
            @Suppress("DEPRECATION")
            windowManager.defaultDisplay.getRealMetrics(metrics)
            val width = metrics.widthPixels
            val height = metrics.heightPixels
            val density = metrics.densityDpi

            val imageReader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            var virtualDisplay: VirtualDisplay? = null
            var captured = false

            imageReader.setOnImageAvailableListener({ reader ->
                if (captured) return@setOnImageAvailableListener
                captured = true

                var image: Image? = null
                try {
                    image = reader.acquireLatestImage()
                    if (image != null) {
                        val planes = image.planes
                        val buffer = planes[0].buffer
                        val pixelStride = planes[0].pixelStride
                        val rowStride = planes[0].rowStride
                        val rowPadding = rowStride - pixelStride * width

                        val rawBitmap = Bitmap.createBitmap(
                            width + rowPadding / pixelStride,
                            height,
                            Bitmap.Config.ARGB_8888
                        )
                        rawBitmap.copyPixelsFromBuffer(buffer)

                        val finalBitmap = if (rowPadding == 0) {
                            rawBitmap
                        } else {
                            val cropped = Bitmap.createBitmap(rawBitmap, 0, 0, width, height)
                            rawBitmap.recycle()
                            cropped
                        }

                        // Scale down to max 1280px on long edge for optimal transmission to Gemini
                        val scaledBitmap = scaleBitmapIfNeeded(finalBitmap, 1280)
                        if (scaledBitmap != finalBitmap) {
                            finalBitmap.recycle()
                        }

                        val base64 = bitmapToBase64(scaledBitmap)
                        scaledBitmap.recycle()

                        handler.post {
                            cleanup(imageReader, virtualDisplay)
                            onSuccess(base64)
                        }
                    } else {
                        handler.post {
                            cleanup(imageReader, virtualDisplay)
                            onError("No image acquired from reader")
                        }
                    }
                } catch (e: Exception) {
                    handler.post {
                        cleanup(imageReader, virtualDisplay)
                        onError(e.message ?: "Screen capture processing failed")
                    }
                } finally {
                    image?.close()
                }
            }, handler)

            virtualDisplay = projection.createVirtualDisplay(
                "VicScreenCapture",
                width,
                height,
                density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                imageReader.surface,
                null,
                handler
            )

            // Safety timeout after 3.5 seconds
            handler.postDelayed({
                if (!captured) {
                    captured = true
                    cleanup(imageReader, virtualDisplay)
                    onError("Screen capture timed out")
                }
            }, 3500)

        } catch (e: Exception) {
            onError(e.message ?: "Failed to initialize screen capture")
        }
    }

    fun bitmapToBase64(bitmap: Bitmap, quality: Int = 85): String {
        val outputStream = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, quality, outputStream)
        val byteArray = outputStream.toByteArray()
        return Base64.encodeToString(byteArray, Base64.NO_WRAP)
    }

    private fun scaleBitmapIfNeeded(bitmap: Bitmap, maxDimension: Int): Bitmap {
        val width = bitmap.width
        val height = bitmap.height
        val maxCurrent = Math.max(width, height)
        if (maxCurrent <= maxDimension) return bitmap

        val scale = maxDimension.toFloat() / maxCurrent
        val newWidth = (width * scale).toInt()
        val newHeight = (height * scale).toInt()
        return Bitmap.createScaledBitmap(bitmap, newWidth, newHeight, true)
    }

    private fun cleanup(imageReader: ImageReader?, virtualDisplay: VirtualDisplay?) {
        try {
            virtualDisplay?.release()
        } catch (_: Exception) {}
        try {
            imageReader?.close()
        } catch (_: Exception) {}
    }
}
