package app.meridian.android.core.network

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class MeridianErrorDetail(
    val code: String? = null,
    val message: String,
    val requestId: String? = null,
)

@Serializable
data class MeridianErrorEnvelope(
    val error: MeridianErrorDetail,
)

@Serializable
data class OkResponse(
    val ok: Boolean = true,
)

@Serializable
data class MetaFeatures(
    val registrationEnabled: Boolean = true,
    val realtimeEnabled: Boolean = true,
    val aiIngestEnabled: Boolean = false,
    val storageDriver: String = "local",
    val publicSharingEnabled: Boolean = true,
)

@Serializable
data class MetaResponse(
    val name: String = "Meridian",
    val instanceName: String = "Meridian",
    val version: String = "0.1.0",
    val deploymentMode: String = "self-hosted",
    val features: MetaFeatures = MetaFeatures(),
)

@Serializable
data class UserProfile(
    val id: String,
    val email: String,
    val name: String,
    val avatarUrl: String? = null,
    val instanceRole: String = "user",
    val homeCurrency: String = "USD",
    val preferences: Map<String, JsonElement> = emptyMap(),
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class AuthSessionResponse(
    val user: UserProfile,
    val accessToken: String,
    val refreshToken: String,
    val expiresAt: String,
)

@Serializable
data class LoginBody(
    val email: String,
    val password: String,
    val deviceName: String? = null,
)

@Serializable
data class RegisterBody(
    val email: String,
    val name: String,
    val password: String,
    val homeCurrency: String? = null,
    val deviceName: String? = null,
)

@Serializable
data class RefreshBody(
    val refreshToken: String,
    val deviceName: String? = null,
)

@Serializable
data class LogoutBody(
    val refreshToken: String? = null,
)

@Serializable
data class TripDto(
    val id: String,
    val ownerId: String,
    val title: String,
    val subtitle: String? = null,
    val destination: String? = null,
    val startDate: String? = null,
    val endDate: String? = null,
    val timezone: String = "UTC",
    val currency: String = "USD",
    val coverImageUrl: String? = null,
    val centerLat: Double? = null,
    val centerLng: Double? = null,
    val defaultZoom: Double = 11.0,
    val budgetCents: Int? = null,
    val visibility: String = "private",
    val shareToken: String? = null,
    val archivedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class TripListItemDto(
    val id: String,
    val ownerId: String,
    val title: String,
    val subtitle: String? = null,
    val destination: String? = null,
    val startDate: String? = null,
    val endDate: String? = null,
    val timezone: String = "UTC",
    val currency: String = "USD",
    val coverImageUrl: String? = null,
    val centerLat: Double? = null,
    val centerLng: Double? = null,
    val defaultZoom: Double = 11.0,
    val budgetCents: Int? = null,
    val visibility: String = "private",
    val shareToken: String? = null,
    val archivedAt: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val role: String = "owner",
    val dayCount: Int = 0,
    val stopCount: Int = 0,
)

@Serializable
data class TripListResponse(
    val trips: List<TripListItemDto> = emptyList(),
)

@Serializable
data class TripResponse(
    val trip: TripDto,
)

@Serializable
data class TripCreateBody(
    val title: String,
    val subtitle: String? = null,
    val destination: String? = null,
    val startDate: String? = null,
    val endDate: String? = null,
    val timezone: String? = null,
    val currency: String? = null,
    val centerLat: Double? = null,
    val centerLng: Double? = null,
    val budgetCents: Int? = null,
)

@Serializable
data class DuplicateTripBody(
    val title: String? = null,
)

@Serializable
data class SyncMemberDto(
    val id: String,
    val tripId: String,
    val userId: String,
    val role: String,
    val joinedAt: String,
    val name: String,
    val email: String,
    val avatarUrl: String? = null,
)

@Serializable
data class DayDto(
    val id: String,
    val tripId: String,
    val dayIndex: Int,
    val date: String? = null,
    val title: String? = null,
    val notes: String? = null,
    val color: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class DayResponse(
    val day: DayDto,
)

@Serializable
data class DayListResponse(
    val days: List<DayDto> = emptyList(),
)

@Serializable
data class CreateDayBody(
    val date: String? = null,
    val title: String? = null,
    val notes: String? = null,
    val color: String? = null,
    val dayIndex: Int? = null,
)

@Serializable
data class StopDto(
    val id: String,
    val tripId: String,
    val dayId: String? = null,
    val position: Int = 0,
    val name: String,
    val category: String = "other",
    val address: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val externalPlaceId: String? = null,
    val startTime: String? = null,
    val durationMinutes: Int? = null,
    val notes: String? = null,
    val url: String? = null,
    val phone: String? = null,
    val estimatedCostCents: Int? = null,
    val currency: String? = null,
    val visited: Boolean = false,
    val transportModeToNext: String = "walk",
    val createdById: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class StopResponse(
    val stop: StopDto,
)

@Serializable
data class StopListResponse(
    val stops: List<StopDto> = emptyList(),
)

@Serializable
data class CreateStopBody(
    val dayId: String? = null,
    val name: String,
    val category: String? = null,
    val address: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val externalPlaceId: String? = null,
    val startTime: String? = null,
    val durationMinutes: Int? = null,
    val notes: String? = null,
    val url: String? = null,
    val phone: String? = null,
    val estimatedCostCents: Int? = null,
    val currency: String? = null,
    val visited: Boolean? = null,
    val transportModeToNext: String? = null,
)

@Serializable
data class UpdateStopBody(
    val dayId: String? = null,
    val position: Int? = null,
    val name: String? = null,
    val category: String? = null,
    val address: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val startTime: String? = null,
    val durationMinutes: Int? = null,
    val notes: String? = null,
    val url: String? = null,
    val phone: String? = null,
    val estimatedCostCents: Int? = null,
    val currency: String? = null,
    val visited: Boolean? = null,
    val transportModeToNext: String? = null,
)

@Serializable
data class ReorderStopsBody(
    val dayId: String? = null,
    val stopIds: List<String>,
)

@Serializable
data class BookingDto(
    val id: String,
    val tripId: String,
    val dayId: String? = null,
    val stopId: String? = null,
    val type: String = "other",
    val title: String,
    val provider: String? = null,
    val confirmationCode: String? = null,
    val startsAt: String? = null,
    val endsAt: String? = null,
    val timezone: String? = null,
    val locationName: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val priceCents: Int? = null,
    val currency: String? = null,
    val notes: String? = null,
    val metadata: Map<String, JsonElement> = emptyMap(),
    val createdById: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class BookingResponse(
    val booking: BookingDto,
)

@Serializable
data class CreateBookingBody(
    val dayId: String? = null,
    val stopId: String? = null,
    val type: String = "other",
    val title: String,
    val provider: String? = null,
    val confirmationCode: String? = null,
    val startsAt: String? = null,
    val endsAt: String? = null,
    val timezone: String? = null,
    val locationName: String? = null,
    val priceCents: Int? = null,
    val currency: String? = null,
    val notes: String? = null,
)

@Serializable
data class ExpenseSplitDto(
    val id: String,
    val expenseId: String,
    val userId: String,
    val amountCents: Int,
    val settled: Boolean = false,
    val settledAt: String? = null,
)

@Serializable
data class ExpenseDto(
    val id: String,
    val tripId: String,
    val paidByUserId: String,
    val stopId: String? = null,
    val bookingId: String? = null,
    val title: String,
    val category: String = "other",
    val amountCents: Int,
    val currency: String = "USD",
    val incurredOn: String? = null,
    val splitType: String = "equal",
    val notes: String? = null,
    val createdAt: String = "",
    val updatedAt: String = "",
    val splits: List<ExpenseSplitDto> = emptyList(),
)

@Serializable
data class ExpenseResponse(
    val expense: ExpenseDto,
)

@Serializable
data class ExactSplitInput(
    val userId: String,
    val amountCents: Int,
)

@Serializable
data class CreateExpenseBody(
    val paidByUserId: String? = null,
    val title: String,
    val category: String = "other",
    val amountCents: Int,
    val currency: String? = null,
    val incurredOn: String? = null,
    val splitType: String = "equal",
    val participantUserIds: List<String>? = null,
    val splits: List<ExactSplitInput>? = null,
    val notes: String? = null,
)

@Serializable
data class SettleSplitBody(
    val settled: Boolean,
)

@Serializable
data class ExpenseSplitResponse(
    val split: ExpenseSplitDto,
)

@Serializable
data class CategoryTotalDto(
    val category: String,
    val currency: String,
    val totalCents: Int,
    val count: Int,
)

@Serializable
data class TripBudgetSummaryDto(
    val budgetCents: Int? = null,
    val currency: String,
    val spentInTripCurrencyCents: Int,
    val remainingCents: Int? = null,
)

@Serializable
data class MemberBalanceDto(
    val userId: String,
    val name: String,
    val paidCents: Int,
    val owedCents: Int,
    val netCents: Int,
)

@Serializable
data class SettlementTransferDto(
    val fromUserId: String,
    val fromName: String,
    val toUserId: String,
    val toName: String,
    val amountCents: Int,
)

@Serializable
data class CurrencyBalanceSummaryDto(
    val balances: List<MemberBalanceDto> = emptyList(),
    val settlements: List<SettlementTransferDto> = emptyList(),
)

@Serializable
data class ExpenseSummaryResponse(
    val totalsByCurrency: Map<String, Int> = emptyMap(),
    val totalsByCategory: List<CategoryTotalDto> = emptyList(),
    val tripBudget: TripBudgetSummaryDto,
    val balancesByCurrency: Map<String, CurrencyBalanceSummaryDto> = emptyMap(),
)

@Serializable
data class ChecklistItemDto(
    val id: String,
    val checklistId: String,
    val tripId: String,
    val label: String,
    val checked: Boolean = false,
    val assigneeUserId: String? = null,
    val position: Int = 0,
    val createdAt: String = "",
    val updatedAt: String = "",
)

@Serializable
data class ChecklistDto(
    val id: String,
    val tripId: String,
    val title: String,
    val kind: String = "todo",
    val isPersonal: Boolean = false,
    val ownerId: String,
    val position: Int = 0,
    val createdAt: String = "",
    val updatedAt: String = "",
    val items: List<ChecklistItemDto> = emptyList(),
)

@Serializable
data class ChecklistResponse(
    val checklist: ChecklistDto,
)

@Serializable
data class ChecklistItemResponse(
    val item: ChecklistItemDto,
)

@Serializable
data class CreateChecklistBody(
    val title: String,
    val kind: String = "todo",
    val isPersonal: Boolean = false,
)

@Serializable
data class CreateChecklistItemBody(
    val label: String,
    val checked: Boolean = false,
)

@Serializable
data class UpdateChecklistItemBody(
    val label: String? = null,
    val checked: Boolean? = null,
)

@Serializable
data class AttachmentDto(
    val id: String,
    val tripId: String,
    val uploadedById: String? = null,
    val entityType: String,
    val entityId: String,
    val filename: String,
    val mimeType: String,
    val sizeBytes: Long,
    val storageKey: String? = null,
    val createdAt: String = "",
)

@Serializable
data class SyncDeletedTombstonesDto(
    val days: List<String> = emptyList(),
    val stops: List<String> = emptyList(),
    val bookings: List<String> = emptyList(),
    val expenses: List<String> = emptyList(),
    val checklists: List<String> = emptyList(),
    val checklistItems: List<String> = emptyList(),
    val attachments: List<String> = emptyList(),
)

@Serializable
data class TripSyncResponse(
    val serverTime: String,
    val isFullSync: Boolean,
    val trip: TripDto,
    val members: List<SyncMemberDto> = emptyList(),
    val days: List<DayDto> = emptyList(),
    val stops: List<StopDto> = emptyList(),
    val bookings: List<BookingDto> = emptyList(),
    val expenses: List<ExpenseDto> = emptyList(),
    val expenseSplits: List<ExpenseSplitDto> = emptyList(),
    val checklists: List<ChecklistDto> = emptyList(),
    val checklistItems: List<ChecklistItemDto> = emptyList(),
    val attachments: List<AttachmentDto> = emptyList(),
    val deleted: SyncDeletedTombstonesDto = SyncDeletedTombstonesDto(),
)

@Serializable
data class GeoPlaceDto(
    val name: String,
    val category: String = "other",
    val osmType: String? = null,
    val osmValue: String? = null,
    val address: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val externalPlaceId: String? = null,
    val country: String? = null,
    val city: String? = null,
)

@Serializable
data class GeoSearchResponse(
    val places: List<GeoPlaceDto> = emptyList(),
)

@Serializable
data class GeoReverseResponse(
    val place: GeoPlaceDto? = null,
)

@Serializable
data class CoordinateDto(
    val lat: Double,
    val lng: Double,
)

@Serializable
data class RouteBody(
    val mode: String = "walk",
    val waypoints: List<CoordinateDto>,
)

@Serializable
data class RouteLineStringDto(
    val type: String = "LineString",
    val coordinates: List<List<Double>> = emptyList(),
)

@Serializable
data class RouteLegDto(
    val distanceMeters: Double,
    val durationSeconds: Double,
)

@Serializable
data class RouteResponse(
    val mode: String,
    val distanceMeters: Double,
    val durationSeconds: Double,
    val geometry: RouteLineStringDto,
    val legs: List<RouteLegDto> = emptyList(),
    val isFallback: Boolean = false,
)

@Serializable
data class WeatherDayDto(
    val date: String,
    val tempMaxC: Double? = null,
    val tempMinC: Double? = null,
    val precipitationMm: Double? = null,
    val weatherCode: Int? = null,
)

@Serializable
data class WeatherResponse(
    val lat: Double,
    val lng: Double,
    val startDate: String,
    val endDate: String,
    val days: List<WeatherDayDto> = emptyList(),
)

@Serializable
data class OptimizeDayBody(
    val apply: Boolean = true,
    val fixStart: Boolean = false,
    val fixEnd: Boolean = false,
)

@Serializable
data class OptimizeDayResponse(
    val dayId: String,
    val originalDistanceMeters: Double,
    val optimizedDistanceMeters: Double,
    val savedMeters: Double,
    val orderedStopIds: List<String> = emptyList(),
    val applied: Boolean = false,
)

@Serializable
data class IngestBody(
    val text: String,
    val dayId: String? = null,
    val autoCommit: Boolean = false,
)

@Serializable
data class DraftStopDto(
    val name: String,
    val category: String = "other",
    val address: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val url: String? = null,
    val notes: String? = null,
)

@Serializable
data class DraftBookingDto(
    val type: String = "other",
    val title: String,
    val provider: String? = null,
    val confirmationCode: String? = null,
    val startsAt: String? = null,
    val endsAt: String? = null,
    val priceCents: Int? = null,
    val currency: String? = null,
    val locationName: String? = null,
    val notes: String? = null,
)

@Serializable
data class IngestResponse(
    val source: String = "heuristic",
    val committed: Boolean = false,
    val stops: List<DraftStopDto> = emptyList(),
    val bookings: List<DraftBookingDto> = emptyList(),
    val createdStopIds: List<String> = emptyList(),
    val createdBookingIds: List<String> = emptyList(),
)

@Serializable
data class PresenceUserDto(
    val clientId: String = "",
    val userId: String = "",
    val name: String = "",
    val connectedAt: String = "",
)

@Serializable
data class RealtimeEnvelope(
    val type: String,
    val tripId: String = "",
    val actorId: String? = null,
    val timestamp: String = "",
    val payload: JsonElement? = null,
)

@Serializable
data class UpdateProfileBody(
    val name: String? = null,
    val homeCurrency: String? = null,
)

@Serializable
data class ChangePasswordBody(
    val currentPassword: String,
    val newPassword: String,
)

@Serializable
data class ApiKeyDto(
    val id: String,
    val name: String,
    val keyPrefix: String,
    val lastUsedAt: String? = null,
    val expiresAt: String? = null,
    val createdAt: String = "",
)

@Serializable
data class ApiKeyListResponse(
    val apiKeys: List<ApiKeyDto> = emptyList(),
)

@Serializable
data class CreateApiKeyBody(
    val name: String,
    val expiresInDays: Int? = null,
)

@Serializable
data class CreateApiKeyResponse(
    val apiKey: ApiKeyDto,
    val token: String,
)

@Serializable
data class AdminSettingsDto(
    val instanceName: String,
    val registrationEnabled: Boolean,
    val deploymentMode: String = "self-hosted",
)

@Serializable
data class UpdateAdminSettingsBody(
    val instanceName: String? = null,
    val registrationEnabled: Boolean? = null,
)
