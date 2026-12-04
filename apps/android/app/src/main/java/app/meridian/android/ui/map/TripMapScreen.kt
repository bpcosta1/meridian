package app.meridian.android.ui.map

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddLocationAlt
import androidx.compose.material.icons.rounded.CenterFocusStrong
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.util.formatDateShort
import app.meridian.android.core.util.formatDistance
import app.meridian.android.core.util.formatDuration
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.core.util.parseHexColor
import app.meridian.android.core.util.stopCategoryLabel
import app.meridian.android.ui.glass.EditorialCard
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCircleButton
import app.meridian.android.ui.glass.LiquidGlassPill
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.theme.LocalMeridianColors
import app.meridian.android.ui.workspace.DayFilter
import app.meridian.android.ui.workspace.WorkspaceUiState
import io.github.fletchmckee.liquid.rememberLiquidState
import org.maplibre.android.geometry.LatLng

@Composable
fun TripMapScreen(
    uiState: WorkspaceUiState,
    darkTheme: Boolean,
    onBack: () -> Unit,
    onSelectDayFilter: (DayFilter) -> Unit,
    onAddDay: () -> Unit,
    onSelectStop: (String?) -> Unit,
    onOpenStopEditor: (StopDto) -> Unit,
    onToggleDropPinMode: () -> Unit,
    onDropPin: (Double, Double) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val liquidState = rememberLiquidState()
    val mapController = rememberMeridianMapController()

    val bundle = uiState.bundle
    val trip = bundle?.trip
    val days = remember(bundle?.days) { bundle?.days.orEmpty().sortedBy { it.dayIndex } }
    val dayById = remember(days) { days.associateBy { it.id } }
    val allStops = bundle?.stops.orEmpty()

    val visibleStops = remember(allStops, uiState.activeDayFilter) {
        when (val filter = uiState.activeDayFilter) {
            DayFilter.All -> allStops
            DayFilter.Inbox -> allStops.filter { it.dayId == null }
            is DayFilter.Day -> allStops.filter { it.dayId == filter.dayId }
        }
    }

    val selectedStop = remember(allStops, uiState.selectedStopId) {
        uiState.selectedStopId?.let { id -> allStops.firstOrNull { it.id == id } }
    }

    val tripCenter = remember(trip?.id, trip?.centerLat, trip?.centerLng) {
        val lat = trip?.centerLat
        val lng = trip?.centerLng
        if (lat != null && lng != null) LatLng(lat, lng) else LatLng(38.7223, -9.1393)
    }

    LaunchedEffect(uiState.activeTripId, uiState.activeDayFilter, visibleStops.size) {
        if (uiState.activeTripId != null || visibleStops.isNotEmpty()) {
            mapController.fitStops(visibleStops, tripCenter)
        }
    }

    val controlsBottomPadding by animateDpAsState(
        targetValue = if (selectedStop != null) 184.dp else 16.dp,
        label = "mapControlsBottomPadding",
    )

    CompositionLocalProvider(LocalLiquidState provides liquidState) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(palette.background),
        ) {
            MeridianMapView(
                stops = visibleStops,
                days = days,
                route = uiState.route,
                selectedStopId = uiState.selectedStopId,
                darkTheme = darkTheme,
                dropPinMode = uiState.dropPinMode,
                tripCenter = tripCenter,
                controller = mapController,
                modifier = Modifier.fillMaxSize(),
                onSelectStop = { stopId ->
                    onSelectStop(stopId)
                    if (stopId != null) {
                        val tapped = allStops.firstOrNull { it.id == stopId }
                        if (tapped?.lat != null && tapped.lng != null) {
                            mapController.flyTo(tapped.lat, tapped.lng)
                        }
                    }
                },
                onDropPin = onDropPin,
            )

            // Floating Top Liquid Glass Chrome
            Column(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    LiquidGlassCircleButton(
                        onClick = onBack,
                        icon = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Back",
                    )

                    LiquidGlassPill(
                        modifier = Modifier.weight(1f),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Column(
                            modifier = Modifier.fillMaxWidth(),
                            verticalArrangement = Arrangement.spacedBy(1.dp),
                        ) {
                            Text(
                                text = trip?.title ?: "Trip Map",
                                color = palette.textPrimary,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            val route = uiState.route
                            val sub = if (route != null) {
                                val directSuffix = if (route.isFallback) " (direct)" else ""
                                "${formatDistance(route.distanceMeters)} - ${formatDuration(route.durationSeconds)}$directSuffix"
                            } else {
                                "${visibleStops.size} stop${if (visibleStops.size == 1) "" else "s"}"
                            }
                            Text(
                                text = sub,
                                color = palette.textSecondary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                // Day Scrubber Pill
                if (bundle != null) {
                    LiquidGlassPill(
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 5.dp),
                    ) {
                        Row(
                            modifier = Modifier.horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            MapDayFilterChip(
                                label = "All",
                                selected = uiState.activeDayFilter == DayFilter.All,
                                dotColor = null,
                                onClick = { onSelectDayFilter(DayFilter.All) },
                            )

                            val inboxCount = allStops.count { it.dayId == null }
                            MapDayFilterChip(
                                label = "Inbox ($inboxCount)",
                                selected = uiState.activeDayFilter == DayFilter.Inbox,
                                dotColor = Color(0xFF94A3B8),
                                onClick = { onSelectDayFilter(DayFilter.Inbox) },
                            )

                            days.forEach { day ->
                                val dayColor = parseHexColor(getDayColorHex(day.dayIndex, day.color))
                                val dateHint = formatDateShort(day.date)
                                val chipLabel = if (dateHint.isNotBlank()) {
                                    "Day ${day.dayIndex + 1} $dateHint"
                                } else {
                                    "Day ${day.dayIndex + 1}"
                                }
                                MapDayFilterChip(
                                    label = chipLabel,
                                    selected = (uiState.activeDayFilter as? DayFilter.Day)?.dayId == day.id,
                                    dotColor = dayColor,
                                    onClick = { onSelectDayFilter(DayFilter.Day(day.id)) },
                                )
                            }

                            Box(
                                modifier = Modifier
                                    .clip(CircleShape)
                                    .clickable(onClick = onAddDay)
                                    .padding(horizontal = 8.dp, vertical = 5.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Add,
                                    contentDescription = "Add Day",
                                    tint = palette.accent,
                                    modifier = Modifier.size(16.dp),
                                )
                            }
                        }
                    }
                }

                // Optional Drop Pin Banner
                AnimatedVisibility(
                    visible = uiState.dropPinMode,
                    enter = fadeIn(),
                    exit = fadeOut(),
                ) {
                    LiquidGlassPill(
                        tint = palette.accentSurface,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.AddLocationAlt,
                                contentDescription = null,
                                tint = palette.accent,
                                modifier = Modifier.size(15.dp),
                            )
                            Text(
                                text = "Tap anywhere on the map to drop a pin",
                                color = palette.textPrimary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                            )
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Cancel drop pin",
                                tint = palette.textSecondary,
                                modifier = Modifier
                                    .size(16.dp)
                                    .clickable(onClick = onToggleDropPinMode),
                            )
                        }
                    }
                }
            }

            // Floating Bottom-End Map Controls Pill
            LiquidGlassPill(
                modifier = Modifier
                    .align(Alignment.BottomEnd)
                    .navigationBarsPadding()
                    .padding(end = 12.dp, bottom = controlsBottomPadding),
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp),
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconButton(
                        onClick = { mapController.zoomIn() },
                        modifier = Modifier.size(36.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Add,
                            contentDescription = "Zoom in",
                            tint = palette.textPrimary,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                    IconButton(
                        onClick = { mapController.zoomOut() },
                        modifier = Modifier.size(36.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Remove,
                            contentDescription = "Zoom out",
                            tint = palette.textPrimary,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                    IconButton(
                        onClick = { mapController.fitStops(visibleStops, tripCenter) },
                        modifier = Modifier.size(36.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.CenterFocusStrong,
                            contentDescription = "Fit stops",
                            tint = palette.textPrimary,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                    IconButton(
                        onClick = onToggleDropPinMode,
                        modifier = Modifier.size(36.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.AddLocationAlt,
                            contentDescription = "Drop pin",
                            tint = if (uiState.dropPinMode) palette.accent else palette.textPrimary,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }
            }

            // Bottom Solid Selected Stop Card
            AnimatedVisibility(
                visible = selectedStop != null,
                enter = fadeIn() + slideInVertically { it / 2 },
                exit = fadeOut() + slideOutVertically { it / 2 },
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 12.dp),
            ) {
                selectedStop?.let { stop ->
                    SelectedStopBottomCard(
                        stop = stop,
                        day = stop.dayId?.let { dayById[it] },
                        allStopsInTrip = allStops,
                        onEdit = { onOpenStopEditor(stop) },
                        onClose = { onSelectStop(null) },
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SelectedStopBottomCard(
    stop: StopDto,
    day: DayDto?,
    allStopsInTrip: List<StopDto>,
    onEdit: () -> Unit,
    onClose: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val badgeColor = parseHexColor(getDayColorHex(day?.dayIndex, day?.color))
    val stopIndex = remember(stop.id, stop.dayId, allStopsInTrip) {
        if (stop.dayId == null) {
            null
        } else {
            val bucket = allStopsInTrip
                .filter { it.dayId == stop.dayId }
                .sortedWith(compareBy<StopDto>({ it.position }, { it.startTime ?: "" }, { it.createdAt }))
            val idx = bucket.indexOfFirst { it.id == stop.id }
            if (idx >= 0) idx + 1 else null
        }
    }

    EditorialCard(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(14.dp),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Box(
                    modifier = Modifier
                        .padding(top = 2.dp)
                        .size(30.dp)
                        .clip(CircleShape)
                        .background(badgeColor),
                    contentAlignment = Alignment.Center,
                ) {
                    if (stopIndex == null) {
                        Icon(
                            imageVector = Icons.Rounded.Inbox,
                            contentDescription = "Inbox stop",
                            tint = Color(0xFF060D1A),
                            modifier = Modifier.size(16.dp),
                        )
                    } else {
                        Text(
                            text = stopIndex.toString(),
                            color = Color(0xFF060D1A),
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold,
                        )
                    }
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        text = stop.name,
                        color = palette.textPrimary,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )

                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        LiquidGlassBadge(
                            label = stopCategoryLabel(stop.category),
                            color = badgeColor,
                        )
                        if (day != null) {
                            LiquidGlassBadge(
                                label = "Day ${day.dayIndex + 1}",
                                color = badgeColor,
                            )
                        }
                        if (!stop.startTime.isNullOrBlank()) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(3.dp),
                                modifier = Modifier.padding(top = 2.dp),
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Schedule,
                                    contentDescription = null,
                                    tint = palette.textMuted,
                                    modifier = Modifier.size(13.dp),
                                )
                                Text(
                                    text = stop.startTime,
                                    color = palette.textSecondary,
                                    fontSize = 12.sp,
                                )
                            }
                        }
                    }

                    if (!stop.address.isNullOrBlank()) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Place,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(13.dp),
                            )
                            Text(
                                text = stop.address,
                                color = palette.textMuted,
                                fontSize = 12.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }
                }

                IconButton(
                    onClick = onClose,
                    modifier = Modifier.size(30.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Close stop preview",
                        tint = palette.textMuted,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End,
            ) {
                LiquidGlassButton(
                    onClick = onEdit,
                    primary = true,
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 9.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Edit,
                        contentDescription = null,
                        modifier = Modifier.size(15.dp),
                    )
                    Spacer(modifier = Modifier.width(2.dp))
                    Text(
                        text = "Edit Stop",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }
    }
}

@Composable
private fun MapDayFilterChip(
    label: String,
    selected: Boolean,
    dotColor: Color?,
    onClick: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = Modifier
            .clip(CircleShape)
            .background(if (selected) palette.accentSurface else Color.Transparent)
            .border(
                width = 1.dp,
                color = if (selected) palette.accent.copy(alpha = 0.75f) else Color.Transparent,
                shape = CircleShape,
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        if (dotColor != null) {
            Box(
                modifier = Modifier
                    .size(7.dp)
                    .clip(CircleShape)
                    .background(dotColor),
            )
        }
        Text(
            text = label,
            color = if (selected) palette.accent else palette.textPrimary,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            maxLines = 1,
        )
    }
}
