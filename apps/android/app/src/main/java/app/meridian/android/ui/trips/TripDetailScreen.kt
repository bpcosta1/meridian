package app.meridian.android.ui.trips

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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AcUnit
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Cloud
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Grain
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.material.icons.rounded.Map
import androidx.compose.material.icons.rounded.Sync
import androidx.compose.material.icons.rounded.Thunderstorm
import androidx.compose.material.icons.rounded.WbSunny
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.remember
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
import app.meridian.android.core.network.ChecklistItemDto
import app.meridian.android.core.network.CreateBookingBody
import app.meridian.android.core.network.CreateChecklistBody
import app.meridian.android.core.network.CreateExpenseBody
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.GeoPlaceDto
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.network.WeatherDayDto
import app.meridian.android.core.sync.TripBundle
import app.meridian.android.core.util.coverUrlForTrip
import app.meridian.android.core.util.formatDateShort
import app.meridian.android.core.util.formatMoney
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.core.util.initialsFromName
import app.meridian.android.core.util.parseHexColor
import app.meridian.android.core.util.weatherCodeSummary
import app.meridian.android.ui.budget.BudgetTab
import app.meridian.android.ui.glass.EditorialCard
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCircleButton
import app.meridian.android.ui.glass.LiquidGlassFloatingButton
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.itinerary.ItineraryTab
import app.meridian.android.ui.lists.ListsTab
import app.meridian.android.ui.theme.EditorialSerif
import app.meridian.android.ui.theme.LocalMeridianColors
import app.meridian.android.ui.wallet.WalletTab
import app.meridian.android.ui.workspace.DayFilter
import app.meridian.android.ui.workspace.WorkspaceUiState
import coil.compose.AsyncImage
import io.github.fletchmckee.liquid.liquefiable
import io.github.fletchmckee.liquid.rememberLiquidState
import java.util.Locale
import kotlin.math.roundToInt

enum class TripDetailTab(val label: String) {
    OVERVIEW("Overview"),
    ITINERARY("Itinerary"),
    WALLET("Wallet"),
    BUDGET("Budget"),
    LISTS("Lists"),
}

