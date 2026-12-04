import { z } from "@hono/zod-openapi";
import {
  BOOKING_TYPES,
  CHECKLIST_KINDS,
  EXPENSE_CATEGORIES,
  EXPENSE_SPLIT_TYPES,
  STOP_CATEGORIES,
  TRANSPORT_MODES,
  TRIP_MEMBER_ROLES,
  TRIP_VISIBILITIES,
} from "../../db/schema";

const DateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const ShareTokenParamSchema = z.object({
  shareToken: z.string().min(1).max(128),
});

export const TripsListQuerySchema = z.object({
  archived: z.enum(["true", "false"]).optional(),
  search: z.string().trim().max(200).optional(),
});

export const ExportTripQuerySchema = z.object({
  format: z.enum(["json", "ics", "gpx"]).default("json"),
});

export const TripSchema = z
  .object({
    id: z.string().uuid(),
    ownerId: z.string().uuid(),
    title: z.string(),
    subtitle: z.string().nullable(),
    destination: z.string().nullable(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
    timezone: z.string(),
    currency: z.string(),
    coverImageUrl: z.string().nullable(),
    centerLat: z.number().nullable(),
    centerLng: z.number().nullable(),
    defaultZoom: z.number(),
    budgetCents: z.number().int().nullable(),
    visibility: z.enum(TRIP_VISIBILITIES),
    shareToken: z.string().nullable(),
    archivedAt: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("Trip");

export const TripListItemSchema = TripSchema.extend({
  role: z.enum(TRIP_MEMBER_ROLES),
  dayCount: z.number().int().nonnegative(),
  stopCount: z.number().int().nonnegative(),
}).openapi("TripListItem");

export const TripListResponseSchema = z
  .object({
    trips: z.array(TripListItemSchema),
  })
  .openapi("TripListResponse");

export const TripMemberSummarySchema = z
  .object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
    email: z.string().email(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    role: z.enum(TRIP_MEMBER_ROLES),
    joinedAt: z.string(),
  })
  .openapi("TripMemberSummary");

export const TripDetailCountsSchema = z
  .object({
    dayCount: z.number().int().nonnegative(),
    stopCount: z.number().int().nonnegative(),
    bookingCount: z.number().int().nonnegative(),
  })
  .openapi("TripDetailCounts");

export const TripDetailResponseSchema = z
  .object({
    trip: TripSchema,
    counts: TripDetailCountsSchema,
    members: z.array(TripMemberSummarySchema),
  })
  .openapi("TripDetailResponse");

export const TripResponseSchema = z
  .object({
    trip: TripSchema,
  })
  .openapi("TripResponse");

export const TripCreateBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    subtitle: z.string().trim().max(300).nullable().optional(),
    destination: z.string().trim().max(200).nullable().optional(),
    startDate: DateStringSchema.nullable().optional(),
    endDate: DateStringSchema.nullable().optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    coverImageUrl: z.string().trim().max(2000).nullable().optional(),
    centerLat: z.number().min(-90).max(90).nullable().optional(),
    centerLng: z.number().min(-180).max(180).nullable().optional(),
    defaultZoom: z.number().min(0).max(24).optional(),
    budgetCents: z.number().int().min(0).nullable().optional(),
  })
  .openapi("TripCreateBody");

export const TripPatchBodySchema = TripCreateBodySchema.partial()
  .extend({
    archived: z.boolean().optional(),
    archivedAt: z.string().nullable().optional(),
  })
  .openapi("TripPatchBody");

export const DuplicateTripBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
  })
  .openapi("DuplicateTripBody");

export const ShareTripBodySchema = z
  .object({
    visibility: z.enum(TRIP_VISIBILITIES),
    rotateToken: z.boolean().optional(),
  })
  .openapi("ShareTripBody");

