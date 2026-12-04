package app.meridian.android.ui.glass

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.ui.theme.LocalMeridianColors
import io.github.fletchmckee.liquid.LiquidState
import io.github.fletchmckee.liquid.liquid

val LocalLiquidState = compositionLocalOf<LiquidState?> { null }

@Immutable
data class NavTabSpec(
    val route: String,
    val label: String,
    val icon: ImageVector,
    val badgeCount: Int = 0,
)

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
            palette.glassHighlight.copy(alpha = 0.22f),
        ),
    )

    val base = this
        .shadow(
            elevation = elevation,
            shape = shape,
            ambientColor = Color.Black.copy(alpha = if (palette.isDark) 0.45f else 0.14f),
            spotColor = Color.Black.copy(alpha = if (palette.isDark) 0.50f else 0.16f),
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
            this.saturation = 1.18f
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
fun LiquidGlassCircleButton(
    onClick: () -> Unit,
    icon: ImageVector,
    contentDescription: String,
    modifier: Modifier = Modifier,
    size: Dp = 42.dp,
    tint: Color? = null,
    iconTint: Color? = null,
) {
    val palette = LocalMeridianColors.current
    Box(
        modifier = modifier
            .size(size)
            .meridianGlassSurface(
                shape = CircleShape,
                tint = tint ?: palette.glassTint,
                frost = 14.dp,
                elevation = 12.dp,
            )
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = iconTint ?: palette.textPrimary,
            modifier = Modifier.size(20.dp),
        )
    }
}

@Composable
fun LiquidGlassFloatingButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
    content: @Composable RowScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = modifier
            .meridianGlassSurface(
                shape = CircleShape,
                tint = palette.glassStrongTint,
                frost = 14.dp,
                elevation = 14.dp,
            )
            .clickable(onClick = onClick)
            .padding(contentPadding),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CompositionLocalProvider(LocalContentColor provides palette.textPrimary) {
            content()
        }
    }
}

@Composable
fun LiquidGlassSearchPill(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    onSubmit: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .meridianGlassSurface(
                shape = CircleShape,
                tint = palette.glassStrongTint,
                frost = 16.dp,
                refraction = 0.2f,
                curve = 0.25f,
                elevation = 18.dp,
            )
            .padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Icon(
            imageVector = Icons.Rounded.Search,
            contentDescription = null,
            tint = palette.textSecondary,
            modifier = Modifier.size(20.dp),
        )
        Box(
            modifier = Modifier.weight(1f),
            contentAlignment = Alignment.CenterStart,
        ) {
            if (value.isEmpty()) {
                Text(
                    text = placeholder,
                    color = palette.textMuted,
                    fontSize = 14.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = true,
                textStyle = TextStyle(
                    color = palette.textPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                ),
                cursorBrush = SolidColor(palette.accent),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { onSubmit() }),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        Box(
            modifier = Modifier
                .size(38.dp)
                .clip(CircleShape)
                .background(palette.inkPrimary)
                .clickable(onClick = onSubmit),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Rounded.ArrowForward,
                contentDescription = "Search",
                tint = palette.inkOnPrimary,
                modifier = Modifier.size(18.dp),
            )
        }
    }
}

@Composable
fun LiquidGlassBottomNavBar(
    tabs: List<NavTabSpec>,
    selectedRoute: String,
    onSelectTab: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = modifier
            .fillMaxWidth()
            .meridianGlassSurface(
                shape = CircleShape,
                tint = palette.glassStrongTint,
                frost = 16.dp,
                refraction = 0.2f,
                curve = 0.25f,
                elevation = 20.dp,
            )
            .padding(horizontal = 6.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        tabs.forEach { tab ->
            val selected = selectedRoute == tab.route
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(CircleShape)
                    .background(if (selected) palette.inkPrimary else Color.Transparent)
                    .clickable { onSelectTab(tab.route) }
                    .padding(vertical = 8.dp, horizontal = 4.dp),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    Box {
                        Icon(
                            imageVector = tab.icon,
                            contentDescription = tab.label,
                            tint = if (selected) palette.inkOnPrimary else palette.textPrimary,
                            modifier = Modifier.size(20.dp),
                        )
                        if (tab.badgeCount > 0) {
                            Box(
                                modifier = Modifier
                                    .align(Alignment.TopEnd)
                                    .clip(CircleShape)
                                    .background(palette.danger)
                                    .padding(horizontal = 4.dp, vertical = 1.dp),
                            ) {
                                Text(
                                    text = tab.badgeCount.coerceAtMost(99).toString(),
                                    color = Color.White,
                                    fontSize = 8.sp,
                                    fontWeight = FontWeight.Bold,
                                )
                            }
                        }
                    }
                    Text(
                        text = tab.label,
                        color = if (selected) palette.inkOnPrimary else palette.textPrimary,
                        fontSize = 10.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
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
                frost = 16.dp,
                refraction = 0.16f,
                curve = 0.22f,
                elevation = 18.dp,
            )
            .padding(contentPadding),
    ) {
        CompositionLocalProvider(LocalContentColor provides palette.textPrimary) {
            content()
        }
    }
}

@Composable
fun EditorialCard(
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    onClick: (() -> Unit)? = null,
    cornerRadius: Dp = 20.dp,
    contentPadding: PaddingValues = PaddingValues(14.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(cornerRadius)
    val bgColor = if (selected) palette.accentSurface else palette.surface
    val borderColor = if (selected) palette.accent else palette.borderSubtle
    val clickableModifier = if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier

    Box(
        modifier = modifier
            .shadow(
                elevation = if (palette.isDark) 4.dp else 2.dp,
                shape = shape,
                ambientColor = Color.Black.copy(alpha = 0.08f),
                spotColor = Color.Black.copy(alpha = 0.08f),
            )
            .clip(shape)
            .background(bgColor)
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = borderColor,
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
fun LiquidGlassCard(
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    onClick: (() -> Unit)? = null,
    contentPadding: PaddingValues = PaddingValues(14.dp),
    content: @Composable BoxScope.() -> Unit,
) {
    EditorialCard(
        modifier = modifier,
        selected = selected,
        onClick = onClick,
        contentPadding = contentPadding,
        content = content,
    )
}

@Composable
fun LiquidGlassButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    primary: Boolean = false,
    danger: Boolean = false,
    shape: Shape = CircleShape,
    contentPadding: PaddingValues = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
    content: @Composable RowScope.() -> Unit,
) {
    val palette = LocalMeridianColors.current
    val containerColor = when {
        !enabled -> palette.borderSubtle.copy(alpha = 0.65f)
        danger -> palette.danger.copy(alpha = 0.14f)
        primary -> palette.inkPrimary
        else -> palette.surface
    }
    val contentColor = when {
        !enabled -> palette.textMuted
        danger -> palette.danger
        primary -> palette.inkOnPrimary
        else -> palette.textPrimary
    }
    val borderColor = when {
        danger -> palette.danger.copy(alpha = 0.45f)
        primary -> palette.inkPrimary
        else -> palette.borderSubtle
    }

    Row(
        modifier = modifier
            .defaultMinSize(minHeight = 42.dp)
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
    val tint = color?.copy(alpha = 0.14f) ?: palette.background
    val border = color?.copy(alpha = 0.35f) ?: palette.borderSubtle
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
