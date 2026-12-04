package app.meridian.android.core.sync

import androidx.room.withTransaction
import app.meridian.android.core.db.AttachmentEntity
import app.meridian.android.core.db.BookingEntity
import app.meridian.android.core.db.ChecklistEntity
import app.meridian.android.core.db.ChecklistItemEntity
import app.meridian.android.core.db.DayEntity
import app.meridian.android.core.db.ExpenseEntity
import app.meridian.android.core.db.ExpenseSplitEntity
import app.meridian.android.core.db.MeridianDatabase
import app.meridian.android.core.db.StopEntity
import app.meridian.android.core.db.SyncCursorEntity
import app.meridian.android.core.db.TripEntity
import app.meridian.android.core.db.TripMemberEntity
import app.meridian.android.core.network.AttachmentDto
import app.meridian.android.core.network.BookingDto
import app.meridian.android.core.network.ChecklistDto
import app.meridian.android.core.network.ChecklistItemDto
import app.meridian.android.core.network.CreateBookingBody
import app.meridian.android.core.network.CreateChecklistBody
import app.meridian.android.core.network.CreateDayBody
import app.meridian.android.core.network.CreateExpenseBody
import app.meridian.android.core.network.CreateStopBody
import app.meridian.android.core.network.DayDto
import app.meridian.android.core.network.ExpenseDto
import app.meridian.android.core.network.ExpenseSplitDto
import app.meridian.android.core.network.IngestResponse
import app.meridian.android.core.network.MeridianApi
import app.meridian.android.core.network.OptimizeDayResponse
import app.meridian.android.core.network.StopDto
import app.meridian.android.core.network.SyncMemberDto
import app.meridian.android.core.network.TripCreateBody
import app.meridian.android.core.network.TripDto
import app.meridian.android.core.network.TripListItemDto
import app.meridian.android.core.network.TripSyncResponse
import app.meridian.android.core.network.UpdateStopBody
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class TripBundle(
    val trip: TripDto,
    val members: List<SyncMemberDto>,
    val days: List<DayDto>,
    val stops: List<StopDto>,
    val bookings: List<BookingDto>,
    val expenses: List<ExpenseDto>,
    val checklists: List<ChecklistDto>,
    val attachments: List<AttachmentDto>,
    val lastSyncedAt: String?,
)

object SyncReconciler {
    fun <T : Comparable<T>> mergeLists(
        existing: List<T>,
        updates: List<T>,
        deletedIds: Set<String>,
        idSelector: (T) -> String,
    ): List<T> {
        val byId = LinkedHashMap<String, T>()
        for (item in existing) {
            val id = idSelector(item)
            if (id !in deletedIds) {
                byId[id] = item
            }
        }
        for (item in updates) {
            byId[idSelector(item)] = item
        }
        return byId.values.toList()
    }

    fun applyTombstones(
        existingIds: List<String>,
        deletedIds: List<String>,
    ): List<String> {
        if (deletedIds.isEmpty()) return existingIds
        val tombstoneSet = deletedIds.toHashSet()
        return existingIds.filterNot { it in tombstoneSet }
    }
}

