package app.meridian.android.core.util

import androidx.compose.ui.graphics.Color
import kotlin.math.abs

data class CuratedDestination(
    val name: String,
    val country: String,
    val tagline: String,
    val lat: Double,
    val lng: Double,
    val suggestedDays: Int,
    val imageUrl: String,
    val gradientStart: Color,
    val gradientEnd: Color,
)

const val AUTH_HERO_IMAGE_URL =
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1400&q=80"

const val HOME_HERO_IMAGE_URL =
    "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1400&q=80"

val CURATED_DESTINATIONS = listOf(
    CuratedDestination(
        name = "Lisbon",
        country = "Portugal",
        tagline = "Tram 28 hills, Atlantic miradouros & pasteis",
        lat = 38.7223,
        lng = -9.1393,
        suggestedDays = 4,
        imageUrl = "https://images.unsplash.com/photo-1513735492246-483525079686?auto=format&fit=crop&w=1000&q=80",
        gradientStart = Color(0xFF1E3A5F),
        gradientEnd = Color(0xFF38BDF8),
    ),
    CuratedDestination(
        name = "Dolomites",
        country = "Italy",
        tagline = "Alpine ridges, rifugios & turquoise lakes",
        lat = 46.5405,
        lng = 12.1357,
        suggestedDays = 5,
        imageUrl = "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1000&q=80",
        gradientStart = Color(0xFF1F3A3D),
        gradientEnd = Color(0xFF47797D),
    ),
    CuratedDestination(
        name = "Kyoto",
        country = "Japan",
        tagline = "Cedar shrines, matcha alleys & bamboo groves",
        lat = 35.0116,
        lng = 135.7681,
        suggestedDays = 4,
        imageUrl = "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=80",
        gradientStart = Color(0xFF3B1D38),
        gradientEnd = Color(0xFFB4536A),
    ),
    CuratedDestination(
        name = "Paris",
        country = "France",
        tagline = "Seine walks, bakeries & golden hour rooftops",
        lat = 48.8566,
        lng = 2.3522,
        suggestedDays = 4,
        imageUrl = "https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&w=1000&q=80",
        gradientStart = Color(0xFF352F44),
        gradientEnd = Color(0xFFD99B66),
    ),
    CuratedDestination(
        name = "Reykjavik",
        country = "Iceland",
        tagline = "Glacier lagoons, basalt cliffs & hot springs",
        lat = 64.1466,
        lng = -21.9426,
        suggestedDays = 5,
        imageUrl = "https://images.unsplash.com/photo-1504893524553-b855bce32c67?auto=format&fit=crop&w=1000&q=80",
        gradientStart = Color(0xFF0F2B3C),
        gradientEnd = Color(0xFF2DD4BF),
    ),
    CuratedDestination(
        name = "Cappadocia",
        country = "Turkey",
        tagline = "Sunrise balloons over volcanic fairy chimneys",
        lat = 38.6431,
        lng = 34.8289,
        suggestedDays = 3,
        imageUrl = "https://images.unsplash.com/photo-1641128324972-af3212f0f6bd?auto=format&fit=crop&w=1000&q=80",
        gradientStart = Color(0xFF4A2511),
        gradientEnd = Color(0xFFE07A5F),
    ),
)

private val FALLBACK_TRIP_COVERS = listOf(
    "https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=80",
    "https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=1200&q=80",
)

fun coverUrlForTrip(
    title: String,
    destination: String?,
    coverImageUrl: String?,
): String {
    if (!coverImageUrl.isNullOrBlank()) return coverImageUrl
    val hay = "${title.lowercase()} ${destination.orEmpty().lowercase()}"
    CURATED_DESTINATIONS.firstOrNull { dest ->
        dest.name.lowercase() in hay || dest.country.lowercase() in hay
    }?.let { return it.imageUrl }

    val seed = abs(hay.hashCode())
    return FALLBACK_TRIP_COVERS[seed % FALLBACK_TRIP_COVERS.size]
}
