package app.meridian.android.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

@Immutable
data class MeridianColors(
    val isDark: Boolean,
    val background: Color,
    val surface: Color,
    val surfaceElevated: Color,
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

val DarkMeridianColors = MeridianColors(
    isDark = true,
    background = Color(0xFF060D1A),
    surface = Color(0xFF0B1424),
    surfaceElevated = Color(0xFF101D33),
    glassTint = Color(0xB80E1729),
    glassStrongTint = Color(0xDA0B1220),
    glassCardTint = Color(0xA6142036),
    glassBorder = Color(0x2EFFFFFF),
    glassHighlight = Color(0x52FFFFFF),
    textPrimary = Color(0xFFF8FAFC),
    textSecondary = Color(0xFFCBD5E1),
    textMuted = Color(0xFF94A3B8),
    accent = Color(0xFF38BDF8),
    accentSurface = Color(0x3338BDF8),
    success = Color(0xFF34D399),
    warning = Color(0xFFFBBF24),
    danger = Color(0xFFFB7185),
    frostAlpha = 0.85f,
)

val LightMeridianColors = MeridianColors(
    isDark = false,
    background = Color(0xFFEEF5FC),
    surface = Color(0xFFF8FBFF),
    surfaceElevated = Color(0xFFFFFFFF),
    glassTint = Color(0xC9F8FAFC),
    glassStrongTint = Color(0xE8FFFFFF),
    glassCardTint = Color(0xBFFFFFFF),
    glassBorder = Color(0x330F172A),
    glassHighlight = Color(0x99FFFFFF),
    textPrimary = Color(0xFF0F172A),
    textSecondary = Color(0xFF334155),
    textMuted = Color(0xFF64748B),
    accent = Color(0xFF0284C7),
    accentSurface = Color(0x260284C7),
    success = Color(0xFF059669),
    warning = Color(0xFFD97706),
    danger = Color(0xFFE11D48),
    frostAlpha = 0.8f,
)

val LocalMeridianColors = staticCompositionLocalOf { DarkMeridianColors }

@Composable
fun MeridianTheme(
    darkTheme: Boolean = true,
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
            primary = meridianColors.accent,
            onPrimary = Color.White,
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
