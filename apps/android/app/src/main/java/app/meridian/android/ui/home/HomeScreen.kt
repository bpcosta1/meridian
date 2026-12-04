package app.meridian.android.ui.home

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Flight
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.TripListItemDto
import app.meridian.android.core.util.HOME_HERO_IMAGE_URL
import app.meridian.android.core.util.coverUrlForTrip
import app.meridian.android.core.util.formatDateShort
import app.meridian.android.ui.glass.EditorialCard
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassFloatingButton
import app.meridian.android.ui.glass.LiquidGlassPill
import app.meridian.android.ui.glass.LiquidGlassSearchPill
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.theme.EditorialSerif
import app.meridian.android.ui.theme.LocalMeridianColors
import coil.compose.AsyncImage
import io.github.fletchmckee.liquid.liquefiable
import io.github.fletchmckee.liquid.rememberLiquidState

@Composable
fun HomeScreen(
    userName: String?,
    trips: List<TripListItemDto>,
    isRefreshing: Boolean,
    isOfflineBanner: Boolean,
    onOpenTrip: (String) -> Unit,
    onOpenCreateTrip: () -> Unit,
    onOpenIngest: () -> Unit,
    onOpenExploreWithQuery: (String) -> Unit,
    onRefresh: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    var searchQuery by rememberSaveable { mutableStateOf("") }
    var archivedExpanded by rememberSaveable { mutableStateOf(false) }

    val activeTrips = remember(trips) {
        trips.filter { it.archivedAt.isNullOrBlank() }
    }
    val archivedTrips = remember(trips) {
        trips.filter { !it.archivedAt.isNullOrBlank() }
    }

    val firstName = remember(userName) {
        userName?.trim()?.split(Regex("\\s+"))?.firstOrNull()?.takeIf { it.isNotBlank() }
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background),
        contentPadding = PaddingValues(bottom = 112.dp),
    ) {
        item(key = "home_hero_and_actions") {
            Box(modifier = Modifier.fillMaxWidth()) {
                HomeHeroBanner(
                    firstName = firstName,
                    searchQuery = searchQuery,
                    onSearchQueryChange = { searchQuery = it },
                    onSubmitSearch = { onOpenExploreWithQuery(searchQuery.trim()) },
                    onOpenCreateTrip = onOpenCreateTrip,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(350.dp),
                )

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 324.dp)
                        .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                        .background(palette.background)
                        .padding(top = 20.dp, bottom = 12.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    if (isOfflineBanner) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .background(palette.warning.copy(alpha = 0.14f))
                                .border(
                                    width = 1.dp,
                                    color = palette.warning.copy(alpha = 0.38f),
                                    shape = RoundedCornerShape(14.dp),
                                )
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.CloudOff,
                                contentDescription = null,
                                tint = palette.warning,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = "Offline mode - showing cached trips and notes",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = palette.textPrimary,
                            )
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState())
                            .padding(horizontal = 20.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        QuickActionChip(
                            label = "New Trip",
                            icon = Icons.Rounded.Add,
                            highlighted = true,
                            onClick = onOpenCreateTrip,
                        )
                        QuickActionChip(
                            label = "Paste Notes",
                            icon = Icons.Rounded.AutoAwesome,
                            onClick = onOpenIngest,
                        )
                        QuickActionChip(
                            label = "Explore",
                            icon = Icons.Rounded.Explore,
                            onClick = { onOpenExploreWithQuery("") },
                        )
                        QuickActionChip(
                            label = if (isRefreshing) "Syncing..." else "Sync",
                            icon = Icons.Rounded.Sync,
                            onClick = onRefresh,
                        )
                    }
                }
            }
        }

        item(key = "your_trips_header") {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(start = 20.dp, end = 12.dp, top = 4.dp, bottom = 10.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = "Your Trips",
                        fontFamily = EditorialSerif,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = palette.textPrimary,
                    )
                    Text(
                        text = "${activeTrips.size} active itinerar${if (activeTrips.size == 1) "y" else "ies"}",
                        fontSize = 12.sp,
                        color = palette.textMuted,
                    )
                }

                IconButton(
                    onClick = onRefresh,
                    enabled = !isRefreshing,
                ) {
                    if (isRefreshing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = palette.accent,
                        )
                    } else {
                        Icon(
                            imageVector = Icons.Rounded.Refresh,
                            contentDescription = "Refresh trips",
                            tint = palette.textSecondary,
                        )
                    }
                }
            }
        }

        if (trips.isEmpty()) {
            item(key = "trips_empty_state") {
                EditorialCard(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp),
                    cornerRadius = 24.dp,
                    contentPadding = PaddingValues(22.dp),
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(52.dp)
                                .clip(CircleShape)
                                .background(palette.accentSurface),
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Flight,
                                contentDescription = null,
                                tint = palette.accent,
                                modifier = Modifier.size(26.dp),
                            )
                        }
                        Text(
                            text = "Start your first itinerary",
                            fontFamily = EditorialSerif,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.textPrimary,
                        )
                        Text(
                            text = "Create a trip from scratch, paste travel confirmations, or browse curated destinations.",
                            fontSize = 13.sp,
                            color = palette.textSecondary,
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            LiquidGlassButton(
                                onClick = onOpenCreateTrip,
                                primary = true,
                                modifier = Modifier.weight(1f),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Add,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp),
                                )
                                Text(
                                    text = "New Trip",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                            LiquidGlassButton(
                                onClick = { onOpenExploreWithQuery("") },
                                modifier = Modifier.weight(1f),
                            ) {
                                Text(
                                    text = "Explore",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    }
                }
            }
        } else {
            if (activeTrips.isNotEmpty()) {
                item(key = "featured_trips_carousel") {
                    LazyRow(
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(horizontal = 20.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        items(activeTrips, key = { "card_${it.id}" }) { trip ->
                            EditorialTripCoverCard(
                                trip = trip,
                                onClick = { onOpenTrip(trip.id) },
                            )
                        }
                    }
                }

                item(key = "all_trips_subheader") {
                    Text(
                        text = "ITINERARY INDEX",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 1.1.sp,
                        color = palette.textMuted,
                        modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 22.dp, bottom = 8.dp),
                    )
                }

                items(activeTrips, key = { "row_${it.id}" }) { trip ->
                    DetailedTripRowCard(
                        trip = trip,
                        onClick = { onOpenTrip(trip.id) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 5.dp),
                    )
                }
            }

            if (archivedTrips.isNotEmpty()) {
                item(key = "archived_header") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 10.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .clickable { archivedExpanded = !archivedExpanded }
                            .padding(vertical = 6.dp, horizontal = 4.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "Archived (${archivedTrips.size})",
                            fontFamily = EditorialSerif,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textSecondary,
                        )
                        Icon(
                            imageVector = if (archivedExpanded) {
                                Icons.Rounded.KeyboardArrowUp
                            } else {
                                Icons.Rounded.KeyboardArrowDown
                            },
                            contentDescription = if (archivedExpanded) "Collapse archived" else "Expand archived",
                            tint = palette.textSecondary,
                        )
                    }
                }

                item(key = "archived_list") {
                    AnimatedVisibility(visible = archivedExpanded) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 20.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            archivedTrips.forEach { trip ->
                                DetailedTripRowCard(
                                    trip = trip,
                                    onClick = { onOpenTrip(trip.id) },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun HomeHeroBanner(
    firstName: String?,
    searchQuery: String,
    onSearchQueryChange: (String) -> Unit,
    onSubmitSearch: () -> Unit,
    onOpenCreateTrip: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val heroLiquidState = rememberLiquidState()

    Box(modifier = modifier) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .liquefiable(heroLiquidState)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            Color(0xFF102A3A),
                            Color(0xFF1B4457),
                            Color(0xFF0E1B26),
                        ),
                    ),
                ),
        ) {
            AsyncImage(
                model = HOME_HERO_IMAGE_URL,
                contentDescription = "Scenic alpine lake",
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(
                                Color.Black.copy(alpha = 0.44f),
                                Color.Black.copy(alpha = 0.24f),
                                Color.Black.copy(alpha = 0.68f),
                            ),
                        ),
                    ),
            )
        }

        CompositionLocalProvider(LocalLiquidState provides heroLiquidState) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 42.dp),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    LiquidGlassPill(
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(7.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Explore,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp),
                            )
                            Text(
                                text = if (firstName != null) "Meridian - Hi, $firstName" else "Meridian",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    LiquidGlassFloatingButton(
                        onClick = onOpenCreateTrip,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Add,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = "+ New Trip",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = "Every journey\nhas a story",
                        fontFamily = EditorialSerif,
                        fontSize = 34.sp,
                        lineHeight = 38.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                    )
                    Text(
                        text = "Routes, bookings, and field notes in one calm workspace.",
                        fontSize = 13.sp,
                        color = Color.White.copy(alpha = 0.86f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }

                LiquidGlassSearchPill(
                    value = searchQuery,
                    onValueChange = onSearchQueryChange,
                    placeholder = "Search places or cities...",
                    onSubmit = onSubmitSearch,
                )
            }
        }
    }
}

