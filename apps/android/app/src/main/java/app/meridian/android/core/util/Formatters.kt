package app.meridian.android.core.util

import androidx.compose.ui.graphics.Color
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Currency
import java.util.Locale
import kotlin.math.roundToInt

val DAY_PALETTE_HEX = listOf(
    "#38BDF8",
    "#A78BFA",
    "#34D399",
    "#FB923C",
    "#F472B6",
    "#FACC15",
    "#2DD4BF",
    "#60A5FA",
)

val STOP_CATEGORIES = listOf(
    "sight" to "Sight",
    "food" to "Food",
    "cafe" to "Cafe",
    "stay" to "Stay",
    "transit" to "Transit",
    "activity" to "Activity",
    "shopping" to "Shopping",
    "nightlife" to "Nightlife",
    "other" to "Place",
)

val BOOKING_TYPES = listOf(
    "flight" to "Flight",
    "hotel" to "Hotel / Stay",
    "train" to "Train",
    "car" to "Car Rental",
    "restaurant" to "Dining",
    "ticket" to "Ticket",
    "other" to "Other",
)

val EXPENSE_CATEGORIES = listOf(
    "lodging" to "Lodging",
    "food" to "Food & Drink",
    "transit" to "Transit",
    "activities" to "Activities",
    "shopping" to "Shopping",
    "other" to "Other",
)

val CHECKLIST_KINDS = listOf(
    "packing" to "Packing",
    "todo" to "To-Do",
    "custom" to "Custom",
)

fun stopCategoryLabel(category: String): String =
    STOP_CATEGORIES.firstOrNull { it.first == category }?.second ?: "Place"

fun bookingTypeLabel(type: String): String =
    BOOKING_TYPES.firstOrNull { it.first == type }?.second ?: "Other"

fun expenseCategoryLabel(category: String): String =
    EXPENSE_CATEGORIES.firstOrNull { it.first == category }?.second ?: "Other"

fun getDayColorHex(dayIndex: Int?, customColor: String?): String {
    if (dayIndex == null) return "#94A3B8"
    if (!customColor.isNullOrBlank()) return customColor
    val index = ((dayIndex % DAY_PALETTE_HEX.size) + DAY_PALETTE_HEX.size) % DAY_PALETTE_HEX.size
    return DAY_PALETTE_HEX[index]
}

fun parseHexColor(hex: String, fallback: Color = Color(0xFF38BDF8)): Color {
    val clean = hex.trim().removePrefix("#")
    return when (clean.length) {
        6 -> clean.toLongOrNull(16)?.let { Color((0xFF000000L or it).toInt()) } ?: fallback
        8 -> clean.toLongOrNull(16)?.let { Color(it.toInt()) } ?: fallback
        else -> fallback
    }
}

fun normalizeServerUrl(raw: String): String {
    val trimmed = raw.trim().trimEnd('/')
    if (trimmed.isEmpty()) return ""
    return if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        trimmed
    } else {
        "https://$trimmed"
    }
}

fun formatMoney(cents: Int, currencyCode: String = "USD"): String {
    val amount = cents / 100.0
    return try {
        val formatter = NumberFormat.getCurrencyInstance(Locale.getDefault())
        formatter.currency = Currency.getInstance(currencyCode.uppercase(Locale.US))
        formatter.minimumFractionDigits = 2
        formatter.maximumFractionDigits = 2
        formatter.format(amount)
    } catch (_: Throwable) {
        String.format(Locale.US, "%s %.2f", currencyCode.uppercase(Locale.US), amount)
    }
}

fun formatDistance(meters: Double): String {
    return if (meters < 1000.0) {
        "${meters.roundToInt()} m"
    } else {
        String.format(Locale.US, "%.1f km", meters / 1000.0)
    }
}

fun formatDuration(seconds: Double): String {
    val mins = (seconds / 60.0).roundToInt()
    if (mins < 60) {
        return "${maxOf(1, mins)} min"
    }
    val hrs = mins / 60
    val rem = mins % 60
    return if (rem > 0) "${hrs}h ${rem}m" else "${hrs}h"
}

fun formatDateShort(dateStr: String?): String {
    if (dateStr.isNullOrBlank()) return ""
    return try {
        val date = LocalDate.parse(dateStr.take(10))
        date.format(DateTimeFormatter.ofPattern("MMM d", Locale.US))
    } catch (_: Throwable) {
        dateStr.take(10)
    }
}

fun formatDateTimeShort(iso: String?): String {
    if (iso.isNullOrBlank()) return ""
    return try {
        val instant = Instant.parse(iso)
        DateTimeFormatter.ofPattern("MMM d, HH:mm", Locale.US)
            .withZone(ZoneOffset.systemDefault())
            .format(instant)
    } catch (_: Throwable) {
        iso.take(16).replace('T', ' ')
    }
}

fun weatherCodeSummary(code: Int?): String = when (code) {
    null -> "-"
    0 -> "Clear"
    1, 2 -> "Partly cloudy"
    3 -> "Cloudy"
    45, 48 -> "Fog"
    51, 53, 55, 56, 57 -> "Drizzle"
    61, 63, 65, 66, 67, 80, 81, 82 -> "Rain"
    71, 73, 75, 77, 85, 86 -> "Snow"
    95, 96, 99 -> "Storm"
    else -> "Mild"
}

fun initialsFromName(name: String): String {
    val parts = name.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
    return when {
        parts.isEmpty() -> "?"
        parts.size == 1 -> parts[0].take(2).uppercase(Locale.US)
        else -> "${parts.first().first()}${parts.last().first()}".uppercase(Locale.US)
    }
}

fun friendlyErrorMessage(t: Throwable): String {
    val raw = t.message.orEmpty()
    val lower = raw.lowercase(Locale.US)
    return when {
        "10.0.2.2" in raw && ("timeout" in lower || "connect" in lower) ->
            "10.0.2.2 only works on the Android Emulator. Enter your Tailscale or server IP."
        "connect timeout" in lower || "failed to connect" in lower || "econnrefused" in lower ->
            "Could not reach server. Check the URL, port, and Tailscale or network connection."
        "unable to resolve host" in lower || "unknownhost" in lower ->
            "Server hostname not found. Check your Server URL."
        raw.isNotBlank() -> raw.substringBefore("\n").take(140)
        else -> "Something went wrong. Please try again."
    }
}