class TripSyncRepository(
    private val api: MeridianApi,
    private val db: MeridianDatabase,
) {
    private val dao = db.tripDao()
    private val syncMutex = Mutex()

    fun observeTrips(): Flow<List<TripListItemDto>> =
        combine(dao.observeAllTrips(), flowOf(Unit)) { list, _ ->
            list.map { it.toListItemDto() }
        }

    fun observeAllBookings(): Flow<List<BookingDto>> =
        combine(dao.observeAllBookings(), flowOf(Unit)) { list, _ ->
            list.map { it.toDto() }
        }

    fun observeTripBundle(tripId: String): Flow<TripBundle?> {
        val coreFlow = combine(
            dao.observeTrip(tripId),
            dao.observeMembers(tripId),
            dao.observeDays(tripId),
            dao.observeStops(tripId),
            dao.observeBookings(tripId),
        ) { trip, members, days, stops, bookings ->
            CoreSnapshot(trip, members, days, stops, bookings)
        }

        val secondaryFlow = combine(
            dao.observeExpenses(tripId),
            dao.observeExpenseSplits(tripId),
            dao.observeChecklists(tripId),
            dao.observeChecklistItems(tripId),
            dao.observeSyncCursor(tripId),
        ) { expenses, splits, checklists, checklistItems, cursor ->
            SecondarySnapshot(expenses, splits, checklists, checklistItems, cursor)
        }

        return combine(coreFlow, secondaryFlow, dao.observeAttachments(tripId)) { core, sec, attachments ->
            val tripEntity = core.trip ?: return@combine null
            val splitsByExpense = sec.splits.groupBy { it.expenseId }
            val itemsByChecklist = sec.checklistItems.groupBy { it.checklistId }

            TripBundle(
                trip = tripEntity.toTripDto(),
                members = core.members.map { it.toDto() },
                days = core.days.map { it.toDto() },
                stops = core.stops.map { it.toDto() },
                bookings = core.bookings.map { it.toDto() },
                expenses = sec.expenses.map { exp ->
                    exp.toDto(splitsByExpense[exp.id].orEmpty().map { it.toDto() })
                },
                checklists = sec.checklists.map { list ->
                    list.toDto(itemsByChecklist[list.id].orEmpty().map { it.toDto() })
                },
                attachments = attachments.map { it.toDto() },
                lastSyncedAt = sec.cursor,
            )
        }
    }

    suspend fun refreshTrips(): List<TripListItemDto> {
        val remote = api.listTrips()
        val entities = remote.map { dto ->
            TripEntity(
                id = dto.id,
                ownerId = dto.ownerId,
                title = dto.title,
                subtitle = dto.subtitle,
                destination = dto.destination,
                startDate = dto.startDate,
                endDate = dto.endDate,
                timezone = dto.timezone,
                currency = dto.currency,
                coverImageUrl = dto.coverImageUrl,
                centerLat = dto.centerLat,
                centerLng = dto.centerLng,
                defaultZoom = dto.defaultZoom,
                budgetCents = dto.budgetCents,
                visibility = dto.visibility,
                shareToken = dto.shareToken,
                archivedAt = dto.archivedAt,
                createdAt = dto.createdAt,
                updatedAt = dto.updatedAt,
                role = dto.role,
                dayCount = dto.dayCount,
                stopCount = dto.stopCount,
            )
        }
        dao.replaceTripList(entities)
        return remote
    }

    suspend fun syncTrip(tripId: String, forceFull: Boolean = false): TripSyncResponse =
        syncMutex.withLock {
            val since = if (forceFull) null else dao.getSyncCursor(tripId)
            val response = api.syncTrip(tripId, since)
            commitSyncResponse(tripId, response)
            response
        }

    private suspend fun commitSyncResponse(tripId: String, res: TripSyncResponse) {
        val existingTrip = dao.getTrip(tripId)
        val tripEntity = TripEntity(
            id = res.trip.id,
            ownerId = res.trip.ownerId,
            title = res.trip.title,
            subtitle = res.trip.subtitle,
            destination = res.trip.destination,
            startDate = res.trip.startDate,
            endDate = res.trip.endDate,
            timezone = res.trip.timezone,
            currency = res.trip.currency,
            coverImageUrl = res.trip.coverImageUrl,
            centerLat = res.trip.centerLat,
            centerLng = res.trip.centerLng,
            defaultZoom = res.trip.defaultZoom,
            budgetCents = res.trip.budgetCents,
            visibility = res.trip.visibility,
            shareToken = res.trip.shareToken,
            archivedAt = res.trip.archivedAt,
            createdAt = res.trip.createdAt,
            updatedAt = res.trip.updatedAt,
            role = existingTrip?.role ?: "owner",
            dayCount = if (res.isFullSync) res.days.size else existingTrip?.dayCount ?: 0,
            stopCount = if (res.isFullSync) res.stops.size else existingTrip?.stopCount ?: 0,
        )

        db.withTransaction {
            dao.upsertTrip(tripEntity)

            if (res.isFullSync) {
                dao.clearMembersForTrip(tripId)
                dao.clearDaysForTrip(tripId)
                dao.clearStopsForTrip(tripId)
                dao.clearBookingsForTrip(tripId)
                dao.clearExpensesForTrip(tripId)
                dao.clearExpenseSplitsForTrip(tripId)
                dao.clearChecklistsForTrip(tripId)
                dao.clearChecklistItemsForTrip(tripId)
                dao.clearAttachmentsForTrip(tripId)
            } else {
                res.deleted.days.chunked(400).forEach { dao.deleteDaysByIds(tripId, it) }
                res.deleted.stops.chunked(400).forEach { dao.deleteStopsByIds(tripId, it) }
                res.deleted.bookings.chunked(400).forEach { dao.deleteBookingsByIds(tripId, it) }
                res.deleted.expenses.chunked(400).forEach {
                    dao.deleteExpensesByIds(tripId, it)
                    dao.deleteSplitsByExpenseIds(tripId, it)
                }
                res.deleted.checklists.chunked(400).forEach { dao.deleteChecklistsByIds(tripId, it) }
                res.deleted.checklistItems.chunked(400).forEach {
                    dao.deleteChecklistItemsByIds(tripId, it)
                }
                res.deleted.attachments.chunked(400).forEach {
                    dao.deleteAttachmentsByIds(tripId, it)
                }
            }

            if (res.members.isNotEmpty()) {
                if (!res.isFullSync) {
                    dao.clearMembersForTrip(tripId)
                }
                dao.upsertMembers(res.members.map { it.toEntity() })
            }
            if (res.days.isNotEmpty()) dao.upsertDays(res.days.map { it.toEntity() })
            if (res.stops.isNotEmpty()) dao.upsertStops(res.stops.map { it.toEntity() })
            if (res.bookings.isNotEmpty()) dao.upsertBookings(res.bookings.map { it.toEntity() })
            if (res.expenses.isNotEmpty()) dao.upsertExpenses(res.expenses.map { it.toEntity() })
            if (res.expenseSplits.isNotEmpty()) {
                val updatedExpenseIds = res.expenses.map { it.id }.distinct()
                updatedExpenseIds.chunked(400).forEach { dao.deleteSplitsByExpenseIds(tripId, it) }
                dao.upsertExpenseSplits(res.expenseSplits.map { it.toEntity(tripId) })
            }
            if (res.checklists.isNotEmpty()) dao.upsertChecklists(res.checklists.map { it.toEntity() })
            if (res.checklistItems.isNotEmpty()) {
                dao.upsertChecklistItems(res.checklistItems.map { it.toEntity() })
            }
            if (res.attachments.isNotEmpty()) dao.upsertAttachments(res.attachments.map { it.toEntity() })

            dao.upsertSyncCursor(SyncCursorEntity(tripId = tripId, lastServerTime = res.serverTime))
        }
    }

    suspend fun clearLocalCache() {
        dao.clearAllLocalData()
    }

    suspend fun createTrip(body: TripCreateBody): TripDto {
        val created = api.createTrip(body)
        refreshTrips()
        syncTrip(created.id, forceFull = true)
        return created
    }

    suspend fun duplicateTrip(tripId: String, title: String? = null): TripDto {
        val copy = api.duplicateTrip(tripId, title)
        refreshTrips()
        syncTrip(copy.id, forceFull = true)
        return copy
    }

    suspend fun syncAllTrips(trips: List<TripListItemDto>) {
        for (trip in trips) {
            if (trip.archivedAt == null) {
                runCatching { syncTrip(trip.id) }
            }
        }
    }

    suspend fun createDay(tripId: String, title: String? = null): DayDto {
        val day = api.createDay(tripId, CreateDayBody(title = title))
        syncTrip(tripId)
        return day
    }

    suspend fun deleteDay(tripId: String, dayId: String) {
        api.deleteDay(tripId, dayId)
        syncTrip(tripId)
    }

    suspend fun createStop(tripId: String, body: CreateStopBody): StopDto {
        val stop = api.createStop(tripId, body)
        syncTrip(tripId)
        return stop
    }

    suspend fun updateStop(tripId: String, stopId: String, body: UpdateStopBody): StopDto {
        val stop = api.updateStop(tripId, stopId, body)
        syncTrip(tripId)
        return stop
    }

    suspend fun deleteStop(tripId: String, stopId: String) {
        api.deleteStop(tripId, stopId)
        syncTrip(tripId)
    }

    suspend fun reorderStops(tripId: String, dayId: String?, stopIds: List<String>) {
        api.reorderStops(tripId, dayId, stopIds)
        syncTrip(tripId)
    }

    suspend fun optimizeDay(tripId: String, dayId: String): OptimizeDayResponse {
        val res = api.optimizeDay(tripId, dayId)
        syncTrip(tripId)
        return res
    }

    suspend fun createBooking(tripId: String, body: CreateBookingBody): BookingDto {
        val created = api.createBooking(tripId, body)
        syncTrip(tripId)
        return created
    }

    suspend fun deleteBooking(tripId: String, bookingId: String) {
        api.deleteBooking(tripId, bookingId)
        syncTrip(tripId)
    }

    suspend fun createExpense(tripId: String, body: CreateExpenseBody): ExpenseDto {
        val created = api.createExpense(tripId, body)
        syncTrip(tripId)
        return created
    }

    suspend fun deleteExpense(tripId: String, expenseId: String) {
        api.deleteExpense(tripId, expenseId)
        syncTrip(tripId)
    }

    suspend fun toggleSplitSettled(
        tripId: String,
        expenseId: String,
        splitId: String,
        settled: Boolean,
    ) {
        api.settleSplit(tripId, expenseId, splitId, settled)
        syncTrip(tripId)
    }

    suspend fun createChecklist(tripId: String, body: CreateChecklistBody): ChecklistDto {
        val created = api.createChecklist(tripId, body)
        syncTrip(tripId)
        return created
    }

    suspend fun deleteChecklist(tripId: String, checklistId: String) {
        api.deleteChecklist(tripId, checklistId)
        syncTrip(tripId)
    }

    suspend fun addChecklistItem(
        tripId: String,
        checklistId: String,
        label: String,
    ): ChecklistItemDto {
        val item = api.createChecklistItem(tripId, checklistId, label)
        syncTrip(tripId)
        return item
    }

    suspend fun toggleChecklistItem(
        tripId: String,
        checklistId: String,
        itemId: String,
        checked: Boolean,
    ): ChecklistItemDto {
        val item = api.updateChecklistItem(tripId, checklistId, itemId, checked = checked)
        syncTrip(tripId)
        return item
    }

    suspend fun deleteChecklistItem(tripId: String, checklistId: String, itemId: String) {
        api.deleteChecklistItem(tripId, checklistId, itemId)
        syncTrip(tripId)
    }

    suspend fun commitIngest(
        tripId: String,
        text: String,
        dayId: String? = null,
    ): IngestResponse {
        val res = api.ingest(tripId, text = text, dayId = dayId, autoCommit = true)
        syncTrip(tripId)
        return res
    }
}