@Composable
fun TripDetailScreen(
    uiState: WorkspaceUiState,
    selectedTab: TripDetailTab,
    onSelectTab: (TripDetailTab) -> Unit,
    onBack: () -> Unit,
    onOpenMap: (DayFilter) -> Unit,
    onOpenIngest: () -> Unit,
    onDuplicateTrip: (String) -> Unit,
    onRefreshSync: () -> Unit,
    onSelectDayFilter: (DayFilter) -> Unit,
    onAddDay: () -> Unit,
    onDeleteDay: (String) -> Unit,
    onGeoQueryChange: (String) -> Unit,
    onAddPlace: (GeoPlaceDto) -> Unit,
    onSelectStop: (StopDto) -> Unit,
    onOpenStopEditor: (StopDto) -> Unit,
    onToggleVisited: (StopDto) -> Unit,
    onMoveStopUp: (StopDto) -> Unit,
    onMoveStopDown: (StopDto) -> Unit,
    onOptimizeDay: () -> Unit,
    onCreateBooking: suspend (CreateBookingBody) -> Result<Unit>,
    onDeleteBooking: (String) -> Unit,
    onCreateExpense: suspend (CreateExpenseBody) -> Result<Unit>,
    onDeleteExpense: (String) -> Unit,
    onToggleSplitSettled: (String, String, Boolean) -> Unit,
    onCreateChecklist: suspend (CreateChecklistBody) -> Result<Unit>,
    onDeleteChecklist: (String) -> Unit,
    onAddChecklistItem: (String, String) -> Unit,
    onToggleChecklistItem: (String, ChecklistItemDto) -> Unit,
    onDeleteChecklistItem: (String, String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val bundle = uiState.bundle

    if (bundle == null) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(palette.background)
                .statusBarsPadding()
                .padding(16.dp),
        ) {
            LiquidGlassCircleButton(
                onClick = onBack,
                icon = Icons.AutoMirrored.Rounded.ArrowBack,
                contentDescription = "Back",
                modifier = Modifier.align(Alignment.TopStart),
            )
            Column(
                modifier = Modifier.align(Alignment.Center),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (uiState.isLoading) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(28.dp),
                        strokeWidth = 2.5.dp,
                        color = palette.accent,
                    )
                    Text(
                        text = "Loading trip...",
                        color = palette.textSecondary,
                        fontSize = 14.sp,
                    )
                } else {
                    Text(
                        text = "Trip not available",
                        color = palette.textPrimary,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                    LiquidGlassButton(onClick = onBack, primary = true) {
                        Text("Back to Trips", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
        }
        return
    }

    val trip = bundle.trip
    val heroLiquidState = rememberLiquidState()
    val sortedDays = remember(bundle.days) { bundle.days.sortedBy { it.dayIndex } }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background),
    ) {
        // Destination Hero Photo + Liquid Glass Controls
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(270.dp)
                .align(Alignment.TopCenter),
        ) {
            CompositionLocalProvider(LocalLiquidState provides heroLiquidState) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .liquefiable(heroLiquidState),
                ) {
                    AsyncImage(
                        model = coverUrlForTrip(trip.title, trip.destination, trip.coverImageUrl),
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
                                        Color.Black.copy(alpha = 0.45f),
                                        Color.Black.copy(alpha = 0.14f),
                                        Color.Black.copy(alpha = 0.78f),
                                    ),
                                ),
                            ),
                    )
                }

                // Top Bar Controls
                Row(
                    modifier = Modifier
                        .align(Alignment.TopCenter)
                        .fillMaxWidth()
                        .statusBarsPadding()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    LiquidGlassCircleButton(
                        onClick = onBack,
                        icon = Icons.AutoMirrored.Rounded.ArrowBack,
                        contentDescription = "Back",
                    )

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        LiquidGlassCircleButton(
                            onClick = onOpenIngest,
                            icon = Icons.Rounded.AutoAwesome,
                            contentDescription = "Smart Ingest",
                        )
                        LiquidGlassCircleButton(
                            onClick = { onDuplicateTrip(trip.id) },
                            icon = Icons.Rounded.ContentCopy,
                            contentDescription = "Duplicate Trip",
                        )
                        LiquidGlassCircleButton(
                            onClick = onRefreshSync,
                            icon = Icons.Rounded.Sync,
                            contentDescription = "Sync Trip",
                            iconTint = if (uiState.isSyncing) palette.accent else null,
                        )
                    }
                }

                // Bottom Hero Title + Open Map Floating Action
                Row(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .padding(start = 18.dp, end = 18.dp, bottom = 36.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Bottom,
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = trip.title,
                            fontFamily = EditorialSerif,
                            fontSize = 28.sp,
                            lineHeight = 32.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                        val startFmt = formatDateShort(trip.startDate)
                        val endFmt = formatDateShort(trip.endDate)
                        val dateRange = when {
                            startFmt.isNotBlank() && endFmt.isNotBlank() -> "$startFmt - $endFmt"
                            startFmt.isNotBlank() -> startFmt
                            endFmt.isNotBlank() -> endFmt
                            else -> ""
                        }
                        val subline = listOfNotNull(
                            trip.destination?.takeIf { it.isNotBlank() },
                            dateRange.takeIf { it.isNotBlank() },
                        ).joinToString(" - ")
                        if (subline.isNotBlank()) {
                            Text(
                                text = subline,
                                color = Color.White.copy(alpha = 0.88f),
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                    }

                    Spacer(modifier = Modifier.width(12.dp))

                    LiquidGlassFloatingButton(
                        onClick = { onOpenMap(uiState.activeDayFilter) },
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Map,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                        )
                        Text(
                            text = "Open Map",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
        }

        // Solid Rounded Content Sheet
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = 246.dp)
                .clip(RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp))
                .background(palette.background),
        ) {
            // Collaborators & Live Sync Metadata Row
            TripMetadataRow(
                bundle = bundle,
                wsConnected = uiState.wsConnected,
                isSyncing = uiState.isSyncing,
                isOffline = uiState.isOfflineBanner,
            )

            // Editorial Underline Tab Bar
            EditorialTabBar(
                selectedTab = selectedTab,
                onSelectTab = onSelectTab,
            )

            // Active Tab Content (single vertical scroll container per tab)
            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
            ) {
                when (selectedTab) {
                    TripDetailTab.OVERVIEW -> {
                        TripOverviewTab(
                            uiState = uiState,
                            bundle = bundle,
                            sortedDays = sortedDays,
                            onOpenMap = onOpenMap,
                            onSelectTab = onSelectTab,
                            onOpenIngest = onOpenIngest,
                            onSelectDayFilter = onSelectDayFilter,
                            onAddDay = onAddDay,
                            onDeleteDay = onDeleteDay,
                        )
                    }

                    TripDetailTab.ITINERARY -> {
                        ItineraryTab(
                            bundle = bundle,
                            activeDayFilter = uiState.activeDayFilter,
                            selectedStopId = uiState.selectedStopId,
                            route = uiState.route,
                            geoQuery = uiState.geoQuery,
                            geoResults = uiState.geoResults,
                            isSearchingGeo = uiState.isSearchingGeo,
                            onGeoQueryChange = onGeoQueryChange,
                            onAddPlace = onAddPlace,
                            onSelectStop = onSelectStop,
                            onOpenStopEditor = onOpenStopEditor,
                            onToggleVisited = onToggleVisited,
                            onMoveStopUp = onMoveStopUp,
                            onMoveStopDown = onMoveStopDown,
                            onOptimizeDay = onOptimizeDay,
                            onSelectDayFilter = onSelectDayFilter,
                            onAddDay = onAddDay,
                            onDeleteDay = onDeleteDay,
                        )
                    }

                    TripDetailTab.WALLET -> {
                        WalletTab(
                            bookings = bundle.bookings,
                            defaultCurrency = trip.currency,
                            onCreateBooking = onCreateBooking,
                            onDeleteBooking = onDeleteBooking,
                        )
                    }

                    TripDetailTab.BUDGET -> {
                        BudgetTab(
                            trip = trip,
                            members = bundle.members,
                            expenses = bundle.expenses,
                            summary = uiState.expenseSummary,
                            onCreateExpense = onCreateExpense,
                            onDeleteExpense = onDeleteExpense,
                            onToggleSplitSettled = onToggleSplitSettled,
                        )
                    }

                    TripDetailTab.LISTS -> {
                        ListsTab(
                            checklists = bundle.checklists,
                            onCreateChecklist = onCreateChecklist,
                            onDeleteChecklist = onDeleteChecklist,
                            onAddItem = onAddChecklistItem,
                            onToggleItem = onToggleChecklistItem,
                            onDeleteItem = onDeleteChecklistItem,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TripMetadataRow(
    bundle: TripBundle,
    wsConnected: Boolean,
    isSyncing: Boolean,
    isOffline: Boolean,
) {
    val palette = LocalMeridianColors.current
    val members = bundle.members
    val displayMembers = members.take(4)

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 18.dp, vertical = 14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (displayMembers.isNotEmpty()) {
                Box(modifier = Modifier.height(28.dp)) {
                    displayMembers.forEachIndexed { idx, member ->
                        Box(
                            modifier = Modifier
                                .offset(x = (idx * 18).dp)
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(palette.accentSurface)
                                .border(1.5.dp, palette.background, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = initialsFromName(member.name),
                                color = palette.accent,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                    if (members.size > 4) {
                        Box(
                            modifier = Modifier
                                .offset(x = (4 * 18).dp)
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(palette.surface)
                                .border(1.5.dp, palette.borderSubtle, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = "+${members.size - 4}",
                                color = palette.textSecondary,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
                val trailingWidth = ((displayMembers.size + if (members.size > 4) 1 else 0) * 18).dp
                Spacer(modifier = Modifier.width(trailingWidth))
            }

            val count = members.size.coerceAtLeast(1)
            Text(
                text = "$count traveler${if (count == 1) "" else "s"}",
                color = palette.textSecondary,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
            )
        }

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            if (isOffline) {
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(palette.warning.copy(alpha = 0.14f))
                        .padding(horizontal = 8.dp, vertical = 3.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CloudOff,
                        contentDescription = null,
                        tint = palette.warning,
                        modifier = Modifier.size(12.dp),
                    )
                    Text(
                        text = "Offline",
                        color = palette.warning,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            } else {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(if (wsConnected) palette.success else palette.warning),
                )
                Text(
                    text = when {
                        isSyncing -> "Syncing"
                        wsConnected -> "Live"
                        else -> "Cached"
                    },
                    color = palette.textSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                )
            }
        }
    }
}

@Composable
private fun EditorialTabBar(
    selectedTab: TripDetailTab,
    onSelectTab: (TripDetailTab) -> Unit,
) {
    val palette = LocalMeridianColors.current
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp),
        ) {
            TripDetailTab.entries.forEach { tab ->
                val selected = tab == selectedTab
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clickable { onSelectTab(tab) },
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        text = tab.label,
                        color = if (selected) palette.textPrimary else palette.textMuted,
                        fontSize = 12.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(vertical = 10.dp, horizontal = 2.dp),
                    )
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 6.dp)
                            .height(2.5.dp)
                            .clip(CircleShape)
                            .background(if (selected) palette.inkPrimary else Color.Transparent),
                    )
                }
            }
        }
        HorizontalDivider(color = palette.borderSubtle, thickness = 1.dp)
    }
}

@Composable
private fun TripOverviewTab(
    uiState: WorkspaceUiState,
    bundle: TripBundle,
    sortedDays: List<DayDto>,
    onOpenMap: (DayFilter) -> Unit,
    onSelectTab: (TripDetailTab) -> Unit,
    onOpenIngest: () -> Unit,
    onSelectDayFilter: (DayFilter) -> Unit,
    onAddDay: () -> Unit,
    onDeleteDay: (String) -> Unit,
) {
    val palette = LocalMeridianColors.current
    val trip = bundle.trip
    val stopsByDayId = remember(bundle.stops) {
        bundle.stops
            .groupBy { it.dayId }
            .mapValues { (_, list) ->
                list.sortedWith(
                    compareBy<StopDto>({ it.position }, { it.startTime ?: "" }, { it.createdAt }),
                )
            }
    }
    val visitedCount = remember(bundle.stops) { bundle.stops.count { it.visited } }
    val budgetCurrency = uiState.expenseSummary?.tripBudget?.currency ?: trip.currency
    val budgetCents = uiState.expenseSummary?.tripBudget?.budgetCents ?: trip.budgetCents
    val spentCents = uiState.expenseSummary?.tripBudget?.spentInTripCurrencyCents
        ?: bundle.expenses
            .filter { it.currency.equals(budgetCurrency, ignoreCase = true) }
            .sumOf { it.amountCents }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .navigationBarsPadding()
            .padding(horizontal = 16.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Inside this Trip Quick-Action Strip
        EditorialCard(
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(14.dp),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = "Inside this Trip",
                    color = palette.textSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                ) {
                    QuickActionItem(
                        label = "Detail Map",
                        icon = Icons.Rounded.Map,
                        onClick = { onOpenMap(DayFilter.All) },
                        modifier = Modifier.weight(1f),
                    )
                    QuickActionItem(
                        label = "Itinerary",
                        icon = Icons.Rounded.Explore,
                        onClick = { onSelectTab(TripDetailTab.ITINERARY) },
                        modifier = Modifier.weight(1f),
                    )
                    QuickActionItem(
                        label = "Wallet",
                        icon = Icons.Rounded.ConfirmationNumber,
                        onClick = { onSelectTab(TripDetailTab.WALLET) },
                        modifier = Modifier.weight(1f),
                    )
                    QuickActionItem(
                        label = "Budget",
                        icon = Icons.Rounded.AccountBalanceWallet,
                        onClick = { onSelectTab(TripDetailTab.BUDGET) },
                        modifier = Modifier.weight(1f),
                    )
                    QuickActionItem(
                        label = "Paste",
                        icon = Icons.Rounded.AutoAwesome,
                        onClick = onOpenIngest,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
        }

        // Trip Subtitle
        if (!trip.subtitle.isNullOrBlank()) {
            EditorialCard(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(14.dp),
            ) {
                Text(
                    text = trip.subtitle,
                    color = palette.textSecondary,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                )
            }
        }

        // Quick Summary Stats (2x2 Grid)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OverviewStatCard(
                    label = "Stops",
                    value = bundle.stops.size.toString(),
                    modifier = Modifier.weight(1f),
                )
                OverviewStatCard(
                    label = "Visited",
                    value = "$visitedCount / ${bundle.stops.size}",
                    accentColor = palette.success,
                    modifier = Modifier.weight(1f),
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OverviewStatCard(
                    label = "Bookings",
                    value = bundle.bookings.size.toString(),
                    modifier = Modifier.weight(1f),
                )
                val budgetValue = if (budgetCents != null && budgetCents > 0) {
                    "${formatMoney(spentCents, budgetCurrency)} / ${formatMoney(budgetCents, budgetCurrency)}"
                } else {
                    formatMoney(spentCents, budgetCurrency)
                }
                OverviewStatCard(
                    label = if (budgetCents != null && budgetCents > 0) "Spent / Budget" else "Spent",
                    value = budgetValue,
                    accentColor = if (budgetCents != null && spentCents > budgetCents) palette.danger else null,
                    modifier = Modifier.weight(1f),
                )
            }
        }

        // Open-Meteo Daily Forecast Strip
        if (uiState.weather.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Weather Forecast",
                    color = palette.textPrimary,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    uiState.weather.forEach { day ->
                        WeatherForecastCard(day = day)
                    }
                }
            }
        }

        // Day-by-Day Preview Cards
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Day by Day",
                    color = palette.textPrimary,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold,
                )
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(palette.surface)
                        .border(1.dp, palette.borderSubtle, CircleShape)
                        .clickable(onClick = onAddDay)
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Add,
                        contentDescription = null,
                        tint = palette.accent,
                        modifier = Modifier.size(15.dp),
                    )
                    Text(
                        text = "Add Day",
                        color = palette.textPrimary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }

            if (sortedDays.isEmpty()) {
                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = onAddDay,
                    contentPadding = PaddingValues(16.dp),
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "No itinerary days yet",
                            color = palette.textPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = "Tap to add Day 1 and organize your stops.",
                            color = palette.textMuted,
                            fontSize = 13.sp,
                        )
                    }
                }
            } else {
                sortedDays.forEach { day ->
                    val dayStops = stopsByDayId[day.id].orEmpty()
                    val dayColor = parseHexColor(getDayColorHex(day.dayIndex, day.color))
                    DayPreviewCard(
                        day = day,
                        dayColor = dayColor,
                        stops = dayStops,
                        onClick = {
                            onSelectDayFilter(DayFilter.Day(day.id))
                            onSelectTab(TripDetailTab.ITINERARY)
                        },
                        onOpenDayMap = {
                            onSelectDayFilter(DayFilter.Day(day.id))
                            onOpenMap(DayFilter.Day(day.id))
                        },
                        onDeleteDay = { onDeleteDay(day.id) },
                    )
                }
            }

            val inboxStops = stopsByDayId[null].orEmpty()
            if (inboxStops.isNotEmpty()) {
                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        onSelectDayFilter(DayFilter.Inbox)
                        onSelectTab(TripDetailTab.ITINERARY)
                    },
                    contentPadding = PaddingValues(14.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Inbox,
                                contentDescription = null,
                                tint = palette.textMuted,
                                modifier = Modifier.size(18.dp),
                            )
                            Column {
                                Text(
                                    text = "Unscheduled Inbox",
                                    color = palette.textPrimary,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                                Text(
                                    text = inboxStops.take(2).joinToString(", ") { it.name },
                                    color = palette.textMuted,
                                    fontSize = 12.sp,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        LiquidGlassBadge(label = "${inboxStops.size}")
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun QuickActionItem(
    label: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onClick)
            .padding(vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(palette.background)
                .border(1.dp, palette.borderSubtle, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = palette.accent,
                modifier = Modifier.size(18.dp),
            )
        }
        Text(
            text = label,
            color = palette.textPrimary,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

@Composable
private fun OverviewStatCard(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    accentColor: Color? = null,
) {
    val palette = LocalMeridianColors.current
    EditorialCard(
        modifier = modifier,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = label,
                color = palette.textMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.Medium,
                maxLines = 1,
            )
            Text(
                text = value,
                color = accentColor ?: palette.textPrimary,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun WeatherForecastCard(day: WeatherDayDto) {
    val palette = LocalMeridianColors.current
    val (icon, tint) = weatherIconForCode(day.weatherCode, palette.warning, palette.accent, palette.textSecondary)
    val tempText = if (day.tempMinC != null && day.tempMaxC != null) {
        "${day.tempMinC.roundToInt()} / ${day.tempMaxC.roundToInt()} C"
    } else {
        "-"
    }

    EditorialCard(
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = formatDateShort(day.date).ifBlank { day.date.take(10) },
                color = palette.textMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
            Icon(
                imageVector = icon,
                contentDescription = weatherCodeSummary(day.weatherCode),
                tint = tint,
                modifier = Modifier.size(20.dp),
            )
            Text(
                text = tempText,
                color = palette.textPrimary,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = weatherCodeSummary(day.weatherCode),
                color = palette.textSecondary,
                fontSize = 11.sp,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun DayPreviewCard(
    day: DayDto,
    dayColor: Color,
    stops: List<StopDto>,
    onClick: () -> Unit,
    onOpenDayMap: () -> Unit,
    onDeleteDay: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    EditorialCard(
        modifier = Modifier.fillMaxWidth(),
        onClick = onClick,
        contentPadding = PaddingValues(14.dp),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .clip(CircleShape)
                            .background(dayColor),
                    )
                    val title = buildList {
                        add("Day ${day.dayIndex + 1}")
                        day.title?.takeIf { it.isNotBlank() }?.let { add(it) }
                    }.joinToString(" - ")
                    Text(
                        text = title,
                        color = palette.textPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                    val dateLabel = formatDateShort(day.date)
                    if (dateLabel.isNotBlank()) {
                        Text(
                            text = dateLabel,
                            color = palette.textMuted,
                            fontSize = 12.sp,
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    LiquidGlassBadge(
                        label = "${stops.size} stop${if (stops.size == 1) "" else "s"}",
                        color = dayColor,
                    )
                    Row(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(palette.accentSurface)
                            .border(1.dp, palette.accent.copy(alpha = 0.35f), CircleShape)
                            .clickable(onClick = onOpenDayMap)
                            .padding(horizontal = 9.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Map,
                            contentDescription = "Open day map",
                            tint = palette.accent,
                            modifier = Modifier.size(13.dp),
                        )
                        Text(
                            text = "Map",
                            color = palette.accent,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    IconButton(
                        onClick = onDeleteDay,
                        modifier = Modifier.size(28.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "Delete day",
                            tint = palette.textMuted,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }

            if (stops.isEmpty()) {
                Text(
                    text = "No stops scheduled yet - tap to plan this day",
                    color = palette.textMuted,
                    fontSize = 12.sp,
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    stops.take(2).forEachIndexed { idx, stop ->
                        val line = buildString {
                            append("${idx + 1}. ${stop.name}")
                            if (!stop.startTime.isNullOrBlank()) {
                                append(" (${stop.startTime})")
                            }
                        }
                        Text(
                            text = line,
                            color = palette.textSecondary,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    if (stops.size > 2) {
                        Text(
                            text = "+${stops.size - 2} more",
                            color = palette.textMuted,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Medium,
                        )
                    }
                }
            }
        }
    }
}

private fun weatherIconForCode(
    code: Int?,
    sunColor: Color,
    rainColor: Color,
    cloudColor: Color,
): Pair<ImageVector, Color> = when (code) {
    0, 1 -> Icons.Rounded.WbSunny to sunColor
    2, 3, 45, 48 -> Icons.Rounded.Cloud to cloudColor
    51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82 -> Icons.Rounded.Grain to rainColor
    71, 73, 75, 77, 85, 86 -> Icons.Rounded.AcUnit to rainColor
    95, 96, 99 -> Icons.Rounded.Thunderstorm to rainColor
    else -> Icons.Rounded.WbSunny to sunColor
}
