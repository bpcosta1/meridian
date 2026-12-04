package app.meridian.android.ui.explore

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddLocationAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ErrorOutline
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.meridian.android.core.network.GeoPlaceDto
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.core.network.TripListItemDto
import app.meridian.android.core.util.CURATED_DESTINATIONS
import app.meridian.android.core.util.CuratedDestination
import app.meridian.android.core.util.friendlyErrorMessage
import app.meridian.android.core.util.stopCategoryLabel
import app.meridian.android.ui.glass.EditorialCard
import app.meridian.android.ui.glass.LiquidGlassBadge
import app.meridian.android.ui.glass.LiquidGlassButton
import app.meridian.android.ui.theme.EditorialSerif
import app.meridian.android.ui.theme.LocalMeridianColors
import coil.compose.AsyncImage
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExploreScreen(
    api: MeridianApi,
    trips: List<TripListItemDto>,
    activeTripId: String?,
    initialQuery: String,
    onConsumeInitialQuery: () -> Unit,
    onSavePlaceToTrip: suspend (tripId: String, place: GeoPlaceDto) -> Result<Unit>,
    onCreateTripWithDestination: (name: String, country: String, lat: Double, lng: Double) -> Unit,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val scope = rememberCoroutineScope()

    var query by rememberSaveable { mutableStateOf("") }
    var searching by remember { mutableStateOf(false) }
    var hasSearched by remember { mutableStateOf(false) }
    var searchResults by remember { mutableStateOf<List<GeoPlaceDto>>(emptyList()) }
    var searchError by remember { mutableStateOf<String?>(null) }

    var savingPlaceKey by remember { mutableStateOf<String?>(null) }
    var savedPlaceKeys by remember { mutableStateOf<Set<String>>(emptySet()) }
    var feedbackMessage by remember { mutableStateOf<String?>(null) }
    var feedbackError by remember { mutableStateOf<String?>(null) }
    var pendingPlaceForPicker by remember { mutableStateOf<GeoPlaceDto?>(null) }

    val activeTrips = remember(trips) {
        val unarchived = trips.filter { it.archivedAt.isNullOrBlank() }
        unarchived.ifEmpty { trips }
    }

    fun placeKey(place: GeoPlaceDto): String =
        "${place.externalPlaceId ?: ""}_${place.name}_${place.lat}_${place.lng}"

    fun runSearch(rawQuery: String) {
        val trimmed = rawQuery.trim()
        if (trimmed.isEmpty()) {
            searchResults = emptyList()
            hasSearched = false
            searchError = null
            return
        }
        scope.launch {
            searching = true
            searchError = null
            hasSearched = true
            runCatching { api.searchGeo(query = trimmed, limit = 12) }
                .onSuccess { places ->
                    searchResults = places
                }
                .onFailure { err ->
                    searchResults = emptyList()
                    searchError = friendlyErrorMessage(err)
                }
            searching = false
        }
    }

    fun saveToSpecificTrip(trip: TripListItemDto, place: GeoPlaceDto) {
        val key = placeKey(place)
        scope.launch {
            savingPlaceKey = key
            feedbackMessage = null
            feedbackError = null
            val result = onSavePlaceToTrip(trip.id, place)
            result.onSuccess {
                savedPlaceKeys = savedPlaceKeys + key
                feedbackMessage = "Saved \"${place.name}\" to ${trip.title}"
            }.onFailure { err ->
                feedbackError = friendlyErrorMessage(err)
            }
            savingPlaceKey = null
        }
    }

    fun handleSavePlace(place: GeoPlaceDto) {
        when {
            activeTrips.isEmpty() -> {
                feedbackError = "Create a trip first to save places."
            }
            activeTrips.size == 1 -> {
                saveToSpecificTrip(activeTrips.first(), place)
            }
            else -> {
                pendingPlaceForPicker = place
            }
        }
    }

    LaunchedEffect(initialQuery) {
        if (initialQuery.isNotBlank()) {
            query = initialQuery
            onConsumeInitialQuery()
            runSearch(initialQuery)
        }
    }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = palette.accent,
        unfocusedBorderColor = palette.borderSubtle,
        focusedTextColor = palette.textPrimary,
        unfocusedTextColor = palette.textPrimary,
        cursorColor = palette.accent,
        focusedLabelColor = palette.accent,
        unfocusedLabelColor = palette.textMuted,
        focusedPlaceholderColor = palette.textMuted,
        unfocusedPlaceholderColor = palette.textMuted,
    )

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background)
            .statusBarsPadding(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 112.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        item(key = "explore_header") {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "EXPLORE",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.2.sp,
                    color = palette.accent,
                )
                Text(
                    text = "Explore",
                    fontFamily = EditorialSerif,
                    fontSize = 30.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "Find inspiring places and save spots straight to any trip",
                    fontSize = 14.sp,
                    color = palette.textSecondary,
                )
            }
        }

        item(key = "explore_search_box") {
            EditorialCard(
                modifier = Modifier.fillMaxWidth(),
                cornerRadius = 20.dp,
                contentPadding = PaddingValues(12.dp),
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = { Text("Cities, landmarks, cafes, museums...") },
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Rounded.Search,
                                contentDescription = null,
                                tint = palette.textMuted,
                            )
                        },
                        trailingIcon = {
                            if (query.isNotEmpty()) {
                                IconButton(
                                    onClick = {
                                        query = ""
                                        searchResults = emptyList()
                                        hasSearched = false
                                        searchError = null
                                    },
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Close,
                                        contentDescription = "Clear search",
                                        tint = palette.textMuted,
                                    )
                                }
                            }
                        },
                        singleLine = true,
                        shape = RoundedCornerShape(14.dp),
                        colors = fieldColors,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { runSearch(query) }),
                        modifier = Modifier.weight(1f),
                    )

                    LiquidGlassButton(
                        onClick = { runSearch(query) },
                        enabled = query.isNotBlank() && !searching,
                        primary = true,
                        shape = RoundedCornerShape(14.dp),
                        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 14.dp),
                    ) {
                        if (searching) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = palette.inkOnPrimary,
                            )
                        } else {
                            Text(
                                text = "Search",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                            )
                        }
                    }
                }
            }
        }

        if (feedbackMessage != null || feedbackError != null) {
            item(key = "explore_feedback") {
                val isError = feedbackError != null
                val bannerColor = if (isError) palette.danger else palette.success
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(bannerColor.copy(alpha = 0.12f))
                        .border(1.dp, bannerColor.copy(alpha = 0.35f), RoundedCornerShape(14.dp))
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        imageVector = if (isError) Icons.Rounded.ErrorOutline else Icons.Rounded.Check,
                        contentDescription = null,
                        tint = bannerColor,
                        modifier = Modifier.size(17.dp),
                    )
                    Text(
                        text = feedbackError ?: feedbackMessage.orEmpty(),
                        fontSize = 13.sp,
                        color = bannerColor,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(
                        onClick = {
                            feedbackMessage = null
                            feedbackError = null
                        },
                        modifier = Modifier.size(24.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Dismiss",
                            tint = bannerColor,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }
        }

        if (searchError != null) {
            item(key = "explore_search_error") {
                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    cornerRadius = 18.dp,
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.ErrorOutline,
                            contentDescription = null,
                            tint = palette.danger,
                        )
                        Text(
                            text = searchError.orEmpty(),
                            fontSize = 13.sp,
                            color = palette.danger,
                        )
                    }
                }
            }
        } else if (hasSearched && !searching && searchResults.isEmpty()) {
            item(key = "explore_empty_results") {
                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    cornerRadius = 18.dp,
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 8.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        Text(
                            text = "No places found",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = palette.textPrimary,
                        )
                        Text(
                            text = "Try a broader city, neighborhood, or landmark name.",
                            fontSize = 13.sp,
                            color = palette.textMuted,
                        )
                    }
                }
            }
        } else if (searchResults.isNotEmpty()) {
            item(key = "search_results_header") {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Search Results (${searchResults.size})",
                        fontFamily = EditorialSerif,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = palette.textPrimary,
                    )
                    Text(
                        text = "Clear",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = palette.accent,
                        modifier = Modifier
                            .clip(CircleShape)
                            .clickable {
                                searchResults = emptyList()
                                hasSearched = false
                            }
                            .padding(horizontal = 8.dp, vertical = 4.dp),
                    )
                }
            }

            items(searchResults, key = { placeKey(it) }) { place ->
                val key = placeKey(place)
                val isSaving = savingPlaceKey == key
                val isSaved = key in savedPlaceKeys
                val locationLine = remember(place) {
                    listOfNotNull(place.address, place.city, place.country)
                        .map { it.trim() }
                        .filter { it.isNotEmpty() }
                        .distinct()
                        .joinToString(", ")
                }

                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    cornerRadius = 20.dp,
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top,
                        ) {
                            Column(
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(end = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Text(
                                    text = place.name,
                                    fontFamily = EditorialSerif,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = palette.textPrimary,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (locationLine.isNotEmpty()) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.LocationOn,
                                            contentDescription = null,
                                            tint = palette.textMuted,
                                            modifier = Modifier.size(14.dp),
                                        )
                                        Text(
                                            text = locationLine,
                                            fontSize = 12.sp,
                                            color = palette.textSecondary,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                }
                            }

                            LiquidGlassBadge(
                                label = stopCategoryLabel(place.category),
                                color = palette.accent,
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End,
                        ) {
                            LiquidGlassButton(
                                onClick = { handleSavePlace(place) },
                                enabled = !isSaving,
                                primary = !isSaved,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 9.dp),
                            ) {
                                if (isSaving) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(15.dp),
                                        strokeWidth = 2.dp,
                                        color = palette.inkOnPrimary,
                                    )
                                } else {
                                    Icon(
                                        imageVector = if (isSaved) Icons.Rounded.Check else Icons.Rounded.AddLocationAlt,
                                        contentDescription = null,
                                        modifier = Modifier.size(16.dp),
                                    )
                                }
                                Text(
                                    text = if (isSaved) "Saved" else "Save to Trip",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    }
                }
            }
        }

        item(key = "curated_header") {
            Column(
                modifier = Modifier.padding(top = 4.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    text = "Curated Destinations",
                    fontFamily = EditorialSerif,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    color = palette.textPrimary,
                )
                Text(
                    text = "Handpicked cities and regions to spark your next trip",
                    fontSize = 13.sp,
                    color = palette.textMuted,
                )
            }
        }

        items(CURATED_DESTINATIONS, key = { it.name }) { destination ->
            CuratedDestinationCard(
                destination = destination,
                onExplore = {
                    query = destination.name
                    runSearch(destination.name)
                },
                onPlan = {
                    onCreateTripWithDestination(
                        destination.name,
                        destination.country,
                        destination.lat,
                        destination.lng,
                    )
                },
            )
        }
    }

    pendingPlaceForPicker?.let { place ->
        TripPickerBottomSheet(
            place = place,
            trips = activeTrips,
            activeTripId = activeTripId,
            onSelectTrip = { trip ->
                pendingPlaceForPicker = null
                saveToSpecificTrip(trip, place)
            },
            onDismiss = { pendingPlaceForPicker = null },
        )
    }
}

