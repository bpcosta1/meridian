package app.meridian.android.ui.workspace

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddLocationAlt
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CenterFocusStrong
import androidx.compose.material.icons.rounded.Checklist
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.DarkMode
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.util.formatDateShort
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.core.util.initialsFromName
import app.meridian.android.core.util.parseHexColor
import app.meridian.android.core.util.stopCategoryLabel
import app.meridian.android.ui.budget.BudgetTab
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassPanel
import app.meridian.android.ui.glass.LiquidGlassPill
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.ingest.SmartIngestSheet
import app.meridian.android.ui.itinerary.ItineraryTab
import app.meridian.android.ui.itinerary.StopDetailSheet
import app.meridian.android.ui.lists.ListsTab
import app.meridian.android.ui.map.MeridianMapView
import app.meridian.android.ui.map.rememberMeridianMapController
import app.meridian.android.ui.theme.LocalMeridianColors
import app.meridian.android.ui.trips.AccountSettingsSheet
import app.meridian.android.ui.trips.CreateTripSheet
import app.meridian.android.ui.trips.TripSwitcherSheet
import app.meridian.android.ui.wallet.WalletTab
import io.github.fletchmckee.liquid.rememberLiquidState
import kotlinx.coroutines.delay
import org.maplibre.android.geometry.LatLng
import kotlin.math.roundToInt