export const PublicTripSchema = z
  .object({
    id: z.string().uuid(),
    title: z.string(),
    subtitle: z.string().nullable(),
    destination: z.string().nullable(),
    startDate: z.string().nullable(),
    endDate: z.string().nullable(),
    timezone: z.string(),
    currency: z.string(),
    coverImageUrl: z.string().nullable(),
    centerLat: z.number().nullable(),
    centerLng: z.number().nullable(),
    defaultZoom: z.number(),
    visibility: z.enum(TRIP_VISIBILITIES),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("PublicTrip");

export const TripDayRecordSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    dayIndex: z.number().int(),
    date: z.string().nullable(),
    title: z.string().nullable(),
    notes: z.string().nullable(),
    color: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("TripDayRecord");

export const PublicTripStopSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    dayId: z.string().uuid().nullable(),
    position: z.number().int(),
    name: z.string(),
    category: z.enum(STOP_CATEGORIES),
    address: z.string().nullable(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    externalPlaceId: z.string().nullable(),
    startTime: z.string().nullable(),
    durationMinutes: z.number().int().nullable(),
    notes: z.string().nullable(),
    url: z.string().nullable(),
    phone: z.string().nullable(),
    estimatedCostCents: z.number().int().nullable(),
    currency: z.string().nullable(),
    visited: z.boolean(),
    transportModeToNext: z.enum(TRANSPORT_MODES),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("PublicTripStop");

export const PublicTripResponseSchema = z
  .object({
    trip: PublicTripSchema,
    days: z.array(TripDayRecordSchema),
    stops: z.array(PublicTripStopSchema),
  })
  .openapi("PublicTripResponse");

export const ExportStopSchema = PublicTripStopSchema.extend({
  createdById: z.string().uuid().nullable(),
}).openapi("ExportStop");

export const ExportBookingSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    dayId: z.string().uuid().nullable(),
    stopId: z.string().uuid().nullable(),
    type: z.enum(BOOKING_TYPES),
    title: z.string(),
    provider: z.string().nullable(),
    confirmationCode: z.string().nullable(),
    startsAt: z.string().nullable(),
    endsAt: z.string().nullable(),
    timezone: z.string().nullable(),
    locationName: z.string().nullable(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    priceCents: z.number().int().nullable(),
    currency: z.string().nullable(),
    notes: z.string().nullable(),
    metadata: z.record(z.string(), z.unknown()),
    createdById: z.string().uuid().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("ExportBooking");

export const ExportExpenseSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    paidByUserId: z.string().uuid(),
    stopId: z.string().uuid().nullable(),
    bookingId: z.string().uuid().nullable(),
    title: z.string(),
    category: z.enum(EXPENSE_CATEGORIES),
    amountCents: z.number().int(),
    currency: z.string(),
    incurredOn: z.string().nullable(),
    splitType: z.enum(EXPENSE_SPLIT_TYPES),
    notes: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("ExportExpense");

export const ExportExpenseSplitSchema = z
  .object({
    id: z.string().uuid(),
    expenseId: z.string().uuid(),
    userId: z.string().uuid(),
    amountCents: z.number().int(),
    settled: z.boolean(),
    settledAt: z.string().nullable(),
  })
  .openapi("ExportExpenseSplit");

export const ExportChecklistSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    title: z.string(),
    kind: z.enum(CHECKLIST_KINDS),
    isPersonal: z.boolean(),
    ownerId: z.string().uuid(),
    position: z.number().int(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("ExportChecklist");

export const ExportChecklistItemSchema = z
  .object({
    id: z.string().uuid(),
    checklistId: z.string().uuid(),
    tripId: z.string().uuid(),
    label: z.string(),
    checked: z.boolean(),
    assigneeUserId: z.string().uuid().nullable(),
    position: z.number().int(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("ExportChecklistItem");

export const TripJsonExportResponseSchema = z
  .object({
    exportedAt: z.string(),
    trip: TripSchema,
    days: z.array(TripDayRecordSchema),
    stops: z.array(ExportStopSchema),
    bookings: z.array(ExportBookingSchema),
    expenses: z.array(ExportExpenseSchema),
    expenseSplits: z.array(ExportExpenseSplitSchema),
    checklists: z.array(ExportChecklistSchema),
    checklistItems: z.array(ExportChecklistItemSchema),
  })
  .openapi("TripJsonExportResponse");

export const TripsOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("TripsOkResponse");
