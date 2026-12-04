package app.meridian.android.core.db

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
interface TripDao {
    @Query("SELECT * FROM trips ORDER BY updatedAt DESC")
    fun observeAllTrips(): Flow<List<TripEntity>>

    @Query("SELECT * FROM trips WHERE id = :tripId LIMIT 1")
    fun observeTrip(tripId: String): Flow<TripEntity?>

    @Query("SELECT * FROM trips WHERE id = :tripId LIMIT 1")
    suspend fun getTrip(tripId: String): TripEntity?

    @Query("SELECT * FROM trip_members WHERE tripId = :tripId ORDER BY joinedAt ASC")
    fun observeMembers(tripId: String): Flow<List<TripMemberEntity>>

    @Query("SELECT * FROM days WHERE tripId = :tripId ORDER BY dayIndex ASC")
    fun observeDays(tripId: String): Flow<List<DayEntity>>

    @Query("SELECT * FROM stops WHERE tripId = :tripId ORDER BY position ASC, createdAt ASC")
    fun observeStops(tripId: String): Flow<List<StopEntity>>

    @Query("SELECT * FROM bookings WHERE tripId = :tripId ORDER BY startsAt ASC, createdAt ASC")
    fun observeBookings(tripId: String): Flow<List<BookingEntity>>

    @Query("SELECT * FROM bookings ORDER BY startsAt ASC, createdAt DESC")
    fun observeAllBookings(): Flow<List<BookingEntity>>

    @Query("SELECT * FROM expenses WHERE tripId = :tripId ORDER BY incurredOn DESC, createdAt DESC")
    fun observeExpenses(tripId: String): Flow<List<ExpenseEntity>>

    @Query("SELECT * FROM expense_splits WHERE tripId = :tripId")
    fun observeExpenseSplits(tripId: String): Flow<List<ExpenseSplitEntity>>

    @Query("SELECT * FROM checklists WHERE tripId = :tripId ORDER BY position ASC, createdAt ASC")
    fun observeChecklists(tripId: String): Flow<List<ChecklistEntity>>

    @Query("SELECT * FROM checklist_items WHERE tripId = :tripId ORDER BY position ASC, createdAt ASC")
    fun observeChecklistItems(tripId: String): Flow<List<ChecklistItemEntity>>

    @Query("SELECT * FROM attachments WHERE tripId = :tripId ORDER BY createdAt DESC")
    fun observeAttachments(tripId: String): Flow<List<AttachmentEntity>>

    @Query("SELECT lastServerTime FROM sync_cursors WHERE tripId = :tripId LIMIT 1")
    suspend fun getSyncCursor(tripId: String): String?

    @Query("SELECT lastServerTime FROM sync_cursors WHERE tripId = :tripId LIMIT 1")
    fun observeSyncCursor(tripId: String): Flow<String?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTrips(items: List<TripEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTrip(item: TripEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMembers(items: List<TripMemberEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDays(items: List<DayEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertStops(items: List<StopEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertBookings(items: List<BookingEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertExpenses(items: List<ExpenseEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertExpenseSplits(items: List<ExpenseSplitEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertChecklists(items: List<ChecklistEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertChecklistItems(items: List<ChecklistItemEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAttachments(items: List<AttachmentEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSyncCursor(cursor: SyncCursorEntity)

    @Query("DELETE FROM trips WHERE id NOT IN (:keepIds)")
    suspend fun deleteTripsNotIn(keepIds: List<String>)

    @Query("DELETE FROM trips")
    suspend fun deleteAllTrips()

    @Query("DELETE FROM trip_members WHERE tripId = :tripId")
    suspend fun clearMembersForTrip(tripId: String)

    @Query("DELETE FROM days WHERE tripId = :tripId")
    suspend fun clearDaysForTrip(tripId: String)

    @Query("DELETE FROM stops WHERE tripId = :tripId")
    suspend fun clearStopsForTrip(tripId: String)

    @Query("DELETE FROM bookings WHERE tripId = :tripId")
    suspend fun clearBookingsForTrip(tripId: String)

    @Query("DELETE FROM expenses WHERE tripId = :tripId")
    suspend fun clearExpensesForTrip(tripId: String)

    @Query("DELETE FROM expense_splits WHERE tripId = :tripId")
    suspend fun clearExpenseSplitsForTrip(tripId: String)

    @Query("DELETE FROM checklists WHERE tripId = :tripId")
    suspend fun clearChecklistsForTrip(tripId: String)

    @Query("DELETE FROM checklist_items WHERE tripId = :tripId")
    suspend fun clearChecklistItemsForTrip(tripId: String)

    @Query("DELETE FROM attachments WHERE tripId = :tripId")
    suspend fun clearAttachmentsForTrip(tripId: String)

    @Query("DELETE FROM days WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteDaysByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM stops WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteStopsByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM bookings WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteBookingsByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM expenses WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteExpensesByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM expense_splits WHERE tripId = :tripId AND expenseId IN (:expenseIds)")
    suspend fun deleteSplitsByExpenseIds(tripId: String, expenseIds: List<String>)

    @Query("DELETE FROM checklists WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteChecklistsByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM checklist_items WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteChecklistItemsByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM attachments WHERE tripId = :tripId AND id IN (:ids)")
    suspend fun deleteAttachmentsByIds(tripId: String, ids: List<String>)

    @Query("DELETE FROM checklist_items WHERE checklistId = :checklistId")
    suspend fun deleteItemsByChecklistId(checklistId: String)

    @Transaction
    suspend fun replaceTripList(entities: List<TripEntity>) {
        if (entities.isEmpty()) {
            deleteAllTrips()
            return
        }
        deleteTripsNotIn(entities.map { it.id })
        upsertTrips(entities)
    }

    @Transaction
    suspend fun clearAllLocalData() {
        deleteAllTrips()
    }
}
