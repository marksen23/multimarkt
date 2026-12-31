package de.multimarkt.app

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import javax.net.ssl.SSLHandshakeException
import javax.net.ssl.SSLPeerUnverifiedException
import org.json.JSONException
import org.json.JSONObject

/** Prüft vor dem Speichern, ob unter der Adresse wirklich Multimarkt antwortet. */
object ServerCheck {

    sealed interface Result {
        data class Found(val origin: String) : Result
        data class Failed(val message: Int) : Result
    }

    fun find(candidates: List<String>): Result {
        if (candidates.isEmpty()) return Result.Failed(R.string.setup_invalid)
        val results = candidates.map { candidate ->
            check(candidate).also { if (it is Result.Found) return it }
        }
        // „Etwas anderes“ oder ein Zertifikatsfehler sagt mehr als „antwortet nicht“.
        return results.firstOrNull { it != UNREACHABLE } ?: UNREACHABLE
    }

    private fun check(origin: String): Result {
        var current = origin
        try {
            repeat(MAX_REDIRECTS) {
                val connection = URL("$current/ready").openConnection() as HttpURLConnection
                try {
                    connection.instanceFollowRedirects = false
                    connection.connectTimeout = TIMEOUT_MS
                    connection.readTimeout = TIMEOUT_MS
                    val code = connection.responseCode
                    if (code !in 300..399) {
                        // 503 mit eigener Fehlerkennung: Multimarkt ist da, nur die Datenbank noch nicht.
                        val stream = if (code < 400) connection.inputStream else connection.errorStream
                        val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
                        return if (isMultimarkt(body)) Result.Found(current) else OTHER
                    }
                    val target = URL(URL(current), connection.getHeaderField("Location") ?: return OTHER)
                    // Nur http → https auf demselben Host. Alles andere ist etwa eine fremde Anmeldeseite.
                    if (!target.host.equals(ServerAddress.hostOf(current), ignoreCase = true)) return OTHER
                    if (current.startsWith("https") && target.protocol != "https") return OTHER
                    current = ServerAddress.originOf(target.toString()) ?: return OTHER
                } finally {
                    connection.disconnect()
                }
            }
            return OTHER
        } catch (_: SSLHandshakeException) {
            return CERTIFICATE
        } catch (_: SSLPeerUnverifiedException) {
            return CERTIFICATE
        } catch (_: IOException) {
            return UNREACHABLE
        }
    }

    private fun isMultimarkt(body: String): Boolean = try {
        val json = JSONObject(body)
        json.optString("status") == "ready" || json.optString("error_code") == "ERR_NOT_READY"
    } catch (_: JSONException) {
        false
    }

    private const val TIMEOUT_MS = 8_000
    private const val MAX_REDIRECTS = 4
    private val UNREACHABLE = Result.Failed(R.string.setup_unreachable)
    private val CERTIFICATE = Result.Failed(R.string.setup_certificate)
    private val OTHER = Result.Failed(R.string.setup_other)
}
