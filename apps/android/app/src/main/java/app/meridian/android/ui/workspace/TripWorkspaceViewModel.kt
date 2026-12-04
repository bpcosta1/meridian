package app.meridian.android.ui.workspace

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import app.meridian.android.AppContainer
import app.meridian.android.core.config.SessionStore
import app.meridian.android.core.network.BookingDto
import app.meridian.android.core.network.ChecklistItemDto
import app.meridian.android.core.network.CoordinateDto
import app.meridian.android.core.network.CreateBookingBody
import app.meridian.android.core.network.CreateChecklistBody
import app.meridian.android.core.network.CreateExpenseBody
import app.meridian.android.core.network.CreateStopBody
import app.meridian.android.core.network.GeoPlaceDto
import app.meridian.android.core.network.IngestResponse
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.core.network.PresenceUserDto
import app.meridian.android.core.network.RouteResponse
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.network.TripCreateBody
import app.meridian.android.core.network.TripListItemDto
import app.meridian.android.core.network.TripRealtimeClient
import app.meridian.android.core.network.UpdateStopBody
import app.meridian.android.core.network.WeatherDayDto
import app.meridian.android.core.network.ExpenseSummaryResponse
import app.meridian.android.core.sync.TripBundle
import app.meridian.android.core.sync.TripSyncRepository
import app.meridian.android.core.util.formatDistance
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class WorkspaceTab(val label: String) {
    ITINERARY("Itinerary"),
    WALLET("Wallet"),
    BUDGET("Budget"),
    LISTS("Lists"),
}

sealed interface DayFilter {
    data object All : DayFilter
    data object Inbox : DayFilter
    data class Day(val dayId: String) : DayFilter
}

data class WorkspaceUiState(
    val trips: List<TripListItemDto> = emptyList(),
    val allBookings: List<BookingDto> = emptyList(),
    val activeTripId: String? = null,
    val bundle: TripBundle? = null,
    val activeDayFilter: DayFilter = DayFilter.All,
    val activeTab: WorkspaceTab = WorkspaceTab.ITINERARY,
    val selectedStopId: String? = null,
    val editingStop: StopDto? = null,
    val route: RouteResponse? = null,
    val weather: List<WeatherDayDto> = emptyList(),
    val expenseSummary: ExpenseSummaryResponse? = null,
    val presence: List<PresenceUserDto> = emptyList(),
    val wsConnected: Boolean = false,
    val isLoading: Boolean = false,
    val isSyncing: Boolean = false,
    val isOfflineBanner: Boolean = false,
    val dropPinMode: Boolean = false,
    val geoQuery: String = "",
    val geoResults: List<GeoPlaceDto> = emptyList(),
    val isSearchingGeo: Boolean = false,
    val statusMessage: String? = null,
)

