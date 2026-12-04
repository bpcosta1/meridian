package app.meridian.android.ui.itinerary

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.RadioButtonUnchecked
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Inbox
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.KeyboardArrowUp
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.Route
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.GeoPlaceDto
import app.meridian.android.core.network.RouteResponse
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.sync.TripBundle
import app.meridian.android.core.util.formatDateShort
import app.meridian.android.core.util.formatDistance
import app.meridian.android.core.util.formatDuration
import app.meridian.android.core.util.formatMoney
import app.meridian.android.core.util.getDayColorHex
import app.meridian.android.core.util.parseHexColor
import app.meridian.android.core.util.stopCategoryLabel
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.glass.LiquidGlassCard
import app.meridian.android.ui.theme.LocalMeridianColors
import app.meridian.android.ui.workspace.DayFilter

@Composable
fun ItineraryTab(
    bundle: TripBundle,
    activeDayFilter: DayFilter,
    selectedStopId: String?,
    route: RouteResponse?,
    geoQuery: String,
    geoResults: List<GeoPlaceDto>,
    isSearchingGeo: Boolean,
    onGeoQueryChange: (String) -> Unit,
    onAddPlace: (GeoPlaceDto) -> Unit,
    onSelectStop: (StopDto) -> Unit,
    onOpenStopEditor: (StopDto) -> Unit,
    onToggleVisited: (StopDto) -> Unit,
    onMoveStopUp: (StopDto) -> Unit,
    onMoveStopDown: (StopDto) -> Unit,
    onOptimizeDay: () -> Unit,
    onSelectDayFilter: (DayFilter) -> Unit = {},
    onAddDay: () -> Unit = {},
    onDeleteDay: ((String) -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val sortedDays = remember(bundle.days) {
        bundle.days.sortedBy { it.dayIndex }
    }
    val dayById = remember(sortedDays) {
        sortedDays.associateBy { it.id }
    }
    val sortedStopsByDayId = remember(bundle.stops) {
        bundle.stops
            .groupBy { it.dayId }
            .mapValues { (_, list) ->
                list.sortedWith(
                    compareBy<StopDto>({ it.position }, { it.startTime ?: "" }, { it.createdAt }),
                )
            }
    }

    val activeDay: DayDto? = remember(activeDayFilter, dayById) {
        when (activeDayFilter) {
            is DayFilter.Day -> dayById[activeDayFilter.dayId]
            else -> null
        }
    }

    val singleBucketStops: List<StopDto> = remember(activeDayFilter, sortedStopsByDayId) {
        when (activeDayFilter) {
            is DayFilter.Day -> sortedStopsByDayId[activeDayFilter.dayId].orEmpty()
            DayFilter.Inbox -> sortedStopsByDayId[null].orEmpty()
            DayFilter.All -> emptyList()
        }
    }

    val geocodedCountInActiveDay = remember(activeDayFilter, singleBucketStops) {
        if (activeDayFilter is DayFilter.Day) {
            singleBucketStops.count { it.lat != null && it.lng != null }
        } else {
            0
        }
    }

    val targetLabel = remember(activeDay) {
        if (activeDay != null) {
            "Adding to Day ${activeDay.dayIndex + 1}"
        } else {
            "Adding to Unscheduled Inbox"
        }
    }

    val inboxCount = remember(sortedStopsByDayId) {
        sortedStopsByDayId[null].orEmpty().size
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .navigationBarsPadding(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 10.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item(key = "geo-search") {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = geoQuery,
                    onValueChange = onGeoQueryChange,
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    placeholder = {
                        Text(
                            text = "Search places to add...",
                            color = palette.textMuted,
                            fontSize = 14.sp,
                        )
                    },
                    leadingIcon = {
                        Icon(
                            imageVector = Icons.Rounded.Search,
                            contentDescription = "Search places",
                            tint = palette.textMuted,
                        )
                    },
                    trailingIcon = {
                        when {
                            isSearchingGeo -> {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = palette.accent,
                                )
                            }
                            geoQuery.isNotEmpty() -> {
                                IconButton(onClick = { onGeoQueryChange("") }) {
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = "Clear search",
                                        tint = palette.textMuted,
                                    )
                                }
                            }
                        }
                    },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = palette.textPrimary,
                        unfocusedTextColor = palette.textPrimary,
                        focusedContainerColor = palette.surface,
                        unfocusedContainerColor = palette.surface,
                        focusedBorderColor = palette.accent,
                        unfocusedBorderColor = palette.borderSubtle,
                        cursorColor = palette.accent,
                    ),
                )

                // Inline Day Filter Chip Strip
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    ItineraryDayFilterChip(
                        label = "All",
                        selected = activeDayFilter == DayFilter.All,
                        dotColor = null,
                        onClick = { onSelectDayFilter(DayFilter.All) },
                    )
                    ItineraryDayFilterChip(
                        label = "Inbox ($inboxCount)",
                        selected = activeDayFilter == DayFilter.Inbox,
                        dotColor = Color(0xFF94A3B8),
                        onClick = { onSelectDayFilter(DayFilter.Inbox) },
                    )
                    sortedDays.forEach { day ->
                        val dayColor = parseHexColor(getDayColorHex(day.dayIndex, day.color))
                        val dateHint = formatDateShort(day.date)
                        val chipLabel = if (dateHint.isNotBlank()) {
                            "Day ${day.dayIndex + 1} - $dateHint"
                        } else {
                            "Day ${day.dayIndex + 1}"
                        }
                        ItineraryDayFilterChip(
                            label = chipLabel,
                            selected = (activeDayFilter as? DayFilter.Day)?.dayId == day.id,
                            dotColor = dayColor,
                            onClick = { onSelectDayFilter(DayFilter.Day(day.id)) },
                        )
                    }
                    Row(
                        modifier = Modifier
                            .clip(CircleShape)
                            .background(palette.surface)
                            .border(1.dp, palette.borderSubtle, CircleShape)
                            .clickable(onClick = onAddDay)
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Add,
                            contentDescription = "Add Day",
                            tint = palette.accent,
                            modifier = Modifier.size(15.dp),
                        )
                        Text(
                            text = "Day",
                            color = palette.textPrimary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }

                AnimatedVisibility(
                    visible = geoResults.isNotEmpty(),
                    enter = fadeIn() + expandVertically(),
                    exit = fadeOut() + shrinkVertically(),
                ) {
                    LiquidGlassCard(
                        modifier = Modifier.fillMaxWidth(),
                        contentPadding = PaddingValues(12.dp),
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = targetLabel,
                                color = palette.accent,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                            geoResults.forEachIndexed { idx, place ->
                                if (idx > 0) {
                                    HorizontalDivider(color = palette.borderSubtle)
                                }
                                GeoSuggestionRow(
                                    place = place,
                                    onAdd = { onAddPlace(place) },
                                )
                            }
                        }
                    }
                }
            }
        }

        if (activeDayFilter is DayFilter.Day && geocodedCountInActiveDay >= 2) {
            item(key = "active-day-summary") {
                ActiveDaySummaryStrip(
                    stopCount = singleBucketStops.size,
                    route = route,
                    onOptimizeDay = onOptimizeDay,
                )
            }
        }

        when (activeDayFilter) {
            DayFilter.All -> {
                val inboxStops = sortedStopsByDayId[null].orEmpty()
                if (sortedDays.isEmpty() && inboxStops.isEmpty()) {
                    item(key = "empty-all") {
                        EmptyItineraryCard(
                            title = "No stops yet",
                            subtitle = "Search above or open the map to drop your first stop.",
                        )
                    }
                } else {
                    sortedDays.forEach { day ->
                        val dayColor = parseHexColor(getDayColorHex(day.dayIndex, day.color))
                        val dayStops = sortedStopsByDayId[day.id].orEmpty()
                        item(key = "day-header-${day.id}") {
                            DayGroupHeader(
                                day = day,
                                dayColor = dayColor,
                                stopCount = dayStops.size,
                                onDeleteDay = onDeleteDay?.let { fn -> { fn(day.id) } },
                            )
                        }
                        if (dayStops.isEmpty()) {
                            item(key = "day-empty-${day.id}") {
                                Text(
                                    text = "No stops scheduled for Day ${day.dayIndex + 1}",
                                    color = palette.textMuted,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                )
                            }
                        } else {
                            itemsIndexed(
                                items = dayStops,
                                key = { _, stop -> "stop-${stop.id}" },
                            ) { idx, stop ->
                                StopCard(
                                    stop = stop,
                                    indexInBucket = idx + 1,
                                    badgeColor = dayColor,
                                    isInbox = false,
                                    isSelected = stop.id == selectedStopId,
                                    tripCurrency = bundle.trip.currency,
                                    showReorderControls = false,
                                    canMoveUp = false,
                                    canMoveDown = false,
                                    onSelect = { onSelectStop(stop) },
                                    onEdit = { onOpenStopEditor(stop) },
                                    onToggleVisited = { onToggleVisited(stop) },
                                    onMoveUp = {},
                                    onMoveDown = {},
                                )
                            }
                        }
                    }

                    if (inboxStops.isNotEmpty() || sortedDays.isNotEmpty()) {
                        item(key = "inbox-header") {
                            InboxGroupHeader(stopCount = inboxStops.size)
                        }
                        if (inboxStops.isEmpty()) {
                            item(key = "inbox-empty") {
                                Text(
                                    text = "Unscheduled places you save appear here.",
                                    color = palette.textMuted,
                                    fontSize = 12.sp,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp),
                                )
                            }
                        } else {
                            itemsIndexed(
                                items = inboxStops,
                                key = { _, stop -> "inbox-stop-${stop.id}" },
                            ) { idx, stop ->
                                StopCard(
                                    stop = stop,
                                    indexInBucket = idx + 1,
                                    badgeColor = parseHexColor(getDayColorHex(null, null)),
                                    isInbox = true,
                                    isSelected = stop.id == selectedStopId,
                                    tripCurrency = bundle.trip.currency,
                                    showReorderControls = false,
                                    canMoveUp = false,
                                    canMoveDown = false,
                                    onSelect = { onSelectStop(stop) },
                                    onEdit = { onOpenStopEditor(stop) },
                                    onToggleVisited = { onToggleVisited(stop) },
                                    onMoveUp = {},
                                    onMoveDown = {},
                                )
                            }
                        }
                    }
                }
            }

            is DayFilter.Day -> {
                val dayColor = parseHexColor(getDayColorHex(activeDay?.dayIndex, activeDay?.color))
                if (singleBucketStops.isEmpty()) {
                    item(key = "empty-day") {
                        val dayNum = activeDay?.let { (it.dayIndex + 1).toString() }.orEmpty()
                        EmptyItineraryCard(
                            title = "Day $dayNum has no stops",
                            subtitle = "Search above or tap the map in Drop Pin mode to add a stop.",
                        )
                    }
                } else {
                    itemsIndexed(
                        items = singleBucketStops,
                        key = { _, stop -> "day-stop-${stop.id}" },
                    ) { idx, stop ->
                        StopCard(
                            stop = stop,
                            indexInBucket = idx + 1,
                            badgeColor = dayColor,
                            isInbox = false,
                            isSelected = stop.id == selectedStopId,
                            tripCurrency = bundle.trip.currency,
                            showReorderControls = singleBucketStops.size > 1,
                            canMoveUp = idx > 0,
                            canMoveDown = idx < singleBucketStops.lastIndex,
                            onSelect = { onSelectStop(stop) },
                            onEdit = { onOpenStopEditor(stop) },
                            onToggleVisited = { onToggleVisited(stop) },
                            onMoveUp = { onMoveStopUp(stop) },
                            onMoveDown = { onMoveStopDown(stop) },
                        )
                    }
                }
            }

            DayFilter.Inbox -> {
                val inboxColor = parseHexColor(getDayColorHex(null, null))
                if (singleBucketStops.isEmpty()) {
                    item(key = "empty-inbox") {
                        EmptyItineraryCard(
                            title = "Unscheduled Inbox is empty",
                            subtitle = "Save ideas here before assigning them to a trip day.",
                        )
                    }
                } else {
                    itemsIndexed(
                        items = singleBucketStops,
                        key = { _, stop -> "inbox-only-${stop.id}" },
                    ) { idx, stop ->
                        StopCard(
                            stop = stop,
                            indexInBucket = idx + 1,
                            badgeColor = inboxColor,
                            isInbox = true,
                            isSelected = stop.id == selectedStopId,
                            tripCurrency = bundle.trip.currency,
                            showReorderControls = singleBucketStops.size > 1,
                            canMoveUp = idx > 0,
                            canMoveDown = idx < singleBucketStops.lastIndex,
                            onSelect = { onSelectStop(stop) },
                            onEdit = { onOpenStopEditor(stop) },
                            onToggleVisited = { onToggleVisited(stop) },
                            onMoveUp = { onMoveStopUp(stop) },
                            onMoveDown = { onMoveStopDown(stop) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ItineraryDayFilterChip(
    label: String,
    selected: Boolean,
    dotColor: Color?,
    onClick: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = Modifier
            .clip(CircleShape)
            .background(if (selected) palette.accentSurface else palette.surface)
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) palette.accent else palette.borderSubtle,
                shape = CircleShape,
            )
            .clickable(onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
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
            color = if (selected) palette.accent else palette.textSecondary,
            fontSize = 12.sp,
            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
            maxLines = 1,
        )
    }
}

@Composable
private fun GeoSuggestionRow(
    place: GeoPlaceDto,
    onAdd: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(3.dp),
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = place.name,
                    color = palette.textPrimary,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false),
                )
                LiquidGlassBadge(label = stopCategoryLabel(place.category))
            }
            val locationLine = place.address
                ?.takeIf { it.isNotBlank() }
                ?: listOfNotNull(place.city, place.country).joinToString(", ")
            if (locationLine.isNotBlank()) {
                Text(
                    text = locationLine,
                    color = palette.textMuted,
                    fontSize = 12.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }

        LiquidGlassButton(
            onClick = onAdd,
            primary = true,
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.Add,
                contentDescription = "Add place",
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = "Add",
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }
    }
}

