import { z } from "@hono/zod-openapi";
import {
  ATTACHMENT_ENTITY_TYPES,
  BOOKING_TYPES,
  CHECKLIST_KINDS,
  EXPENSE_CATEGORIES,
  EXPENSE_SPLIT_TYPES,
  STOP_CATEGORIES,
  TRANSPORT_MODES,
  TRIP_MEMBER_ROLES,
  TRIP_VISIBILITIES,
} from "../../db/schema";

export const SyncTripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const SyncQuerySchema = z.object({
  since: z.string().optional(),
});

export const SyncTripSchema = z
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
  .openapi("SyncTrip");

export const SyncMemberSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    userId: z.string().uuid(),
    role: z.enum(TRIP_MEMBER_ROLES),
    joinedAt: z.string(),
    name: z.string(),
    email: z.string().email(),
    avatarUrl: z.string().nullable(),
  })
  .openapi("SyncMember");

export const SyncDaySchema = z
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
  .openapi("SyncDay");

export const SyncStopSchema = z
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
    createdById: z.string().uuid().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("SyncStop");

export const SyncBookingSchema = z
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
  .openapi("SyncBooking");

export const SyncExpenseSchema = z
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
  .openapi("SyncExpense");

export const SyncExpenseSplitSchema = z
  .object({
    id: z.string().uuid(),
    expenseId: z.string().uuid(),
    userId: z.string().uuid(),
    amountCents: z.number().int(),
    settled: z.boolean(),
    settledAt: z.string().nullable(),
  })
  .openapi("SyncExpenseSplit");

export const SyncChecklistSchema = z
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
  .openapi("SyncChecklist");

export const SyncChecklistItemSchema = z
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
  .openapi("SyncChecklistItem");

export const SyncAttachmentSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    uploadedById: z.string().uuid().nullable(),
    entityType: z.enum(ATTACHMENT_ENTITY_TYPES),
    entityId: z.string().uuid(),
    filename: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int(),
    storageKey: z.string(),
    createdAt: z.string(),
  })
  .openapi("SyncAttachment");

export const SyncDeletedTombstonesSchema = z
  .object({
    days: z.array(z.string().uuid()),
    stops: z.array(z.string().uuid()),
    bookings: z.array(z.string().uuid()),
    expenses: z.array(z.string().uuid()),
    checklists: z.array(z.string().uuid()),
    checklistItems: z.array(z.string().uuid()),
    attachments: z.array(z.string().uuid()),
  })
  .openapi("SyncDeletedTombstones");

export const TripSyncResponseSchema = z
  .object({
    serverTime: z.string(),
    isFullSync: z.boolean(),
    trip: SyncTripSchema,
    members: z.array(SyncMemberSchema),
    days: z.array(SyncDaySchema),
    stops: z.array(SyncStopSchema),
    bookings: z.array(SyncBookingSchema),
    expenses: z.array(SyncExpenseSchema),
    expenseSplits: z.array(SyncExpenseSplitSchema),
    checklists: z.array(SyncChecklistSchema),
    checklistItems: z.array(SyncChecklistItemSchema),
    attachments: z.array(SyncAttachmentSchema),
    deleted: SyncDeletedTombstonesSchema,
  })
  .openapi("TripSyncResponse");
