package de.multimarkt.app

import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.provider.MediaStore
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import java.io.File
import java.io.IOException
import java.util.UUID

/** Ein Foto, das eine andere App an Multimarkt geteilt hat. */
data class IncomingPhoto(val file: File, val name: String, val mime: String)

/** Dateien zwischen WebView, Kamera, anderen Apps und dem Download-Ordner. */
class PhotoFiles(private val context: Context) {

    fun newCameraPhoto(): Uri = uriFor(File(folder(CAMERA), "foto-${System.currentTimeMillis()}.jpg"))

    /** Datei zum Weitergeben, je Vorgang in einem eigenen Ordner. */
    fun writeForSharing(batch: String, name: String, bytes: ByteArray): Uri {
        val file = File(folder("$SHARE/${safeName(batch)}"), safeName(name))
        file.writeBytes(bytes)
        return uriFor(file)
    }

    fun readIncoming(uri: Uri): IncomingPhoto {
        val file = File(folder(INCOMING), UUID.randomUUID().toString())
        val input = context.contentResolver.openInputStream(uri) ?: throw IOException("Foto nicht lesbar")
        input.use { source -> file.outputStream().use(source::copyTo) }
        val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
        return IncomingPhoto(file, displayName(uri) ?: "foto.jpg", mime)
    }

    fun saveToDownloads(name: String, mime: String, bytes: ByteArray) {
        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, safeName(name))
            put(MediaStore.Downloads.MIME_TYPE, mime.substringBefore(';').ifBlank { "application/octet-stream" })
            put(MediaStore.Downloads.IS_PENDING, 1)
        }
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IOException("Download-Ordner nicht verfügbar")
        try {
            (resolver.openOutputStream(uri) ?: throw IOException("Datei nicht beschreibbar")).use { it.write(bytes) }
            resolver.update(uri, ContentValues().apply { put(MediaStore.Downloads.IS_PENDING, 0) }, null, null)
        } catch (e: IOException) {
            resolver.delete(uri, null, null)
            throw e
        }
    }

    /** Zwischendateien von gestern braucht niemand mehr. */
    fun removeOld() {
        val limit = System.currentTimeMillis() - MAX_AGE_MS
        listOf(CAMERA, SHARE, INCOMING).forEach { name ->
            File(context.cacheDir, name).walkBottomUp()
                .filter { it.isFile && it.lastModified() < limit }
                .forEach(File::delete)
        }
    }

    private fun folder(name: String) = File(context.cacheDir, name).apply { mkdirs() }

    private fun uriFor(file: File): Uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)

    private fun displayName(uri: Uri): String? =
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }

    companion object {
        private const val CAMERA = "kamera"
        private const val SHARE = "teilen"
        private const val INCOMING = "eingang"
        private const val MAX_AGE_MS = 24 * 60 * 60 * 1000L

        /** Der Name kommt aus der Webseite und darf aus dem Ordner nicht herausführen. */
        fun safeName(name: String): String =
            name.replace(Regex("""[\\/:*?"<>|\p{Cntrl}]"""), "_").trim('.', ' ').ifEmpty { "datei" }
    }
}
