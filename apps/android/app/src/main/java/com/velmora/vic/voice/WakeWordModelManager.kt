package com.velmora.vic.voice

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.zip.ZipInputStream

sealed class WakeWordModelStatus {
    object NotInstalled : WakeWordModelStatus()
    data class Downloading(val progressPercent: Int) : WakeWordModelStatus()
    data class Ready(val modelPath: String) : WakeWordModelStatus()
    data class Error(val message: String) : WakeWordModelStatus()
}

/**
 * Manages the on-device Vosk acoustic model directory for offline "Hey Victor" detection.
 * Never claims wake-word readiness when the acoustic model is absent.
 */
object WakeWordModelManager {

    private const val MODEL_DIR_NAME = "vosk-model-hey-victor"
    private const val DEFAULT_MODEL_URL = "https://alphacephei.com/vosk/models/vosk-model-small-en-in-0.4.zip"

    private val _status = MutableStateFlow<WakeWordModelStatus>(WakeWordModelStatus.NotInstalled)
    val status: StateFlow<WakeWordModelStatus> = _status.asStateFlow()

    fun getModelDir(context: Context): File {
        return File(context.filesDir, MODEL_DIR_NAME)
    }

    fun isModelInstalled(context: Context): Boolean {
        val dir = getModelDir(context)
        if (!dir.exists() || !dir.isDirectory) return false
        val am = File(dir, "am/final.mdl")
        val conf = File(dir, "conf/mfcc.conf")
        return am.exists() && conf.exists()
    }

    fun refreshStatus(context: Context): WakeWordModelStatus {
        val current = _status.value
        if (current is WakeWordModelStatus.Downloading) return current
        val next = if (isModelInstalled(context)) {
            WakeWordModelStatus.Ready(getModelDir(context).absolutePath)
        } else {
            WakeWordModelStatus.NotInstalled
        }
        _status.value = next
        return next
    }

    suspend fun downloadAndInstallDefaultModel(context: Context): Result<String> = withContext(Dispatchers.IO) {
        val targetDir = getModelDir(context)
        val tempZip = File(context.cacheDir, "vosk_model_download.zip")
        val stagingDir = File(context.cacheDir, "vosk_model_staging")

        try {
            _status.value = WakeWordModelStatus.Downloading(0)
            stagingDir.deleteRecursively()
            stagingDir.mkdirs()

            val conn = (URL(DEFAULT_MODEL_URL).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15000
                readTimeout = 30000
                instanceFollowRedirects = true
            }
            if (conn.responseCode !in 200..299) {
                throw IllegalStateException("HTTP ${conn.responseCode} downloading Vosk model")
            }

            val totalBytes = conn.contentLengthLong.coerceAtLeast(1L)
            var downloaded = 0L

            conn.inputStream.use { input ->
                FileOutputStream(tempZip).use { output ->
                    val buf = ByteArray(16 * 1024)
                    var read: Int
                    while (input.read(buf).also { read = it } != -1) {
                        output.write(buf, 0, read)
                        downloaded += read
                        val pct = ((downloaded * 90) / totalBytes).toInt().coerceIn(1, 90)
                        _status.value = WakeWordModelStatus.Downloading(pct)
                    }
                }
            }

            _status.value = WakeWordModelStatus.Downloading(92)
            ZipInputStream(BufferedInputStream(tempZip.inputStream())).use { zis ->
                var entry = zis.nextEntry
                val canonicalStaging = stagingDir.canonicalPath
                while (entry != null) {
                    val outFile = File(stagingDir, entry.name)
                    if (!outFile.canonicalPath.startsWith(canonicalStaging + File.separator)) {
                        throw SecurityException("Zip slip detected in model archive")
                    }
                    if (entry.isDirectory) {
                        outFile.mkdirs()
                    } else {
                        outFile.parentFile?.mkdirs()
                        FileOutputStream(outFile).use { fos ->
                            zis.copyTo(fos)
                        }
                    }
                    zis.closeEntry()
                    entry = zis.nextEntry
                }
            }

            // Locate extracted root folder containing am/final.mdl
            val extractedRoot = stagingDir.listFiles()?.firstOrNull { child ->
                child.isDirectory && File(child, "am/final.mdl").exists()
            } ?: if (File(stagingDir, "am/final.mdl").exists()) stagingDir else null

            if (extractedRoot == null) {
                throw IllegalStateException("Downloaded archive missing Vosk acoustic model files")
            }

            targetDir.deleteRecursively()
            if (!extractedRoot.renameTo(targetDir)) {
                extractedRoot.copyRecursively(targetDir, overwrite = true)
            }

            if (!isModelInstalled(context)) {
                throw IllegalStateException("Installed Vosk model verification failed")
            }

            _status.value = WakeWordModelStatus.Ready(targetDir.absolutePath)
            Result.success(targetDir.absolutePath)
        } catch (e: Exception) {
            val msg = e.message ?: "Failed to install Vosk wake-word model"
            _status.value = WakeWordModelStatus.Error(msg)
            Result.failure(e)
        } finally {
            tempZip.delete()
            stagingDir.deleteRecursively()
        }
    }

    fun deleteModel(context: Context) {
        getModelDir(context).deleteRecursively()
        _status.value = WakeWordModelStatus.NotInstalled
    }
}