class TripWorkspaceViewModel(
    val sessionStore: SessionStore,
    val api: MeridianApi,
    val realtime: TripRealtimeClient,
    val repo: TripSyncRepository,
) : ViewModel() {

    private val _uiState = MutableStateFlow(WorkspaceUiState(isLoading = true))
    val uiState: StateFlow<WorkspaceUiState> = _uiState.asStateFlow()

    private var bundleJob: Job? = null
    private var syncJob: Job? = null
    private var geoSearchJob: Job? = null
    private var routeJob: Job? = null
    private var lastRouteKey: String? = null
    private var lastWeatherKey: String? = null

    init {
        observeTripList()
        observeAllBookings()
        observeRealtimeState()
        observeRealtimeEvents()
        bootstrap()
    }

    private fun observeTripList() {
        viewModelScope.launch {
            repo.observeTrips().collect { trips ->
                _uiState.update { it.copy(trips = trips) }
            }
        }
    }

    private fun observeAllBookings() {
        viewModelScope.launch {
            repo.observeAllBookings().collect { bookings ->
                _uiState.update { it.copy(allBookings = bookings) }
            }
        }
    }

    private fun observeRealtimeState() {
        viewModelScope.launch {
            realtime.state.collect { rt ->
                _uiState.update {
                    it.copy(
                        wsConnected = rt.connected,
                        presence = rt.presence,
                    )
                }
            }
        }
    }

    private fun observeRealtimeEvents() {
        viewModelScope.launch {
            realtime.events.collect { envelope ->
                val currentTripId = _uiState.value.activeTripId ?: return@collect
                if (envelope.tripId.isNotBlank() && envelope.tripId != currentTripId) return@collect
                syncActiveTripSilently(currentTripId)
            }
        }
    }

    private fun bootstrap() {
        viewModelScope.launch {
            val session = sessionStore.awaitInitialized()
            var trips = _uiState.value.trips
            try {
                trips = repo.refreshTrips()
                _uiState.update { it.copy(trips = trips, isOfflineBanner = false) }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                trips = repo.observeTrips().first()
                _uiState.update {
                    it.copy(
                        trips = trips,
                        isOfflineBanner = true,
                    )
                }
            }

            val persistedId = session.activeTripId
            val targetId = persistedId?.takeIf { id -> trips.any { it.id == id } }
                ?: trips.firstOrNull()?.id

            if (targetId != null) {
                selectTrip(targetId)
                launch {
                    repo.syncAllTrips(trips.filter { it.id != targetId })
                }
            } else {
                _uiState.update { it.copy(isLoading = false) }
            }
        }
    }

    fun selectTrip(tripId: String) {
        _uiState.update {
            it.copy(
                activeTripId = tripId,
                activeDayFilter = DayFilter.All,
                selectedStopId = null,
                editingStop = null,
                route = null,
                weather = emptyList(),
                expenseSummary = null,
                dropPinMode = false,
                isLoading = true,
            )
        }
        lastRouteKey = null
        lastWeatherKey = null
        routeJob?.cancel()

        viewModelScope.launch {
            sessionStore.setActiveTripId(tripId)
        }

        realtime.connect(tripId)
        observeActiveBundle(tripId)
        syncAndLoadExtras(tripId)
    }

    private fun observeActiveBundle(tripId: String) {
        bundleJob?.cancel()
        bundleJob = viewModelScope.launch {
            repo.observeTripBundle(tripId).collect { bundle ->
                _uiState.update { current ->
                    val validDayFilter = when (val filter = current.activeDayFilter) {
                        is DayFilter.Day -> {
                            val exists = bundle?.days?.any { it.id == filter.dayId } == true
                            if (exists || bundle == null) filter else DayFilter.All
                        }
                        else -> filter
                    }
                    val validSelectedStop = current.selectedStopId?.takeIf { id ->
                        bundle == null || bundle.stops.any { it.id == id }
                    }
                    val updatedEditingStop = current.editingStop?.let { editing ->
                        bundle?.stops?.firstOrNull { it.id == editing.id } ?: editing
                    }
                    current.copy(
                        bundle = bundle,
                        activeDayFilter = validDayFilter,
                        selectedStopId = validSelectedStop,
                        editingStop = updatedEditingStop,
                    )
                }
                if (bundle != null) {
                    recomputeRouteIfNeeded(bundle)
                    loadWeatherIfNeeded(bundle)
                }
            }
        }
    }

    private fun syncAndLoadExtras(tripId: String) {
        syncJob?.cancel()
        syncJob = viewModelScope.launch {
            _uiState.update { it.copy(isSyncing = true) }
            try {
                repo.syncTrip(tripId)
                _uiState.update { it.copy(isOfflineBanner = false, isLoading = false, isSyncing = false) }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update {
                    it.copy(
                        isOfflineBanner = true,
                        isLoading = false,
                        isSyncing = false,
                    )
                }
            }
            loadExpenseSummary(tripId)
            _uiState.value.bundle?.let { loadWeatherIfNeeded(it) }
        }
    }

    private fun syncActiveTripSilently(tripId: String) {
        viewModelScope.launch {
            runCatching {
                repo.syncTrip(tripId)
                _uiState.update { it.copy(isOfflineBanner = false) }
                loadExpenseSummary(tripId)
            }
        }
    }

    private fun loadExpenseSummary(tripId: String) {
        viewModelScope.launch {
            runCatching { api.getExpenseSummary(tripId) }
                .onSuccess { summary ->
                    if (_uiState.value.activeTripId == tripId) {
                        _uiState.update { it.copy(expenseSummary = summary) }
                    }
                }
        }
    }

    private fun loadWeatherIfNeeded(bundle: TripBundle) {
        val trip = bundle.trip
        val startDate = trip.startDate?.take(10)
        val endDate = trip.endDate?.take(10)
        if (startDate.isNullOrBlank() || endDate.isNullOrBlank()) return

        val lat = trip.centerLat ?: bundle.stops.firstOrNull { it.lat != null && it.lng != null }?.lat
        val lng = trip.centerLng ?: bundle.stops.firstOrNull { it.lat != null && it.lng != null }?.lng
        if (lat == null || lng == null) return

        val key = "${trip.id}:$startDate:$endDate:$lat:$lng"
        if (key == lastWeatherKey && _uiState.value.weather.isNotEmpty()) return
        lastWeatherKey = key

        viewModelScope.launch {
            runCatching {
                api.getWeather(
                    lat = lat,
                    lng = lng,
                    startDate = startDate,
                    endDate = endDate,
                )
            }.onSuccess { res ->
                if (_uiState.value.activeTripId == trip.id) {
                    _uiState.update { it.copy(weather = res.days) }
                }
            }
        }
    }

    private fun recomputeRouteIfNeeded(bundle: TripBundle?) {
        val filter = _uiState.value.activeDayFilter
        if (filter !is DayFilter.Day || bundle == null) {
            lastRouteKey = null
            routeJob?.cancel()
            if (_uiState.value.route != null) {
                _uiState.update { it.copy(route = null) }
            }
            return
        }

        val dayStops = bundle.stops
            .filter { it.dayId == filter.dayId }
            .sortedWith(compareBy<StopDto>({ it.position }, { it.startTime ?: "" }, { it.createdAt }))
        val geocoded = dayStops.filter { it.lat != null && it.lng != null }

        if (geocoded.size < 2) {
            lastRouteKey = null
            routeJob?.cancel()
            if (_uiState.value.route != null) {
                _uiState.update { it.copy(route = null) }
            }
            return
        }

        val mode = geocoded.firstOrNull()?.transportModeToNext ?: "walk"
        val key = "${filter.dayId}:$mode:" + geocoded.joinToString(";") { "${it.id}@${it.lat},${it.lng}" }
        if (key == lastRouteKey && _uiState.value.route != null) return
        lastRouteKey = key

        routeJob?.cancel()
        routeJob = viewModelScope.launch {
            val waypoints = geocoded.map { CoordinateDto(lat = it.lat!!, lng = it.lng!!) }
            runCatching {
                api.computeRoute(waypoints = waypoints, mode = mode)
            }.onSuccess { res ->
                if (_uiState.value.activeDayFilter == filter) {
                    _uiState.update { it.copy(route = res) }
                }
            }.onFailure {
                if (_uiState.value.activeDayFilter == filter) {
                    _uiState.update { it.copy(route = null) }
                }
            }
        }
    }

    suspend fun createTrip(body: TripCreateBody): Result<Unit> {
        return try {
            val created = repo.createTrip(body)
            selectTrip(created.id)
            _uiState.update { it.copy(statusMessage = "Created ${created.title}") }
            Result.success(Unit)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    fun duplicateTrip(tripId: String) {
        viewModelScope.launch {
            try {
                val copy = repo.duplicateTrip(tripId)
                selectTrip(copy.id)
                _uiState.update { it.copy(statusMessage = "Duplicated as ${copy.title}") }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to duplicate trip") }
            }
        }
    }

    fun refreshSync() {
        val tripId = _uiState.value.activeTripId
        viewModelScope.launch {
            _uiState.update { it.copy(isSyncing = true) }
            try {
                repo.refreshTrips()
                if (tripId != null) {
                    repo.syncTrip(tripId)
                    loadExpenseSummary(tripId)
                }
                _uiState.update { it.copy(isOfflineBanner = false, isSyncing = false) }
                _uiState.value.bundle?.let {
                    lastWeatherKey = null
                    loadWeatherIfNeeded(it)
                    lastRouteKey = null
                    recomputeRouteIfNeeded(it)
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update {
                    it.copy(
                        isOfflineBanner = true,
                        isSyncing = false,
                        statusMessage = t.message ?: "Unable to reach server",
                    )
                }
            }
        }
    }

    fun selectDayFilter(filter: DayFilter) {
        _uiState.update { it.copy(activeDayFilter = filter) }
        recomputeRouteIfNeeded(_uiState.value.bundle)
    }

    fun selectTab(tab: WorkspaceTab) {
        _uiState.update { it.copy(activeTab = tab) }
    }

    fun selectStop(stopId: String?) {
        _uiState.update { it.copy(selectedStopId = stopId) }
    }

    fun openStopEditor(stop: StopDto) {
        _uiState.update {
            it.copy(
                selectedStopId = stop.id,
                editingStop = stop,
            )
        }
    }

    fun closeStopEditor() {
        _uiState.update { it.copy(editingStop = null) }
    }

    fun toggleDropPinMode() {
        _uiState.update { current ->
            val next = !current.dropPinMode
            current.copy(
                dropPinMode = next,
                statusMessage = if (next) "Tap anywhere on the map to drop a pin" else null,
            )
        }
    }

    fun clearStatusMessage() {
        _uiState.update { it.copy(statusMessage = null) }
    }

    fun updateGeoQuery(q: String) {
        _uiState.update { it.copy(geoQuery = q) }
        geoSearchJob?.cancel()

        val trimmed = q.trim()
        if (trimmed.length < 2) {
            _uiState.update { it.copy(geoResults = emptyList(), isSearchingGeo = false) }
            return
        }

        geoSearchJob = viewModelScope.launch {
            delay(350L)
            _uiState.update { it.copy(isSearchingGeo = true) }
            val bundle = _uiState.value.bundle
            val biasLat = bundle?.trip?.centerLat
                ?: bundle?.stops?.firstOrNull { it.lat != null && it.lng != null }?.lat
            val biasLng = bundle?.trip?.centerLng
                ?: bundle?.stops?.firstOrNull { it.lat != null && it.lng != null }?.lng

            try {
                val results = api.searchGeo(
                    query = trimmed,
                    lat = biasLat,
                    lng = biasLng,
                    limit = 8,
                )
                _uiState.update { it.copy(geoResults = results, isSearchingGeo = false) }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update {
                    it.copy(
                        geoResults = emptyList(),
                        isSearchingGeo = false,
                    )
                }
            }
        }
    }

    fun addPlaceToTrip(place: GeoPlaceDto) {
        val tripId = _uiState.value.activeTripId ?: return
        val targetDayId = (_uiState.value.activeDayFilter as? DayFilter.Day)?.dayId

        viewModelScope.launch {
            try {
                val created = repo.createStop(
                    tripId = tripId,
                    body = CreateStopBody(
                        dayId = targetDayId,
                        name = place.name,
                        category = place.category,
                        address = place.address,
                        lat = place.lat,
                        lng = place.lng,
                        externalPlaceId = place.externalPlaceId,
                    ),
                )
                _uiState.update {
                    it.copy(
                        geoQuery = "",
                        geoResults = emptyList(),
                        isSearchingGeo = false,
                        selectedStopId = created.id,
                        statusMessage = "Added ${created.name}",
                    )
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Could not add place") }
            }
        }
    }

    suspend fun savePlaceToTrip(tripId: String, place: GeoPlaceDto): Result<Unit> {
        return try {
            val created = repo.createStop(
                tripId = tripId,
                body = CreateStopBody(
                    dayId = null,
                    name = place.name,
                    category = place.category,
                    address = place.address,
                    lat = place.lat,
                    lng = place.lng,
                    externalPlaceId = place.externalPlaceId,
                ),
            )
            _uiState.update { it.copy(statusMessage = "Saved ${created.name}") }
            Result.success(Unit)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    fun setStatusMessage(message: String) {
        _uiState.update { it.copy(statusMessage = message) }
    }

    fun dropPinAt(lat: Double, lng: Double) {
        val tripId = _uiState.value.activeTripId ?: return
        val targetDayId = (_uiState.value.activeDayFilter as? DayFilter.Day)?.dayId
        _uiState.update { it.copy(dropPinMode = false) }

        viewModelScope.launch {
            val reversed = runCatching { api.reverseGeo(lat, lng) }.getOrNull()
            val fallbackName = String.format(Locale.US, "Pin (%.4f, %.4f)", lat, lng)
            val name = reversed?.name?.takeIf { it.isNotBlank() } ?: fallbackName
            val category = reversed?.category?.takeIf { it.isNotBlank() } ?: "other"

            try {
                val created = repo.createStop(
                    tripId = tripId,
                    body = CreateStopBody(
                        dayId = targetDayId,
                        name = name,
                        category = category,
                        address = reversed?.address,
                        lat = lat,
                        lng = lng,
                        externalPlaceId = reversed?.externalPlaceId,
                    ),
                )
                _uiState.update {
                    it.copy(
                        selectedStopId = created.id,
                        statusMessage = "Dropped pin: ${created.name}",
                    )
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Could not drop pin") }
            }
        }
    }

    fun addDay() {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                val day = repo.createDay(tripId)
                _uiState.update {
                    it.copy(
                        activeDayFilter = DayFilter.Day(day.id),
                        statusMessage = "Added Day ${day.dayIndex}",
                    )
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to add day") }
            }
        }
    }

    fun deleteDay(dayId: String) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.deleteDay(tripId, dayId)
                _uiState.update { current ->
                    val nextFilter = if (current.activeDayFilter == DayFilter.Day(dayId)) {
                        DayFilter.All
                    } else {
                        current.activeDayFilter
                    }
                    current.copy(
                        activeDayFilter = nextFilter,
                        statusMessage = "Day deleted",
                    )
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to delete day") }
            }
        }
    }

    fun saveStop(stopId: String, body: UpdateStopBody) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.updateStop(tripId, stopId, body)
                _uiState.update {
                    it.copy(
                        editingStop = null,
                        statusMessage = "Stop updated",
                    )
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to update stop") }
            }
        }
    }

    fun toggleStopVisited(stop: StopDto) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.updateStop(tripId, stop.id, UpdateStopBody(visited = !stop.visited))
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to update stop") }
            }
        }
    }

    fun moveStopUp(stop: StopDto) {
        moveStopByOffset(stop, -1)
    }

    fun moveStopDown(stop: StopDto) {
        moveStopByOffset(stop, 1)
    }

    private fun moveStopByOffset(stop: StopDto, offset: Int) {
        val tripId = _uiState.value.activeTripId ?: return
        val bundle = _uiState.value.bundle ?: return
        val bucket = bundle.stops
            .filter { it.dayId == stop.dayId }
            .sortedWith(compareBy<StopDto>({ it.position }, { it.startTime ?: "" }, { it.createdAt }))
        val currentIdx = bucket.indexOfFirst { it.id == stop.id }
        if (currentIdx < 0) return
        val targetIdx = currentIdx + offset
        if (targetIdx !in bucket.indices) return

        val reordered = bucket.toMutableList()
        val moved = reordered.removeAt(currentIdx)
        reordered.add(targetIdx, moved)

        viewModelScope.launch {
            try {
                repo.reorderStops(tripId, stop.dayId, reordered.map { it.id })
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to reorder stops") }
            }
        }
    }

    fun deleteStop(stopId: String) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.deleteStop(tripId, stopId)
                _uiState.update { current ->
                    current.copy(
                        selectedStopId = if (current.selectedStopId == stopId) null else current.selectedStopId,
                        editingStop = if (current.editingStop?.id == stopId) null else current.editingStop,
                        statusMessage = "Stop deleted",
                    )
                }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to delete stop") }
            }
        }
    }

    fun optimizeActiveDay() {
        val tripId = _uiState.value.activeTripId ?: return
        val dayId = (_uiState.value.activeDayFilter as? DayFilter.Day)?.dayId ?: return

        viewModelScope.launch {
            try {
                val res = repo.optimizeDay(tripId, dayId)
                lastRouteKey = null
                val msg = if (res.savedMeters > 1.0) {
                    "Optimized route (saved ${formatDistance(res.savedMeters)})"
                } else {
                    "Route order is already optimal"
                }
                _uiState.update { it.copy(statusMessage = msg) }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to optimize day") }
            }
        }
    }

    suspend fun createBooking(body: CreateBookingBody): Result<Unit> {
        val tripId = _uiState.value.activeTripId
            ?: return Result.failure(IllegalStateException("No active trip selected"))
        return try {
            repo.createBooking(tripId, body)
            _uiState.update { it.copy(statusMessage = "Booking saved") }
            Result.success(Unit)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    fun deleteBooking(bookingId: String) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.deleteBooking(tripId, bookingId)
                _uiState.update { it.copy(statusMessage = "Booking removed") }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to delete booking") }
            }
        }
    }

    suspend fun createExpense(body: CreateExpenseBody): Result<Unit> {
        val tripId = _uiState.value.activeTripId
            ?: return Result.failure(IllegalStateException("No active trip selected"))
        return try {
            repo.createExpense(tripId, body)
            loadExpenseSummary(tripId)
            _uiState.update { it.copy(statusMessage = "Expense added") }
            Result.success(Unit)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    fun deleteExpense(expenseId: String) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.deleteExpense(tripId, expenseId)
                loadExpenseSummary(tripId)
                _uiState.update { it.copy(statusMessage = "Expense deleted") }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to delete expense") }
            }
        }
    }

    fun toggleSplitSettled(expenseId: String, splitId: String, settled: Boolean) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.toggleSplitSettled(tripId, expenseId, splitId, settled)
                loadExpenseSummary(tripId)
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to update split") }
            }
        }
    }

    suspend fun createChecklist(body: CreateChecklistBody): Result<Unit> {
        val tripId = _uiState.value.activeTripId
            ?: return Result.failure(IllegalStateException("No active trip selected"))
        return try {
            repo.createChecklist(tripId, body)
            _uiState.update { it.copy(statusMessage = "Checklist created") }
            Result.success(Unit)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    fun deleteChecklist(checklistId: String) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.deleteChecklist(tripId, checklistId)
                _uiState.update { it.copy(statusMessage = "Checklist deleted") }
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to delete checklist") }
            }
        }
    }

    fun addChecklistItem(checklistId: String, label: String) {
        val tripId = _uiState.value.activeTripId ?: return
        val trimmed = label.trim()
        if (trimmed.isEmpty()) return

        viewModelScope.launch {
            try {
                repo.addChecklistItem(tripId, checklistId, trimmed)
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to add item") }
            }
        }
    }

    fun toggleChecklistItem(checklistId: String, item: ChecklistItemDto) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.toggleChecklistItem(tripId, checklistId, item.id, !item.checked)
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to update item") }
            }
        }
    }

    fun deleteChecklistItem(checklistId: String, itemId: String) {
        val tripId = _uiState.value.activeTripId ?: return
        viewModelScope.launch {
            try {
                repo.deleteChecklistItem(tripId, checklistId, itemId)
            } catch (t: Throwable) {
                if (t is CancellationException) throw t
                _uiState.update { it.copy(statusMessage = t.message ?: "Failed to remove item") }
            }
        }
    }

    suspend fun previewIngest(text: String, dayId: String? = null): Result<IngestResponse> {
        val tripId = _uiState.value.activeTripId
            ?: return Result.failure(IllegalStateException("No active trip selected"))
        return try {
            val res = api.ingest(tripId, text = text, dayId = dayId, autoCommit = false)
            Result.success(res)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    suspend fun commitIngest(text: String, dayId: String? = null): Result<IngestResponse> {
        val tripId = _uiState.value.activeTripId
            ?: return Result.failure(IllegalStateException("No active trip selected"))
        return try {
            val res = repo.commitIngest(tripId, text = text, dayId = dayId)
            _uiState.update {
                it.copy(statusMessage = "Imported ${res.createdStopIds.size} stops, ${res.createdBookingIds.size} bookings")
            }
            Result.success(res)
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            Result.failure(t)
        }
    }

    fun updateServerUrl(url: String) {
        viewModelScope.launch {
            sessionStore.setServerUrl(url)
            _uiState.update { it.copy(statusMessage = "Server URL updated") }
        }
    }

    fun toggleDarkTheme(dark: Boolean) {
        viewModelScope.launch {
            sessionStore.setDarkTheme(dark)
        }
    }

    fun logout() {
        realtime.disconnect()
        bundleJob?.cancel()
        syncJob?.cancel()
        routeJob?.cancel()
        geoSearchJob?.cancel()
        viewModelScope.launch {
            runCatching { api.logout() }
            runCatching { repo.clearLocalCache() }
        }
    }

    override fun onCleared() {
        super.onCleared()
        realtime.disconnect()
    }

    companion object {
        fun Factory(container: AppContainer): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T {
                    return TripWorkspaceViewModel(
                        sessionStore = container.sessionStore,
                        api = container.api,
                        realtime = container.realtimeClient,
                        repo = container.syncRepository,
                    ) as T
                }
            }
    }
}