@Composable
private fun QuickActionChip(
    label: String,
    icon: ImageVector,
    onClick: () -> Unit,
    highlighted: Boolean = false,
) {
    val palette = LocalMeridianColors.current
    val bgColor = if (highlighted) palette.inkPrimary else palette.surface
    val fgColor = if (highlighted) palette.inkOnPrimary else palette.textPrimary
    val borderColor = if (highlighted) palette.inkPrimary else palette.borderSubtle

    Row(
        modifier = Modifier
            .clip(CircleShape)
            .background(bgColor)
            .border(1.dp, borderColor, CircleShape)
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = fgColor,
            modifier = Modifier.size(16.dp),
        )
        Text(
            text = label,
            color = fgColor,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
private fun EditorialTripCoverCard(
    trip: TripListItemDto,
    onClick: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(22.dp)
    val coverUrl = remember(trip.id, trip.title, trip.destination, trip.coverImageUrl) {
        coverUrlForTrip(trip.title, trip.destination, trip.coverImageUrl)
    }

    Box(
        modifier = Modifier
            .width(162.dp)
            .height(218.dp)
            .clip(shape)
            .background(
                Brush.linearGradient(
                    colors = listOf(Color(0xFF1E3A5F), Color(0xFF2D5F7E)),
                ),
            )
            .border(1.dp, palette.borderSubtle, shape)
            .clickable(onClick = onClick),
    ) {
        AsyncImage(
            model = coverUrl,
            contentDescription = trip.title,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            Color.Black.copy(alpha = 0.08f),
                            Color.Black.copy(alpha = 0.20f),
                            Color.Black.copy(alpha = 0.84f),
                        ),
                    ),
                ),
        )

        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Text(
                text = trip.title,
                fontFamily = EditorialSerif,
                fontSize = 18.sp,
                lineHeight = 21.sp,
                fontWeight = FontWeight.Bold,
                color = Color.White,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            if (!trip.destination.isNullOrBlank()) {
                Text(
                    text = trip.destination,
                    fontSize = 12.sp,
                    color = Color.White.copy(alpha = 0.86f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Text(
                text = "${trip.dayCount} days - ${trip.stopCount} stops",
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                color = Color.White.copy(alpha = 0.78f),
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun DetailedTripRowCard(
    trip: TripListItemDto,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val coverUrl = remember(trip.id, trip.title, trip.destination, trip.coverImageUrl) {
        coverUrlForTrip(trip.title, trip.destination, trip.coverImageUrl)
    }
    val dateRange = remember(trip.startDate, trip.endDate) {
        val start = formatDateShort(trip.startDate)
        val end = formatDateShort(trip.endDate)
        when {
            start.isNotEmpty() && end.isNotEmpty() -> "$start - $end"
            start.isNotEmpty() -> start
            end.isNotEmpty() -> end
            else -> null
        }
    }

    EditorialCard(
        modifier = modifier,
        onClick = onClick,
        cornerRadius = 20.dp,
        contentPadding = PaddingValues(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                modifier = Modifier
                    .size(66.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(Color(0xFF1F3A3D), Color(0xFF47797D)),
                        ),
                    ),
            ) {
                AsyncImage(
                    model = coverUrl,
                    contentDescription = trip.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize(),
                )
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                Text(
                    text = trip.title,
                    fontFamily = EditorialSerif,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = palette.textPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (!trip.destination.isNullOrBlank()) {
                    Text(
                        text = trip.destination,
                        fontSize = 13.sp,
                        color = palette.textSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                if (dateRange != null) {
                    Text(
                        text = dateRange,
                        fontSize = 12.sp,
                        color = palette.textMuted,
                        maxLines = 1,
                    )
                }
            }

            LiquidGlassBadge(
                label = "${trip.stopCount} stops",
                color = palette.accent,
            )
        }
    }
}