@Composable
private fun ActiveDaySummaryStrip(
    stopCount: Int,
    route: RouteResponse?,
    onOptimizeDay: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    LiquidGlassCard(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                modifier = Modifier.weight(1f),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.Route,
                    contentDescription = null,
                    tint = palette.accent,
                    modifier = Modifier.size(18.dp),
                )
                Column {
                    val summaryText = if (route != null) {
                        val suffix = if (route.isFallback) " (direct)" else ""
                        "${formatDistance(route.distanceMeters)} - ${formatDuration(route.durationSeconds)}$suffix"
                    } else {
                        "$stopCount stops in route"
                    }
                    Text(
                        text = summaryText,
                        color = palette.textPrimary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        text = "Day route summary",
                        color = palette.textMuted,
                        fontSize = 11.sp,
                    )
                }
            }

            Spacer(modifier = Modifier.width(8.dp))

            LiquidGlassButton(
                onClick = onOptimizeDay,
                primary = true,
                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
            ) {
                Icon(
                    imageVector = Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    modifier = Modifier.size(15.dp),
                )
                Text(
                    text = "Optimize",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
    }
}

@Composable
private fun DayGroupHeader(
    day: DayDto,
    dayColor: Color,
    stopCount: Int,
    onDeleteDay: (() -> Unit)? = null,
) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 6.dp, bottom = 2.dp, start = 2.dp, end = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.weight(1f),
        ) {
            Box(
                modifier = Modifier
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(dayColor),
            )
            val titleParts = buildList {
                add("Day ${day.dayIndex + 1}")
                day.title?.takeIf { it.isNotBlank() }?.let { add(it) }
            }.joinToString(" - ")
            Text(
                text = titleParts,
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
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            LiquidGlassBadge(
                label = "$stopCount",
                color = dayColor,
            )
            if (onDeleteDay != null) {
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
    }
}

@Composable
private fun InboxGroupHeader(stopCount: Int) {
    val palette = LocalMeridianColors.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 8.dp, bottom = 2.dp, start = 2.dp, end = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Icon(
                imageVector = Icons.Rounded.Inbox,
                contentDescription = null,
                tint = palette.textMuted,
                modifier = Modifier.size(16.dp),
            )
            Text(
                text = "Unscheduled Inbox",
                color = palette.textPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
            )
        }
        LiquidGlassBadge(label = "$stopCount")
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StopCard(
    stop: StopDto,
    indexInBucket: Int,
    badgeColor: Color,
    isInbox: Boolean,
    isSelected: Boolean,
    tripCurrency: String,
    showReorderControls: Boolean,
    canMoveUp: Boolean,
    canMoveDown: Boolean,
    onSelect: () -> Unit,
    onEdit: () -> Unit,
    onToggleVisited: () -> Unit,
    onMoveUp: () -> Unit,
    onMoveDown: () -> Unit,
) {
    val palette = LocalMeridianColors.current

    LiquidGlassCard(
        modifier = Modifier.fillMaxWidth(),
        selected = isSelected,
        onClick = onSelect,
        contentPadding = PaddingValues(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                modifier = Modifier
                    .padding(top = 2.dp)
                    .size(28.dp)
                    .clip(CircleShape)
                    .background(badgeColor),
                contentAlignment = Alignment.Center,
            ) {
                if (isInbox) {
                    Icon(
                        imageVector = Icons.Rounded.Inbox,
                        contentDescription = "Inbox stop",
                        tint = Color(0xFF060D1A),
                        modifier = Modifier.size(15.dp),
                    )
                } else {
                    Text(
                        text = indexInBucket.toString(),
                        color = Color(0xFF060D1A),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                    )
                }
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(5.dp),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Text(
                        text = stop.name,
                        color = if (stop.visited) palette.textMuted else palette.textPrimary,
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        textDecoration = if (stop.visited) TextDecoration.LineThrough else TextDecoration.None,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false),
                    )
                }

                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    LiquidGlassBadge(
                        label = stopCategoryLabel(stop.category),
                        color = badgeColor,
                    )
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
                    val cost = stop.estimatedCostCents
                    if (cost != null && cost > 0) {
                        LiquidGlassBadge(
                            label = formatMoney(cost, stop.currency ?: tripCurrency),
                            color = palette.warning,
                        )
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
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(
                        onClick = onToggleVisited,
                        modifier = Modifier.size(34.dp),
                    ) {
                        Icon(
                            imageVector = if (stop.visited) {
                                Icons.Rounded.CheckCircle
                            } else {
                                Icons.Outlined.RadioButtonUnchecked
                            },
                            contentDescription = if (stop.visited) "Mark unvisited" else "Mark visited",
                            tint = if (stop.visited) palette.success else palette.textMuted,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                    IconButton(
                        onClick = onEdit,
                        modifier = Modifier.size(34.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Edit,
                            contentDescription = "Edit stop",
                            tint = palette.textSecondary,
                            modifier = Modifier.size(18.dp),
                        )
                    }
                }

                if (showReorderControls) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(
                            onClick = onMoveUp,
                            enabled = canMoveUp,
                            modifier = Modifier.size(30.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.KeyboardArrowUp,
                                contentDescription = "Move stop up",
                                tint = if (canMoveUp) palette.textSecondary else palette.textMuted.copy(alpha = 0.35f),
                                modifier = Modifier.size(18.dp),
                            )
                        }
                        IconButton(
                            onClick = onMoveDown,
                            enabled = canMoveDown,
                            modifier = Modifier.size(30.dp),
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.KeyboardArrowDown,
                                contentDescription = "Move stop down",
                                tint = if (canMoveDown) palette.textSecondary else palette.textMuted.copy(alpha = 0.35f),
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyItineraryCard(
    title: String,
    subtitle: String,
) {
    val palette = LocalMeridianColors.current
    LiquidGlassCard(
        modifier = Modifier.fillMaxWidth(),
        contentPadding = PaddingValues(18.dp),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(
                text = title,
                color = palette.textPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = subtitle,
                color = palette.textMuted,
                fontSize = 13.sp,
            )
        }
    }
}