private data class CoreSnapshot(
    val trip: TripEntity?,
    val members: List<TripMemberEntity>,
    val days: List<DayEntity>,
    val stops: List<StopEntity>,
    val bookings: List<BookingEntity>,
)

private data class SecondarySnapshot(
    val expenses: List<ExpenseEntity>,
    val splits: List<ExpenseSplitEntity>,
    val checklists: List<ChecklistEntity>,
    val checklistItems: List<ChecklistItemEntity>,
    val cursor: String?,
)

private fun TripEntity.toTripDto() = TripDto(
    id = id,
    ownerId = ownerId,
    title = title,
    subtitle = subtitle,
    destination = destination,
    startDate = startDate,
    endDate = endDate,
    timezone = timezone,
    currency = currency,
    coverImageUrl = coverImageUrl,
    centerLat = centerLat,
    centerLng = centerLng,
    defaultZoom = defaultZoom,
    budgetCents = budgetCents,
    visibility = visibility,
    shareToken = shareToken,
    archivedAt = archivedAt,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun TripEntity.toListItemDto() = TripListItemDto(
    id = id,
    ownerId = ownerId,
    title = title,
    subtitle = subtitle,
    destination = destination,
    startDate = startDate,
    endDate = endDate,
    timezone = timezone,
    currency = currency,
    coverImageUrl = coverImageUrl,
    centerLat = centerLat,
    centerLng = centerLng,
    defaultZoom = defaultZoom,
    budgetCents = budgetCents,
    visibility = visibility,
    shareToken = shareToken,
    archivedAt = archivedAt,
    createdAt = createdAt,
    updatedAt = updatedAt,
    role = role,
    dayCount = dayCount,
    stopCount = stopCount,
)

private fun SyncMemberDto.toEntity() = TripMemberEntity(
    id = id,
    tripId = tripId,
    userId = userId,
    role = role,
    joinedAt = joinedAt,
    name = name,
    email = email,
    avatarUrl = avatarUrl,
)

private fun TripMemberEntity.toDto() = SyncMemberDto(
    id = id,
    tripId = tripId,
    userId = userId,
    role = role,
    joinedAt = joinedAt,
    name = name,
    email = email,
    avatarUrl = avatarUrl,
)

private fun DayDto.toEntity() = DayEntity(
    id = id,
    tripId = tripId,
    dayIndex = dayIndex,
    date = date,
    title = title,
    notes = notes,
    color = color,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun DayEntity.toDto() = DayDto(
    id = id,
    tripId = tripId,
    dayIndex = dayIndex,
    date = date,
    title = title,
    notes = notes,
    color = color,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun StopDto.toEntity() = StopEntity(
    id = id,
    tripId = tripId,
    dayId = dayId,
    position = position,
    name = name,
    category = category,
    address = address,
    lat = lat,
    lng = lng,
    externalPlaceId = externalPlaceId,
    startTime = startTime,
    durationMinutes = durationMinutes,
    notes = notes,
    url = url,
    phone = phone,
    estimatedCostCents = estimatedCostCents,
    currency = currency,
    visited = visited,
    transportModeToNext = transportModeToNext,
    createdById = createdById,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun StopEntity.toDto() = StopDto(
    id = id,
    tripId = tripId,
    dayId = dayId,
    position = position,
    name = name,
    category = category,
    address = address,
    lat = lat,
    lng = lng,
    externalPlaceId = externalPlaceId,
    startTime = startTime,
    durationMinutes = durationMinutes,
    notes = notes,
    url = url,
    phone = phone,
    estimatedCostCents = estimatedCostCents,
    currency = currency,
    visited = visited,
    transportModeToNext = transportModeToNext,
    createdById = createdById,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun BookingDto.toEntity() = BookingEntity(
    id = id,
    tripId = tripId,
    dayId = dayId,
    stopId = stopId,
    type = type,
    title = title,
    provider = provider,
    confirmationCode = confirmationCode,
    startsAt = startsAt,
    endsAt = endsAt,
    timezone = timezone,
    locationName = locationName,
    lat = lat,
    lng = lng,
    priceCents = priceCents,
    currency = currency,
    notes = notes,
    createdById = createdById,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun BookingEntity.toDto() = BookingDto(
    id = id,
    tripId = tripId,
    dayId = dayId,
    stopId = stopId,
    type = type,
    title = title,
    provider = provider,
    confirmationCode = confirmationCode,
    startsAt = startsAt,
    endsAt = endsAt,
    timezone = timezone,
    locationName = locationName,
    lat = lat,
    lng = lng,
    priceCents = priceCents,
    currency = currency,
    notes = notes,
    createdById = createdById,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun ExpenseDto.toEntity() = ExpenseEntity(
    id = id,
    tripId = tripId,
    paidByUserId = paidByUserId,
    stopId = stopId,
    bookingId = bookingId,
    title = title,
    category = category,
    amountCents = amountCents,
    currency = currency,
    incurredOn = incurredOn,
    splitType = splitType,
    notes = notes,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun ExpenseEntity.toDto(splits: List<ExpenseSplitDto>) = ExpenseDto(
    id = id,
    tripId = tripId,
    paidByUserId = paidByUserId,
    stopId = stopId,
    bookingId = bookingId,
    title = title,
    category = category,
    amountCents = amountCents,
    currency = currency,
    incurredOn = incurredOn,
    splitType = splitType,
    notes = notes,
    createdAt = createdAt,
    updatedAt = updatedAt,
    splits = splits,
)

private fun ExpenseSplitDto.toEntity(tripId: String) = ExpenseSplitEntity(
    id = id,
    tripId = tripId,
    expenseId = expenseId,
    userId = userId,
    amountCents = amountCents,
    settled = settled,
    settledAt = settledAt,
)

private fun ExpenseSplitEntity.toDto() = ExpenseSplitDto(
    id = id,
    expenseId = expenseId,
    userId = userId,
    amountCents = amountCents,
    settled = settled,
    settledAt = settledAt,
)

private fun ChecklistDto.toEntity() = ChecklistEntity(
    id = id,
    tripId = tripId,
    title = title,
    kind = kind,
    isPersonal = isPersonal,
    ownerId = ownerId,
    position = position,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun ChecklistEntity.toDto(items: List<ChecklistItemDto>) = ChecklistDto(
    id = id,
    tripId = tripId,
    title = title,
    kind = kind,
    isPersonal = isPersonal,
    ownerId = ownerId,
    position = position,
    createdAt = createdAt,
    updatedAt = updatedAt,
    items = items,
)

private fun ChecklistItemDto.toEntity() = ChecklistItemEntity(
    id = id,
    checklistId = checklistId,
    tripId = tripId,
    label = label,
    checked = checked,
    assigneeUserId = assigneeUserId,
    position = position,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun ChecklistItemEntity.toDto() = ChecklistItemDto(
    id = id,
    checklistId = checklistId,
    tripId = tripId,
    label = label,
    checked = checked,
    assigneeUserId = assigneeUserId,
    position = position,
    createdAt = createdAt,
    updatedAt = updatedAt,
)

private fun AttachmentDto.toEntity() = AttachmentEntity(
    id = id,
    tripId = tripId,
    uploadedById = uploadedById,
    entityType = entityType,
    entityId = entityId,
    filename = filename,
    mimeType = mimeType,
    sizeBytes = sizeBytes,
    createdAt = createdAt,
)

private fun AttachmentEntity.toDto() = AttachmentDto(
    id = id,
    tripId = tripId,
    uploadedById = uploadedById,
    entityType = entityType,
    entityId = entityId,
    filename = filename,
    mimeType = mimeType,
    sizeBytes = sizeBytes,
    createdAt = createdAt,
)