@Composable
fun TripWorkspaceScreen(
    viewModel: TripWorkspaceViewModel,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val uiState by viewModel.uiState.collectAsState()
    val session by viewModel.sessionStore.sessionState.collectAsState()

    val liquidState = rememberLiquidState()
    val mapController = rememberMeridianMapController()

    var sheetExpanded by remember { mutableStateOf(false) }
    var showTripSwitcher by remember { mutableStateOf(false) }
    var showCreateTrip by remember { mutableStateOf(false) }
    var showIngestSheet by remember { mutableStateOf(false) }
    var showAccountSheet by remember { mutableStateOf(false) }

    val bundle = uiState.bundle
    val trip = bundle?.trip
    val days = remember(bundle?.days) { bundle?.days.orEmpty().sortedBy { it.dayIndex } }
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
        if (uiState.activeTripId != null) {
            mapController.fitStops(visibleStops, tripCenter)
        }
    }

    LaunchedEffect(uiState.statusMessage) {
        if (uiState.statusMessage != null) {
            delay(3200)
            viewModel.clearStatusMessage()
        }
    }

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
                darkTheme = session.darkTheme,
                dropPinMode = uiState.dropPinMode,
                tripCenter = tripCenter,
                controller = mapController,
                modifier = Modifier.fillMaxSize(),
                onSelectStop = { stopId ->
                    viewModel.selectStop(stopId)
                    if (stopId != null) {
                        val tapped = allStops.firstOrNull { it.id == stopId }
                        if (tapped?.lat != null && tapped.lng != null) {
                            mapController.flyTo(tapped.lat, tapped.lng)
                        }
                    }
                },
                onDropPin = { lat, lng ->
                    viewModel.dropPinAt(lat, lng)
                },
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
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    LiquidGlassPill(
                        modifier = Modifier
                            .weight(1f, fill = false)
                            .clickable { showTripSwitcher = true },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Explore,
                                contentDescription = null,
                                tint = palette.accent,
                                modifier = Modifier.size(18.dp),
                            )
                            Text(
                                text = trip?.title ?: "Select Trip",
                                color = palette.textPrimary,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 14.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.widthIn(max = 170.dp),
                            )
                            Icon(
                                imageVector = Icons.Rounded.ExpandMore,
                                contentDescription = "Switch trip",
                                tint = palette.textMuted,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }

                    Spacer(modifier = Modifier.size(8.dp))

                    LiquidGlassPill(
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .padding(horizontal = 6.dp)
                                    .size(8.dp)
                                    .clip(CircleShape)
                                    .background(if (uiState.wsConnected) palette.success else palette.warning),
                            )

                            if (uiState.presence.size > 1) {
                                Text(
                                    text = "${uiState.presence.size}",
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = palette.textSecondary,
                                    modifier = Modifier.padding(end = 4.dp),
                                )
                            }

                            if (trip != null) {
                                IconButton(
                                    onClick = { showIngestSheet = true },
                                    modifier = Modifier.size(34.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.AutoAwesome,
                                        contentDescription = "Smart Ingest",
                                        tint = palette.accent,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }

                            IconButton(
                                onClick = { viewModel.toggleDarkTheme(!session.darkTheme) },
                                modifier = Modifier.size(34.dp),
                            ) {
                                Icon(
                                    imageVector = if (session.darkTheme) {
                                        Icons.Rounded.LightMode
                                    } else {
                                        Icons.Rounded.DarkMode
                                    },
                                    contentDescription = "Toggle theme",
                                    tint = palette.textPrimary,
                                    modifier = Modifier.size(18.dp),
                                )
                            }

                            IconButton(
                                onClick = { showAccountSheet = true },
                                modifier = Modifier.size(34.dp),
                            ) {
                                val initials = session.user?.name?.let(::initialsFromName)
                                if (initials != null) {
                                    Box(
                                        modifier = Modifier
                                            .size(26.dp)
                                            .clip(CircleShape)
                                            .background(palette.accentSurface)
                                            .border(1.dp, palette.accent.copy(alpha = 0.6f), CircleShape),
                                        contentAlignment = Alignment.Center,
                                    ) {
                                        Text(
                                            text = initials,
                                            color = palette.accent,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                        )
                                    }
                                } else {
                                    Icon(
                                        imageVector = Icons.Rounded.Person,
                                        contentDescription = "Account",
                                        tint = palette.textPrimary,
                                        modifier = Modifier.size(18.dp),
                                    )
                                }
                            }
                        }
                    }
                }

                // Day Scrubber + Weather Row
                if (bundle != null) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        LiquidGlassPill(
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 6.dp, vertical = 5.dp),
                        ) {
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                DayFilterChip(
                                    label = "All",
                                    selected = uiState.activeDayFilter == DayFilter.All,
                                    dotColor = null,
                                    onClick = { viewModel.selectDayFilter(DayFilter.All) },
                                )

                                val inboxCount = allStops.count { it.dayId == null }
                                DayFilterChip(
                                    label = "Inbox ($inboxCount)",
                                    selected = uiState.activeDayFilter == DayFilter.Inbox,
                                    dotColor = Color(0xFF94A3B8),
                                    onClick = { viewModel.selectDayFilter(DayFilter.Inbox) },
                                )

                                days.forEach { day ->
                                    val dayColor = parseHexColor(getDayColorHex(day.dayIndex, day.color))
                                    val dateHint = formatDateShort(day.date)
                                    val chipLabel = if (dateHint.isNotBlank()) {
                                        "Day ${day.dayIndex + 1} $dateHint"
                                    } else {
                                        "Day ${day.dayIndex + 1}"
                                    }
                                    DayFilterChip(
                                        label = chipLabel,
                                        selected = (uiState.activeDayFilter as? DayFilter.Day)?.dayId == day.id,
                                        dotColor = dayColor,
                                        onClick = { viewModel.selectDayFilter(DayFilter.Day(day.id)) },
                                    )
                                }

                                Box(
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .clickable { viewModel.addDay() }
                                        .padding(horizontal = 8.dp, vertical = 4.dp),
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

                        val activeDayDate = (uiState.activeDayFilter as? DayFilter.Day)?.let { df ->
                            days.firstOrNull { it.id == df.dayId }?.date?.take(10)
                        }
                        val weatherDay = uiState.weather.firstOrNull { day ->
                            activeDayDate != null && day.date.take(10) == activeDayDate
                        } ?: uiState.weather.firstOrNull()

                        if (weatherDay?.tempMaxC != null && weatherDay.tempMinC != null) {
                            LiquidGlassPill(
                                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 7.dp),
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.WbSunny,
                                        contentDescription = null,
                                        tint = palette.warning,
                                        modifier = Modifier.size(14.dp),
                                    )
                                    Text(
                                        text = "${weatherDay.tempMinC.roundToInt()} / ${weatherDay.tempMaxC.roundToInt()}C",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = palette.textPrimary,
                                    )
                                }
                            }
                        }
                    }
                }

                AnimatedVisibility(
                    visible = uiState.isOfflineBanner,
                    enter = fadeIn(),
                    exit = fadeOut(),
                ) {
                    LiquidGlassPill(
                        tint = palette.warning.copy(alpha = 0.24f),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.CloudOff,
                                contentDescription = null,
                                tint = palette.warning,
                                modifier = Modifier.size(14.dp),
                            )
                            Text(
                                text = "Offline - showing cached trip data",
                                color = palette.warning,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                            )
                        }
                    }
                }

                AnimatedVisibility(
                    visible = uiState.dropPinMode,
                    enter = fadeIn(),
                    exit = fadeOut(),
                ) {
                    LiquidGlassPill(
                        tint = palette.accentSurface,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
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
                                    .clickable { viewModel.toggleDropPinMode() },
                            )
                        }
                    }
                }

                // Quick Preview Pill when a pin is selected while the sheet is collapsed
                AnimatedVisibility(
                    visible = selectedStop != null && !sheetExpanded,
                    enter = fadeIn(),
                    exit = fadeOut(),
                ) {
                    selectedStop?.let { stop ->
                        LiquidGlassPill(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { viewModel.openStopEditor(stop) },
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = stop.name,
                                        color = palette.textPrimary,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 14.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    val sub = listOfNotNull(
                                        stopCategoryLabel(stop.category),
                                        stop.startTime,
                                        stop.address,
                                    ).joinToString(" - ")
                                    Text(
                                        text = sub,
                                        color = palette.textMuted,
                                        fontSize = 11.sp,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    LiquidGlassBadge(label = "Edit", color = palette.accent)
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = "Clear selection",
                                        tint = palette.textMuted,
                                        modifier = Modifier
                                            .size(18.dp)
                                            .clickable { viewModel.selectStop(null) },
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // Floating Map Controls Pill (visible when bottom dock is collapsed)
            if (!sheetExpanded) {
                LiquidGlassPill(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .navigationBarsPadding()
                        .padding(end = 12.dp, bottom = 84.dp),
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
                            onClick = { viewModel.toggleDropPinMode() },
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
            }

            // Status / Feedback Snackbar Pill
            AnimatedVisibility(
                visible = uiState.statusMessage != null,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(bottom = if (sheetExpanded) 16.dp else 136.dp, start = 16.dp, end = 16.dp),
            ) {
                uiState.statusMessage?.let { msg ->
                    LiquidGlassPill(
                        tint = palette.glassStrongTint,
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                    ) {
                        Text(
                            text = msg,
                            color = palette.textPrimary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                        )
                    }
                }
            }

            // Bottom Dock / Expandable Liquid Glass Sheet
            Box(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .navigationBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
            ) {
                when {
                    uiState.isLoading && bundle == null -> {
                        LiquidGlassPill(
                            modifier = Modifier.align(Alignment.Center),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 10.dp),
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    strokeWidth = 2.dp,
                                    color = palette.accent,
                                )
                                Text(
                                    text = "Loading trip...",
                                    color = palette.textPrimary,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Medium,
                                )
                            }
                        }
                    }

                    bundle == null -> {
                        LiquidGlassPanel(
                            modifier = Modifier.fillMaxWidth(),
                            strong = true,
                        ) {
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                Text(
                                    text = "No trips yet",
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = palette.textPrimary,
                                )
                                Text(
                                    text = "Create your first itinerary to start pinning places on the map.",
                                    fontSize = 13.sp,
                                    color = palette.textSecondary,
                                )
                                LiquidGlassButton(
                                    onClick = { showCreateTrip = true },
                                    primary = true,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Add,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp),
                                    )
                                    Text("Create Trip", fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }
                    }

                    !sheetExpanded -> {
                        LiquidGlassPill(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { sheetExpanded = true },
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                    modifier = Modifier.weight(1f),
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.KeyboardArrowUp,
                                        contentDescription = "Open sheet",
                                        tint = palette.accent,
                                        modifier = Modifier.size(20.dp),
                                    )
                                    Column {
                                        Text(
                                            text = uiState.activeTab.label,
                                            color = palette.textPrimary,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 14.sp,
                                        )
                                        Text(
                                            text = "${visibleStops.size} stops - ${bundle.bookings.size} bookings",
                                            color = palette.textMuted,
                                            fontSize = 11.sp,
                                        )
                                    }
                                }

                                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                    WorkspaceTab.entries.forEach { tab ->
                                        val isCurrent = uiState.activeTab == tab
                                        Box(
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(
                                                    if (isCurrent) palette.accentSurface else Color.Transparent,
                                                )
                                                .clickable {
                                                    viewModel.selectTab(tab)
                                                    sheetExpanded = true
                                                }
                                                .padding(7.dp),
                                        ) {
                                            Icon(
                                                imageVector = tabIcon(tab),
                                                contentDescription = tab.label,
                                                tint = if (isCurrent) palette.accent else palette.textSecondary,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    else -> {
                        LiquidGlassPanel(
                            modifier = Modifier
                                .fillMaxWidth()
                                .fillMaxHeight(0.74f),
                            strong = true,
                            cornerRadius = 26.dp,
                            contentPadding = PaddingValues(top = 10.dp, bottom = 8.dp),
                        ) {
                            Column(modifier = Modifier.fillMaxSize()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 16.dp, vertical = 4.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.clickable { sheetExpanded = false },
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .clip(CircleShape)
                                                .background(palette.glassCardTint)
                                                .padding(6.dp),
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.KeyboardArrowDown,
                                                contentDescription = "Collapse sheet",
                                                tint = palette.textPrimary,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                        Text(
                                            text = trip?.title ?: "Workspace",
                                            color = palette.textPrimary,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 15.sp,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }

                                    if (uiState.isSyncing) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(16.dp),
                                            strokeWidth = 2.dp,
                                            color = palette.accent,
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(6.dp))

                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp)
                                        .clip(CircleShape)
                                        .background(palette.glassCardTint)
                                        .border(1.dp, palette.glassBorder, CircleShape)
                                        .padding(4.dp),
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    WorkspaceTab.entries.forEach { tab ->
                                        val selected = uiState.activeTab == tab
                                        Row(
                                            modifier = Modifier
                                                .weight(1f)
                                                .clip(CircleShape)
                                                .background(
                                                    if (selected) palette.accentSurface else Color.Transparent,
                                                )
                                                .clickable { viewModel.selectTab(tab) }
                                                .padding(vertical = 8.dp),
                                            horizontalArrangement = Arrangement.spacedBy(
                                                4.dp,
                                                Alignment.CenterHorizontally,
                                            ),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Icon(
                                                imageVector = tabIcon(tab),
                                                contentDescription = null,
                                                tint = if (selected) palette.accent else palette.textMuted,
                                                modifier = Modifier.size(15.dp),
                                            )
                                            Text(
                                                text = tab.label,
                                                color = if (selected) palette.accent else palette.textSecondary,
                                                fontSize = 11.sp,
                                                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                                maxLines = 1,
                                            )
                                        }
                                    }
                                }

                                Spacer(modifier = Modifier.height(8.dp))

                                Box(
                                    modifier = Modifier
                                        .weight(1f)
                                        .fillMaxWidth(),
                                ) {
                                    when (uiState.activeTab) {
                                        WorkspaceTab.ITINERARY -> ItineraryTab(
                                            bundle = bundle,
                                            activeDayFilter = uiState.activeDayFilter,
                                            selectedStopId = uiState.selectedStopId,
                                            route = uiState.route,
                                            geoQuery = uiState.geoQuery,
                                            geoResults = uiState.geoResults,
                                            isSearchingGeo = uiState.isSearchingGeo,
                                            onGeoQueryChange = viewModel::updateGeoQuery,
                                            onAddPlace = viewModel::addPlaceToTrip,
                                            onSelectStop = { stop ->
                                                viewModel.selectStop(stop.id)
                                                if (stop.lat != null && stop.lng != null) {
                                                    mapController.flyTo(stop.lat, stop.lng)
                                                }
                                            },
                                            onOpenStopEditor = viewModel::openStopEditor,
                                            onToggleVisited = viewModel::toggleStopVisited,
                                            onMoveStopUp = viewModel::moveStopUp,
                                            onMoveStopDown = viewModel::moveStopDown,
                                            onOptimizeDay = viewModel::optimizeActiveDay,
                                        )

                                        WorkspaceTab.WALLET -> WalletTab(
                                            bookings = bundle.bookings,
                                            defaultCurrency = bundle.trip.currency,
                                            onCreateBooking = viewModel::createBooking,
                                            onDeleteBooking = viewModel::deleteBooking,
                                        )

                                        WorkspaceTab.BUDGET -> BudgetTab(
                                            trip = bundle.trip,
                                            members = bundle.members,
                                            expenses = bundle.expenses,
                                            summary = uiState.expenseSummary,
                                            onCreateExpense = viewModel::createExpense,
                                            onDeleteExpense = viewModel::deleteExpense,
                                            onToggleSplitSettled = viewModel::toggleSplitSettled,
                                        )

                                        WorkspaceTab.LISTS -> ListsTab(
                                            checklists = bundle.checklists,
                                            onCreateChecklist = viewModel::createChecklist,
                                            onDeleteChecklist = viewModel::deleteChecklist,
                                            onAddItem = viewModel::addChecklistItem,
                                            onToggleItem = viewModel::toggleChecklistItem,
                                            onDeleteItem = viewModel::deleteChecklistItem,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        uiState.editingStop?.let { stop ->
            StopDetailSheet(
                stop = stop,
                days = days,
                onDismiss = viewModel::closeStopEditor,
                onSave = viewModel::saveStop,
                onDelete = viewModel::deleteStop,
            )
        }

        if (showIngestSheet && trip != null) {
            SmartIngestSheet(
                days = days,
                defaultDayId = (uiState.activeDayFilter as? DayFilter.Day)?.dayId,
                onPreview = viewModel::previewIngest,
                onCommit = viewModel::commitIngest,
                onDismiss = { showIngestSheet = false },
            )
        }

        if (showTripSwitcher) {
            TripSwitcherSheet(
                trips = uiState.trips,
                activeTripId = uiState.activeTripId,
                onSelectTrip = { id ->
                    viewModel.selectTrip(id)
                    showTripSwitcher = false
                },
                onDuplicateTrip = { id ->
                    viewModel.duplicateTrip(id)
                },
                onOpenCreateTrip = {
                    showTripSwitcher = false
                    showCreateTrip = true
                },
                onDismiss = { showTripSwitcher = false },
            )
        }

        if (showCreateTrip) {
            CreateTripSheet(
                defaultCurrency = session.user?.homeCurrency ?: "USD",
                onCreateTrip = { body ->
                    viewModel.createTrip(body)
                },
                onDismiss = { showCreateTrip = false },
            )
        }

        if (showAccountSheet) {
            AccountSettingsSheet(
                session = session,
                lastSyncedAt = bundle?.lastSyncedAt,
                onSyncNow = viewModel::refreshSync,
                onUpdateServerUrl = viewModel::updateServerUrl,
                onToggleDarkTheme = viewModel::toggleDarkTheme,
                onLogout = {
                    showAccountSheet = false
                    viewModel.logout()
                },
                onDismiss = { showAccountSheet = false },
            )
        }
    }
}

@Composable
private fun DayFilterChip(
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
                color = if (selected) palette.accent.copy(alpha = 0.7f) else Color.Transparent,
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

private fun tabIcon(tab: WorkspaceTab): ImageVector = when (tab) {
    WorkspaceTab.ITINERARY -> Icons.Rounded.Map
    WorkspaceTab.WALLET -> Icons.Rounded.ConfirmationNumber
    WorkspaceTab.BUDGET -> Icons.Rounded.AccountBalanceWallet
    WorkspaceTab.LISTS -> Icons.Rounded.Checklist
}
