package app.meridian.android.ui.navigation

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ConfirmationNumber
import androidx.compose.material.icons.rounded.Explore
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.ui.explore.ExploreScreen
import app.meridian.android.ui.glass.LiquidGlassBottomNavBar
import app.meridian.android.ui.glass.LiquidGlassPill
import app.meridian.android.ui.glass.LocalLiquidState
import app.meridian.android.ui.glass.NavTabSpec
import app.meridian.android.ui.home.HomeScreen
import app.meridian.android.ui.ingest.SmartIngestSheet
import app.meridian.android.ui.itinerary.StopDetailSheet
import app.meridian.android.ui.map.TripMapScreen
import app.meridian.android.ui.profile.ProfileScreen
import app.meridian.android.ui.theme.LocalMeridianColors
import app.meridian.android.ui.trips.CreateTripSheet
import app.meridian.android.ui.trips.TripDetailScreen
import app.meridian.android.ui.trips.TripDetailTab
import app.meridian.android.ui.wallet.GlobalWalletScreen
import app.meridian.android.ui.workspace.DayFilter
import app.meridian.android.ui.workspace.TripWorkspaceViewModel
import io.github.fletchmckee.liquid.liquefiable
import io.github.fletchmckee.liquid.rememberLiquidState
import kotlinx.coroutines.delay

private data class DestinationPrefill(
    val title: String,
    val destination: String,
    val lat: Double,
    val lng: Double,
)