@Composable
private fun CuratedDestinationCard(
    destination: CuratedDestination,
    onExplore: () -> Unit,
    onPlan: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val shape = RoundedCornerShape(24.dp)

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(220.dp)
            .clip(shape)
            .background(
                Brush.linearGradient(
                    colors = listOf(destination.gradientStart, destination.gradientEnd),
                ),
            )
            .border(1.dp, palette.borderSubtle, shape),
    ) {
        AsyncImage(
            model = destination.imageUrl,
            contentDescription = "${destination.name}, ${destination.country}",
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            Color.Black.copy(alpha = 0.14f),
                            Color.Black.copy(alpha = 0.28f),
                            Color.Black.copy(alpha = 0.86f),
                        ),
                    ),
                ),
        )

        Box(
            modifier = Modifier
                .align(Alignment.TopStart)
                .padding(14.dp)
                .clip(CircleShape)
                .background(Color.Black.copy(alpha = 0.45f))
                .border(1.dp, Color.White.copy(alpha = 0.25f), CircleShape)
                .padding(horizontal = 10.dp, vertical = 4.dp),
        ) {
            Text(
                text = "${destination.suggestedDays} days suggested",
                color = Color.White,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
            )
        }

        Column(
            modifier = Modifier
                .align(Alignment.BottomStart)
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "${destination.name}, ${destination.country}",
                    fontFamily = EditorialSerif,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    text = destination.tagline,
                    fontSize = 13.sp,
                    color = Color.White.copy(alpha = 0.88f),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.18f))
                        .border(1.dp, Color.White.copy(alpha = 0.36f), CircleShape)
                        .clickable(onClick = onExplore)
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Explore,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(15.dp),
                    )
                    Text(
                        text = "Explore",
                        color = Color.White,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }

                Row(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(Color.White)
                        .clickable(onClick = onPlan)
                        .padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Add,
                        contentDescription = null,
                        tint = Color(0xFF141619),
                        modifier = Modifier.size(15.dp),
                    )
                    Text(
                        text = "+ Plan",
                        color = Color(0xFF141619),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TripPickerBottomSheet(
    place: GeoPlaceDto,
    trips: List<TripListItemDto>,
    activeTripId: String?,
    onSelectTrip: (TripListItemDto) -> Unit,
    onDismiss: () -> Unit,
) {
    val palette = LocalMeridianColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = palette.surfaceElevated,
        contentColor = palette.textPrimary,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Text(
                text = "Save to Trip",
                fontFamily = EditorialSerif,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold,
                color = palette.textPrimary,
            )
            Text(
                text = "Choose an itinerary for \"${place.name}\"",
                fontSize = 13.sp,
                color = palette.textSecondary,
            )

            trips.forEach { trip ->
                val isActive = trip.id == activeTripId
                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    selected = isActive,
                    onClick = { onSelectTrip(trip) },
                    cornerRadius = 16.dp,
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp),
                        ) {
                            Text(
                                text = trip.title,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = palette.textPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (!trip.destination.isNullOrBlank()) {
                                Text(
                                    text = trip.destination,
                                    fontSize = 12.sp,
                                    color = palette.textMuted,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        }
                        if (isActive) {
                            LiquidGlassBadge(label = "Active", color = palette.accent)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(18.dp))
        }
    }
}
