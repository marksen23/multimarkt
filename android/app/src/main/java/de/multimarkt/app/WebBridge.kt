package de.multimarkt.app

import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Base64
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.IOException
import java.util.concurrent.ExecutorService
import org.json.JSONObject

/**
 * Gegenstück zu `assets/bridge.js`. Nur Seiten der eingerichteten Adresse
 * sehen die Brücke, fremde Seiten und fremde Frames nicht.
 */
class WebBridge(
    private val context: Context,
    private val files: PhotoFiles,
    private val worker: ExecutorService,
    private val host: Host,
) {
    interface Host {
        fun onShare(uris: List<Uri>, mime: String, title: String, text: String): Boolean
        fun onSaved(name: String, success: Boolean)
        fun onPageColor(color: Int)
    }

    private val main = Handler(Looper.getMainLooper())
    private val shares = mutableMapOf<String, MutableList<Uri>>()
    private val failed = mutableSetOf<String>()
    private val pending = mutableListOf<IncomingPhoto>()
    private var sent = 0
    private var page: JavaScriptReplyProxy? = null

    fun attach(webView: WebView, origin: String) {
        // Fehlt auf einer sehr alten WebView. Multimarkt läuft dann ohne die Extras.
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
            !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        ) {
            return
        }
        val rules = setOf(origin)
        WebViewCompat.addWebMessageListener(webView, NAME, rules) { _, message, _, isMainFrame, reply ->
            val data = message.data
            if (isMainFrame && data != null) receive(JSONObject(data), reply)
        }
        val script = context.assets.open("bridge.js").bufferedReader().use { it.readText() }
        WebViewCompat.addDocumentStartJavaScript(webView, script, rules)
    }

    /** Fotos aus einer anderen App. `now` gibt sie der offenen Seite, sonst bekommt sie die nächste. */
    fun offer(photos: List<IncomingPhoto>, now: Boolean) {
        pending += photos
        if (now) sendPending()
    }

    private fun receive(message: JSONObject, reply: JavaScriptReplyProxy) {
        when (message.getString("type")) {
            "ready" -> {
                page = reply
                sent = 0
                sendPending()
            }
            "photos-taken" -> repeat(minOf(message.getInt("count"), pending.size)) {
                pending.removeAt(0).file.delete()
                sent = maxOf(0, sent - 1)
            }
            "color" -> host.onPageColor(
                Color.rgb(message.getInt("red"), message.getInt("green"), message.getInt("blue")),
            )
            "save" -> save(message)
            "save-failed" -> host.onSaved(message.getString("name"), false)
            // Beide laufen über denselben einzelnen Arbeiter, die Reihenfolge bleibt also erhalten.
            "share-file" -> worker.execute { storeShared(message) }
            "share" -> worker.execute { openShare(message, reply) }
        }
    }

    private fun sendPending() {
        val target = page ?: return
        val photos = pending.drop(sent)
        if (photos.isEmpty()) return
        sent = pending.size
        worker.execute {
            photos.forEach { photo ->
                val message = JSONObject()
                    .put("type", "photo")
                    .put("name", photo.name)
                    .put("mime", photo.mime)
                    .put("data", Base64.encodeToString(photo.file.readBytes(), Base64.NO_WRAP))
                    .toString()
                main.post { target.postMessage(message) }
            }
            main.post { target.postMessage("""{"type":"photos-sent"}""") }
        }
    }

    private fun save(message: JSONObject) = worker.execute {
        val name = message.getString("name")
        val success = try {
            files.saveToDownloads(name, message.getString("mime"), decode(message))
            true
        } catch (_: IOException) {
            false
        }
        main.post { host.onSaved(name, success) }
    }

    private fun storeShared(message: JSONObject) {
        val batch = message.getString("batch")
        try {
            shares.getOrPut(batch, ::mutableListOf) +=
                files.writeForSharing(batch, message.getString("name"), decode(message))
        } catch (_: IOException) {
            // Speicher voll: lieber gar nicht teilen als unvollständig.
            shares.remove(batch)
            failed += batch
        }
    }

    private fun openShare(message: JSONObject, reply: JavaScriptReplyProxy) {
        val batch = message.getString("batch")
        val uris = shares.remove(batch).orEmpty()
        val complete = !failed.remove(batch)
        main.post {
            val opened = complete &&
                host.onShare(uris, message.getString("mime"), message.getString("title"), message.getString("text"))
            val type = if (opened) "share-opened" else "share-failed"
            reply.postMessage(JSONObject().put("type", type).put("batch", batch).toString())
        }
    }

    private fun decode(message: JSONObject): ByteArray = Base64.decode(message.getString("data"), Base64.DEFAULT)

    private companion object {
        const val NAME = "MultimarktApp"
    }
}
