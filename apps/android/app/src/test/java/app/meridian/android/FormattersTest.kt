package app.meridian.android

import app.meridian.android.core.util.formatDateShort
import app.meridian.android.core.util.formatDistance
import app.meridian.android.core.util.formatDuration
import app.meridian.android.core.util.formatMoney
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.core.util.initialsFromName
import app.meridian.android.core.util.normalizeServerUrl
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FormattersTest {
    @Test
    fun normalizesServerUrlsConsistently() {
        assertEquals("http://100.67.4.10:3000", normalizeServerUrl("  http://100.67.4.10:3000/  "))
        assertEquals("https://trips.example.com", normalizeServerUrl("trips.example.com///"))
        assertEquals("", normalizeServerUrl("   "))
    }

    @Test
    fun formatsDistancesAndDurationsCleanly() {
        assertEquals("450 m", formatDistance(450.2))
        assertEquals("2.4 km", formatDistance(2410.0))
        assertEquals("15 min", formatDuration(900.0))
        assertEquals("1h 30m", formatDuration(5400.0))
        assertEquals("2h", formatDuration(7200.0))
    }

    @Test
    fun computesDayColorsDatesInitialsAndMoney() {
        assertEquals("#94A3B8", getDayColorHex(null, null))
        assertEquals("#FF00AA", getDayColorHex(0, "#FF00AA"))
        assertEquals("#38BDF8", getDayColorHex(0, null))
        assertEquals("#A78BFA", getDayColorHex(1, null))
        assertEquals("Oct 15", formatDateShort("2026-10-15T12:00:00Z"))
        assertEquals("DT", initialsFromName("Demo Traveler"))
        assertEquals("AL", initialsFromName("Alice"))
        val money = formatMoney(1250, "EUR")
        assertTrue(money.contains("12.50") || money.contains("12,50"))
    }
}