@Composable
fun MeridianNavHost(
    viewModel: TripWorkspaceViewModel,
    api: MeridianApi,
    modifier: Modifier = Modifier,
) {
    val palette = LocalMeridianColors.current
    val uiState by viewModel.uiState.collectAsState()
    val session by viewModel.sessionStore.sessionState.collectAsState()
    val navController = rememberNavController()

    var selectedMainTab by rememberSaveable { mutableStateOf("home") }
    var exploreInitialQuery by rememberSaveable { mutableStateOf("") }
    var selectedTripTab by rememberSaveable { mutableStateOf(TripDetailTab.OVERVIEW) }

    var showCreateTrip by remember { mutableStateOf(false) }
    var createPrefill by remember { mutableStateOf<DestinationPrefill?>(null) }
    var showIngestSheet by remember { mutableStateOf(false) }

    LaunchedEffect(uiState.statusMessage) {
        if (uiState.statusMessage != null) {
            delay(3200)
            viewModel.clearStatusMessage()
        }
    }

    val navTabs = remember {
        listOf(
            NavTabSpec(route = "home", label = "Home", icon = Icons.Rounded.Home),
            NavTabSpec(route = "explore", label = "Explore", icon = Icons.Rounded.Explore),
            NavTabSpec(route = "wallet", label = "Wallet", icon = Icons.Rounded.ConfirmationNumber),
            NavTabSpec(route = "profile", label = "Profile", icon = Icons.Rounded.Person),
        )
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(palette.background),
    ) {
        NavHost(
            navController = navController,
            startDestination = "main",
            modifier = Modifier.fillMaxSize(),
        ) {
            composable("main") {
                val navLiquidState = rememberLiquidState()
                CompositionLocalProvider(LocalLiquidState provides navLiquidState) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .liquefiable(navLiquidState),
                        ) {
                            when (selectedMainTab) {
                                "home" -> HomeScreen(
                                    userName = session.user?.name,
                                    trips = uiState.trips,
                                    isRefreshing = uiState.isSyncing,
                                    isOfflineBanner = uiState.isOfflineBanner,
                                    onOpenTrip = { tripId ->
                                        selectedTripTab = TripDetailTab.OVERVIEW
                                        viewModel.selectTrip(tripId)
                                        navController.navigate("trip/$tripId") {
                                            launchSingleTop = true
                                        }
                                    },
                                    onOpenCreateTrip = {
                                        createPrefill = null
                                        showCreateTrip = true
                                    },
                                    onOpenIngest = {
                                        if (uiState.activeTripId == null && uiState.trips.isEmpty()) {
                                            viewModel.setStatusMessage("Create a trip first before pasting notes")
                                        } else {
                                            if (uiState.activeTripId == null) {
                                                uiState.trips.firstOrNull()?.id?.let(viewModel::selectTrip)
                                            }
                                            showIngestSheet = true
                                        }
                                    },
                                    onOpenExploreWithQuery = { q ->
                                        exploreInitialQuery = q
                                        selectedMainTab = "explore"
                                    },
                                    onRefresh = viewModel::refreshSync,
                                )

                                "explore" -> ExploreScreen(
                                    api = api,
                                    trips = uiState.trips,
                                    activeTripId = uiState.activeTripId,
                                    initialQuery = exploreInitialQuery,
                                    onConsumeInitialQuery = { exploreInitialQuery = "" },
                                    onSavePlaceToTrip = viewModel::savePlaceToTrip,
                                    onCreateTripWithDestination = { name, country, lat, lng ->
                                        createPrefill = DestinationPrefill(
                                            title = "$name Trip",
                                            destination = if (country.isNotBlank()) "$name, $country" else name,
                                            lat = lat,
                                            lng = lng,
                                        )
                                        showCreateTrip = true
                                    },
                                )

                                "wallet" -> GlobalWalletScreen(
                                    trips = uiState.trips,
                                    allBookings = uiState.allBookings,
                                    isSyncing = uiState.isSyncing,
                                    onOpenTripWallet = { tripId ->
                                        selectedTripTab = TripDetailTab.WALLET
                                        viewModel.selectTrip(tripId)
                                        navController.navigate("trip/$tripId") {
                                            launchSingleTop = true
                                        }
                                    },
                                    onRefresh = viewModel::refreshSync,
                                )

                                else -> ProfileScreen(
                                    session = session,
                                    api = api,
                                    lastSyncedAt = uiState.bundle?.lastSyncedAt,
                                    onToggleDarkTheme = viewModel::toggleDarkTheme,
                                    onUpdateServerUrl = viewModel::updateServerUrl,
                                    onSyncAll = viewModel::refreshSync,
                                    onLogout = viewModel::logout,
                                    onStatusMessage = viewModel::setStatusMessage,
                                )
                            }
                        }

                        LiquidGlassBottomNavBar(
                            tabs = navTabs,
                            selectedRoute = selectedMainTab,
                            onSelectTab = { route -> selectedMainTab = route },
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .navigationBarsPadding()
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                        )
                    }
                }
            }

            composable(
                route = "trip/{tripId}",
                arguments = listOf(navArgument("tripId") { type = NavType.StringType }),
            ) { entry ->
                val tripId = entry.arguments?.getString("tripId") ?: return@composable
                LaunchedEffect(tripId) {
                    if (uiState.activeTripId != tripId) {
                        viewModel.selectTrip(tripId)
                    }
                }
                val scopedUiState = remember(uiState, tripId) {
                    if (uiState.bundle?.trip?.id == tripId) {
                        uiState
                    } else {
                        uiState.copy(bundle = null, route = null, weather = emptyList())
                    }
                }

                TripDetailScreen(
                    uiState = scopedUiState,
                    selectedTab = selectedTripTab,
                    onSelectTab = { selectedTripTab = it },
                    onBack = { navController.popBackStack() },
                    onOpenMap = { filter ->
                        viewModel.selectDayFilter(filter)
                        navController.navigate("trip/$tripId/map") {
                            launchSingleTop = true
                        }
                    },
                    onOpenIngest = { showIngestSheet = true },
                    onDuplicateTrip = viewModel::duplicateTrip,
                    onRefreshSync = viewModel::refreshSync,
                    onSelectDayFilter = viewModel::selectDayFilter,
                    onAddDay = viewModel::addDay,
                    onDeleteDay = viewModel::deleteDay,
                    onGeoQueryChange = viewModel::updateGeoQuery,
                    onAddPlace = viewModel::addPlaceToTrip,
                    onSelectStop = { stop -> viewModel.selectStop(stop.id) },
                    onOpenStopEditor = viewModel::openStopEditor,
                    onToggleVisited = viewModel::toggleStopVisited,
                    onMoveStopUp = viewModel::moveStopUp,
                    onMoveStopDown = viewModel::moveStopDown,
                    onOptimizeDay = viewModel::optimizeActiveDay,
                    onCreateBooking = viewModel::createBooking,
                    onDeleteBooking = viewModel::deleteBooking,
                    onCreateExpense = viewModel::createExpense,
                    onDeleteExpense = viewModel::deleteExpense,
                    onToggleSplitSettled = viewModel::toggleSplitSettled,
                    onCreateChecklist = viewModel::createChecklist,
                    onDeleteChecklist = viewModel::deleteChecklist,
                    onAddChecklistItem = viewModel::addChecklistItem,
                    onToggleChecklistItem = viewModel::toggleChecklistItem,
                    onDeleteChecklistItem = viewModel::deleteChecklistItem,
                )
            }

            composable(
                route = "trip/{tripId}/map",
                arguments = listOf(navArgument("tripId") { type = NavType.StringType }),
            ) { entry ->
                val tripId = entry.arguments?.getString("tripId") ?: return@composable
                LaunchedEffect(tripId) {
                    if (uiState.activeTripId != tripId) {
                        viewModel.selectTrip(tripId)
                    }
                }
                TripMapScreen(
                    uiState = uiState,
                    darkTheme = session.darkTheme,
                    onBack = { navController.popBackStack() },
                    onSelectDayFilter = viewModel::selectDayFilter,
                    onAddDay = viewModel::addDay,
                    onSelectStop = viewModel::selectStop,
                    onOpenStopEditor = viewModel::openStopEditor,
                    onToggleDropPinMode = viewModel::toggleDropPinMode,
                    onDropPin = viewModel::dropPinAt,
                )
            }
        }

        AnimatedVisibility(
            visible = uiState.statusMessage != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = 56.dp, start = 20.dp, end = 20.dp),
        ) {
            uiState.statusMessage?.let { msg ->
                LiquidGlassPill(
                    tint = palette.glassStrongTint,
                    contentPadding = PaddingValues(horizontal = 16.dp, vertical = 9.dp),
                ) {
                    Text(
                        text = msg,
                        color = palette.textPrimary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }
    }

    uiState.editingStop?.let { stop ->
        StopDetailSheet(
            stop = stop,
            days = uiState.bundle?.days.orEmpty(),
            onDismiss = viewModel::closeStopEditor,
            onSave = viewModel::saveStop,
            onDelete = viewModel::deleteStop,
        )
    }

    if (showIngestSheet) {
        SmartIngestSheet(
            days = uiState.bundle?.days.orEmpty(),
            defaultDayId = (uiState.activeDayFilter as? DayFilter.Day)?.dayId,
            onPreview = viewModel::previewIngest,
            onCommit = viewModel::commitIngest,
            onDismiss = { showIngestSheet = false },
        )
    }

    if (showCreateTrip) {
        val prefill = createPrefill
        CreateTripSheet(
            defaultCurrency = session.user?.homeCurrency ?: "USD",
            initialTitle = prefill?.title.orEmpty(),
            initialDestination = prefill?.destination.orEmpty(),
            initialCenterLat = prefill?.lat,
            initialCenterLng = prefill?.lng,
            onCreateTrip = { body ->
                val result = viewModel.createTrip(body)
                if (result.isSuccess) {
                    val createdId = viewModel.uiState.value.activeTripId
                    if (createdId != null) {
                        selectedTripTab = TripDetailTab.OVERVIEW
                        navController.navigate("trip/$createdId") {
                            launchSingleTop = true
                        }
                    }
                }
                result
            },
            onDismiss = {
                showCreateTrip = false
                createPrefill = null
            },
        )
    }
}
