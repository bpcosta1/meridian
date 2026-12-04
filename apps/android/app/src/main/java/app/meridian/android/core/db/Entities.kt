package app.meridian.android.core.db

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "trips")
data class TripEntity(
    @PrimaryKey val id: String,
    val ownerId: String,
    val title: String,
    val subtitle: String?,
    val destination: String?,
    val startDate: String?,
    val endDate: String?,
    val timezone: String,
    val currency: String,
    val coverImageUrl: String?,
    val centerLat: Double?,
    val centerLng: Double?,
    val defaultZoom: Double,
    val budgetCents: Int?,
    val visibility: String,
    val shareToken: String?,
    val archivedAt: String?,
    val createdAt: String,
    val updatedAt: String,
    val role: String = "owner",
    val dayCount: Int = 0,
    val stopCount: Int = 0,
)

@Entity(
    tableName = "trip_members",
    indices = [Index("tripId")],
)
data class TripMemberEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val userId: String,
    val role: String,
    val joinedAt: String,
    val name: String,
    val email: String,
    val avatarUrl: String?,
)

@Entity(
    tableName = "days",
    indices = [Index("tripId")],
)
data class DayEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val dayIndex: Int,
    val date: String?,
    val title: String?,
    val notes: String?,
    val color: String?,
    val createdAt: String,
    val updatedAt: String,
)

@Entity(
    tableName = "stops",
    indices = [Index("tripId"), Index("dayId")],
)
data class StopEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val dayId: String?,
    val position: Int,
    val name: String,
    val category: String,
    val address: String?,
    val lat: Double?,
    val lng: Double?,
    val externalPlaceId: String?,
    val startTime: String?,
    val durationMinutes: Int?,
    val notes: String?,
    val url: String?,
    val phone: String?,
    val estimatedCostCents: Int?,
    val currency: String?,
    val visited: Boolean,
    val transportModeToNext: String,
    val createdById: String?,
    val createdAt: String,
    val updatedAt: String,
)

@Entity(
    tableName = "bookings",
    indices = [Index("tripId")],
)
data class BookingEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val dayId: String?,
    val stopId: String?,
    val type: String,
    val title: String,
    val provider: String?,
    val confirmationCode: String?,
    val startsAt: String?,
    val endsAt: String?,
    val timezone: String?,
    val locationName: String?,
    val lat: Double?,
    val lng: Double?,
    val priceCents: Int?,
    val currency: String?,
    val notes: String?,
    val createdById: String?,
    val createdAt: String,
    val updatedAt: String,
)

@Entity(
    tableName = "expenses",
    indices = [Index("tripId")],
)
data class ExpenseEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val paidByUserId: String,
    val stopId: String?,
    val bookingId: String?,
    val title: String,
    val category: String,
    val amountCents: Int,
    val currency: String,
    val incurredOn: String?,
    val splitType: String,
    val notes: String?,
    val createdAt: String,
    val updatedAt: String,
)

@Entity(
    tableName = "expense_splits",
    indices = [Index("expenseId"), Index("tripId")],
)
data class ExpenseSplitEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val expenseId: String,
    val userId: String,
    val amountCents: Int,
    val settled: Boolean,
    val settledAt: String?,
)

@Entity(
    tableName = "checklists",
    indices = [Index("tripId")],
)
data class ChecklistEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val title: String,
    val kind: String,
    val isPersonal: Boolean,
    val ownerId: String,
    val position: Int,
    val createdAt: String,
    val updatedAt: String,
)

@Entity(
    tableName = "checklist_items",
    indices = [Index("checklistId"), Index("tripId")],
)
data class ChecklistItemEntity(
    @PrimaryKey val id: String,
    val checklistId: String,
    val tripId: String,
    val label: String,
    val checked: Boolean,
    val assigneeUserId: String?,
    val position: Int,
    val createdAt: String,
    val updatedAt: String,
)

@Entity(
    tableName = "attachments",
    indices = [Index("tripId")],
)
data class AttachmentEntity(
    @PrimaryKey val id: String,
    val tripId: String,
    val uploadedById: String?,
    val entityType: String,
    val entityId: String,
    val filename: String,
    val mimeType: String,
    val sizeBytes: Long,
    val createdAt: String,
)

@Entity(tableName = "sync_cursors")
data class SyncCursorEntity(
    @PrimaryKey val tripId: String,
    val lastServerTime: String,
)
