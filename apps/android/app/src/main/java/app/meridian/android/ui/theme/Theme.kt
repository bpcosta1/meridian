package app.meridian.android.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily

val EditorialSerif: FontFamily = FontFamily.Serif

@Immutable
data class MeridianColors(
    val isDark: Boolean,
    val background: Color,
    val surface: Color,
    val surfaceElevated: Color,
    val borderSubtle: Color,
    val inkPrimary: Color,
    val inkOnPrimary: Color,
    val glassTint: Color,
    val glassStrongTint: Color,
    val glassCardTint: Color,
    val glassBorder: Color,
    val glassHighlight: Color,
    val textPrimary: Color,
    val textSecondary: Color,
    val textMuted: Color,
    val accent: Color,
    val accentSurface: Color,
    val success: Color,
    val warning: Color,
    val danger: Color,
    val frostAlpha: Float,
)

val LightMeridianColors = MeridianColors(
    isDark = false,
    background = Color(0xFFF6F6F3),
    surface = Color(0xFFFFFFFF),
    surfaceElevated = Color(0xFFFFFFFF),
    borderSubtle = Color(0xFFE6E6E0),
    inkPrimary = Color(0xFF141619),
    inkOnPrimary = Color(0xFFFFFFFF),
    glassTint = Color(0xA6FFFFFF),
    glassStrongTint = Color(0xD6FFFFFF),
    glassCardTint = Color(0xFFFFFFFF),
    glassBorder = Color(0x88FFFFFF),
    glassHighlight = Color(0xCCFFFFFF),
    textPrimary = Color(0xFF141619),
    textSecondary = Color(0xFF475569),
    textMuted = Color(0xFF6B7280),
    accent = Color(0xFF0284C7),
    accentSurface = Color(0x180284C7),
    success = Color(0xFF059669),
    warning = Color(0xFFD97706),
    danger = Color(0xFFDC2626),
    frostAlpha = 0.84f,
)

val DarkMeridianColors = MeridianColors(
    isDark = true,
    background = Color(0xFF0C0F14),
    surface = Color(0xFF151A22),
    surfaceElevated = Color(0xFF1D2430),
    borderSubtle = Color(0xFF283140),
    inkPrimary = Color(0xFFF4F6FA),
    inkOnPrimary = Color(0xFF0C0F14),
    glassTint = Color(0xA3141A24),
    glassStrongTint = Color(0xCC141A24),
    glassCardTint = Color(0xFF151A22),
    glassBorder = Color(0x36FFFFFF),
    glassHighlight = Color(0x5CEFFFFF),
    textPrimary = Color(0xFFF5F7FA),
    textSecondary = Color(0xFFCBD5E1),
    textMuted = Color(0xFF94A3B8),
    accent = Color(0xFF38BDF8),
    accentSurface = Color(0x2838BDF8),
    success = Color(0xFF34D399),
    warning = Color(0xFFFBBF24),
    danger = Color(0xFFFB7185),
    frostAlpha = 0.85f,
)

val LocalMeridianColors = staticCompositionLocalOf { LightMeridianColors }

@Composable
fun MeridianTheme(
    darkTheme: Boolean = false,
    content: @Composable () -> Unit,
) {
    val meridianColors = if (darkTheme) DarkMeridianColors else LightMeridianColors
    val materialScheme = if (darkTheme) {
        darkColorScheme(
            primary = meridianColors.accent,
            onPrimary = Color(0xFF04131F),
            background = meridianColors.background,
            surface = meridianColors.surface,
            surfaceVariant = meridianColors.surfaceElevated,
            onBackground = meridianColors.textPrimary,
            onSurface = meridianColors.textPrimary,
            onSurfaceVariant = meridianColors.textSecondary,
            error = meridianColors.danger,
        )
    } else {
        lightColorScheme(
            primary = meridianColors.inkPrimary,
            onPrimary = meridianColors.inkOnPrimary,
            background = meridianColors.background,
            surface = meridianColors.surface,
            surfaceVariant = meridianColors.surfaceElevated,
            onBackground = meridianColors.textPrimary,
            onSurface = meridianColors.textPrimary,
            onSurfaceVariant = meridianColors.textSecondary,
            error = meridianColors.danger,
        )
    }

    CompositionLocalProvider(LocalMeridianColors provides meridianColors) {
        MaterialTheme(
            colorScheme = materialScheme,
            content = content,
        )
    }
}
