package de.multimarkt.app

import org.junit.Assert.assertEquals
import org.junit.Test

class SafeNameTest {
    @Test
    fun `ein Dateiname führt nicht aus dem Ordner heraus`() {
        assertEquals("_.._geheim", PhotoFiles.safeName("../../geheim"))
        assertEquals("a_b.zip", PhotoFiles.safeName("a/b.zip"))
        assertEquals("datei", PhotoFiles.safeName(".."))
        assertEquals("Verkäufe 2026.csv", PhotoFiles.safeName("Verkäufe 2026.csv"))
    }
}
