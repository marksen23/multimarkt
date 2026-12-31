package de.multimarkt.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServerAddressTest {

    @Test
    fun `ohne Schema zählt bei öffentlichen Adressen nur https`() {
        assertEquals(listOf("https://resale.example.com"), ServerAddress.candidates(" resale.example.com/ "))
        assertEquals(listOf("https://203.0.113.7:3000"), ServerAddress.candidates("203.0.113.7:3000"))
        assertEquals(listOf("https://172.32.0.1"), ServerAddress.candidates("172.32.0.1"))
    }

    @Test
    fun `im Heimnetz kommt http als zweiter Versuch dazu`() {
        for (host in listOf("192.168.178.20:3000", "10.0.0.5", "172.16.0.1", "multimarkt.fritz.box", "pc.local", "pc:3000")) {
            assertEquals(listOf("https://$host", "http://$host"), ServerAddress.candidates(host))
        }
    }

    @Test
    fun `ein eingegebenes Schema gilt`() {
        assertEquals(listOf("http://abc.203.0.113.7.sslip.io"), ServerAddress.candidates("http://abc.203.0.113.7.sslip.io/bestand?x=1"))
        assertEquals(listOf("https://pc:8443"), ServerAddress.candidates("HTTPS://PC:8443"))
    }

    @Test
    fun `Standardports fallen weg`() {
        assertEquals("https://a.de", ServerAddress.originOf("https://a.de:443/x"))
        assertEquals("http://a.de", ServerAddress.originOf("http://a.de:80"))
        assertEquals("http://a.de:443", ServerAddress.originOf("http://a.de:443"))
    }

    @Test
    fun `Unsinn ergibt keine Adresse`() {
        for (input in listOf("", "   ", "ftp://a.de", "javascript://a.de", "zwei worte", "http://")) {
            assertEquals(input, emptyList<String>(), ServerAddress.candidates(input))
        }
        assertNull(ServerAddress.originOf("blob:https://a.de/1"))
    }
}
