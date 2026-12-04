package app.meridian.android.ui.glass

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.ui.theme.LocalMeridianColors
import io.github.fletchmckee.liquid.LiquidState
import io.github.fletchmckee.liquid.liquid

val LocalLiquidState = compositionLocalOf<LiquidState?> { null }

@Composable
fun Modifier.meridianGlassSurface(
    shape: Shape,
    tint: Color? = null,
    frost: Dp = 14.dp,
    refraction: Float = 0.22f,
    curve: Float = 0.28f,
    edge: Float = 0.08f,
    elevation: Dp = 14.dp,
): Modifier {
    val palette = LocalMeridianColors.current
    val liquidState = LocalLiquidState.current
    val effectiveTint = tint ?: palette.glassTint

    val borderBrush = Brush.linearGradient(
        colors = listOf(
            palette.glassHighlight,
            palette.glassBorder,
            palette.glassHighlight.copy(alpha = 0.16f),
        ),
    )

    val base = this
        .shadow(
            elevation = elevation,
            shape = shape,
            ambientColor = Color.Black.copy(alpha = if (palette.isDark) 0.45f else 0.14f),
            spotColor = Color.Black.copy(alpha = if (palette.isDark) 0.5f else 0.16f),
        )
        .clip(shape)

    val refracted = if (liquidState != null) {
        base.liquid(liquidState) {
            this.shape = shape
            this.tint = effectiveTint
            this.frost = frost
            this.refraction = refraction
            this.curve = curve
            this.edge = edge
            this.saturation = 1.15f
            this.dispersion = 0.02f
        }
    } else {
        base.background(effectiveTint)
    }

    return refracted.border(
        border = BorderStroke(1.dp, borderBrush),
        shape = shape,
    )
}

@Composable
fun LiquidGlassPill(
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
    tint: Color? = null,
    content: @Composable BoxScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    Box(
        modifier = modifier
            .meridianGlassSurface(
                shape = CircleShape,
                tint = tint ?: palette.glassTint,
                frost = 14.dp,
                elevation = 12.dp,
            )
            .padding(contentPadding),
    ) {
        CompositionLocalProvider(LocalContentColor provides palette.textPrimary) {
            content()
        }
    }
}

@Composable
fun LiquidGlassPanel(
    modifier: Modifier = Modifier,
    cornerRadius: Dp = 28.dp,
    strong: Boolean = false,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(cornerRadius)
    Box(
        modifier = modifier
            .meridianGlassSurface(
                shape = shape,
                tint = if (strong) palette.glassStrongTint else palette.glassTint,
                frost = 18.dp,
                refraction = 0.16f,
                curve = 0.22f,
                elevation = 20.dp,
            )
            .padding(contentPadding),
    ) {
        CompositionLocalProvider(LocalContentColor provides palette.textPrimary) {
            content()
        }
    }
}

@Composable
fun LiquidGlassCard(
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(14.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(20.dp)
    val tint = if (selected) palette.accentSurface else palette.glassCardTint
    val clickableModifier = if (onClick != null) {
        Modifier.clickable(onClick = onClick)
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .clip(shape)
            .background(tint)
            .border(
                width = if (selected) 1.4.dp else 1.dp,
                color = if (selected) palette.accent.copy(alpha = 0.85f) else palette.glassBorder,
                shape = shape,
            )
            .then(clickableModifier)
            .padding(contentPadding),
    ) {
        CompositionLocalProvider(LocalContentColor provides palette.textPrimary) {
            content()
        }
    }
}

@Composable
fun LiquidGlassButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    primary: Boolean = false,
    danger: Boolean = false,
    shape: Shape = RoundedCornerShape(16.dp),
    contentPadding: PaddingValues = PaddingValues(horizontal = 16.dp, vertical = 11.dp),
    content: @Composable RowScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    val containerColor = when {
        !enabled -> palette.glassCardTint.copy(alpha = 0.45f)
        danger -> palette.danger.copy(alpha = 0.22f)
        primary -> palette.accent
        else -> palette.glassCardTint
    }
    val contentColor = when {
        !enabled -> palette.textMuted
        danger -> palette.danger
        primary -> if (palette.isDark) Color(0xFF04131F) else Color.White
        else -> palette.textPrimary
    }
    val borderColor = when {
        danger -> palette.danger.copy(alpha = 0.55f)
        primary -> palette.accent.copy(alpha = 0.9f)
        else -> palette.glassBorder
    }

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = 40.dp)
            .clip(shape)
            .background(containerColor)
            .border(1.dp, borderColor, shape)
            .clickable(enabled = enabled, onClick = onClick)
            .padding(contentPadding),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CompositionLocalProvider(LocalContentColor provides contentColor) {
            content()
        }
    }
}

@Composable
fun LiquidGlassBadge(
    label: String,
    modifier: Modifier = Modifier,
    color: Color? = null,
) {
    val palette = LocalMeridianColors.current
    val tint = color?.copy(alpha = 0.18f) ?: palette.glassCardTint
    val border = color?.copy(alpha = 0.45f) ?: palette.glassBorder
    val textColor = color ?: palette.textSecondary

    Box(
        modifier = modifier
            .clip(CircleShape)
            .background(tint)
            .border(1.dp, border, CircleShape)
            .padding(horizontal = 9.dp, vertical = 3.dp),
    ) {
        Text(
            text = label,
            color = textColor,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
        )
    }
}
