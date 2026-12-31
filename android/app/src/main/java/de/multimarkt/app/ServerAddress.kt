package de.multimarkt.app

import java.net.URI
import java.net.URISyntaxException

/** Macht aus der Eingabe die Adressen, unter denen Multimarkt laufen könnte. */
object ServerAddress {

    /**
     * Der Reihe nach zu probieren. Ohne Schema zählt nur https. Im Heimnetz
     * kommt http dazu, denn dort hat der Server oft kein Zertifikat. Bei einer
     * öffentlichen Adresse geht der Zugangstoken nie ungefragt unverschlüsselt raus.
     */
    fun candidates(input: String): List<String> {
        val text = input.trim()
        if (text.contains("://")) return listOfNotNull(originOf(text))
        val secure = originOf("https://$text") ?: return emptyList()
        return if (isHomeNetwork(hostOf(secure))) listOf(secure, "http" + secure.removePrefix("https")) else listOf(secure)
    }

    /** Schema, Host und Port ohne Pfad. Null, wenn das keine http(s)-Adresse ist. */
    fun originOf(url: String): String? {
        val uri = try {
            URI(url)
        } catch (_: URISyntaxException) {
            return null
        }
        val scheme = uri.scheme?.lowercase()
        val host = uri.host?.lowercase()
        if (host.isNullOrEmpty() || (scheme != "http" && scheme != "https")) return null
        val standardPort = if (scheme == "https") 443 else 80
        val port = if (uri.port == -1 || uri.port == standardPort) "" else ":${uri.port}"
        return "$scheme://$host$port"
    }

    fun hostOf(origin: String): String = URI(origin).host

    private fun isHomeNetwork(host: String): Boolean {
        if (!host.contains('.')) return true
        if (HOME_SUFFIXES.any(host::endsWith)) return true
        val parts = host.split('.').map { it.toIntOrNull() ?: return false }
        if (parts.size != 4) return false
        val (a, b) = parts
        return a == 10 || a == 127 || (a == 192 && b == 168) || (a == 172 && b in 16..31)
    }

    private val HOME_SUFFIXES = listOf(".local", ".lan", ".home", ".home.arpa", ".fritz.box", ".internal")
}
