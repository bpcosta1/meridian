import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const INSTANCE_ROLES = ["admin", "user"] as const;
export const TRIP_VISIBILITIES = ["private", "link", "public"] as const;
export const TRIP_MEMBER_ROLES = ["owner", "editor", "viewer"] as const;
export const INVITE_ROLES = ["editor", "viewer"] as const;
export const STOP_CATEGORIES = [
  "sight",
  "food",
  "cafe",
  "stay",
  "transit",
  "activity",
  "shopping",
  "nightlife",
  "other",
] as const;
export const TRANSPORT_MODES = ["walk", "drive", "transit", "bike", "flight", "none"] as const;
export const BOOKING_TYPES = [
  "flight",
  "hotel",
  "train",
  "car",
  "restaurant",
  "ticket",
  "other",
] as const;
export const EXPENSE_CATEGORIES = [
  "lodging",
  "food",
  "transit",
  "activities",
  "shopping",
  "other",
] as const;
export const EXPENSE_SPLIT_TYPES = ["equal", "exact", "none"] as const;
export const CHECKLIST_KINDS = ["packing", "todo", "custom"] as const;
export const ATTACHMENT_ENTITY_TYPES = ["trip", "stop", "booking", "expense"] as const;

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  avatarUrl: text("avatar_url"),
  passwordHash: text("password_hash").notNull(),
  instanceRole: text("instance_role", { enum: INSTANCE_ROLES }).notNull().default("user"),
  homeCurrency: text("home_currency").notNull().default("USD"),
  preferencesJson: text("preferences_json").notNull().default("{}"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const refreshTokens = sqliteTable("refresh_tokens", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  deviceName: text("device_name"),
  expiresAt: text("expires_at").notNull(),
  revokedAt: text("revoked_at"),
  createdAt: text("created_at").notNull(),
});

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  keyPrefix: text("key_prefix").notNull(),
  keyHash: text("key_hash").notNull().unique(),
  lastUsedAt: text("last_used_at"),
  expiresAt: text("expires_at"),
  revokedAt: text("revoked_at"),
  createdAt: text("created_at").notNull(),
});

export const instanceSettings = sqliteTable("instance_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  encrypted: integer("encrypted", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at").notNull(),
});

export const trips = sqliteTable("trips", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  subtitle: text("subtitle"),
  destination: text("destination"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  timezone: text("timezone").notNull().default("UTC"),
  currency: text("currency").notNull().default("USD"),
  coverImageUrl: text("cover_image_url"),
  centerLat: real("center_lat"),
  centerLng: real("center_lng"),
  defaultZoom: real("default_zoom").notNull().default(12),
  budgetCents: integer("budget_cents"),
  visibility: text("visibility", { enum: TRIP_VISIBILITIES }).notNull().default("private"),
  shareToken: text("share_token").unique(),
  archivedAt: text("archived_at"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const tripMembers = sqliteTable(
  "trip_members",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: TRIP_MEMBER_ROLES }).notNull(),
    joinedAt: text("joined_at").notNull(),
  },
  (table) => [uniqueIndex("trip_members_trip_user_idx").on(table.tripId, table.userId)],
);

export const tripInvites = sqliteTable("trip_invites", {
  id: text("id").primaryKey(),
  tripId: text("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  invitedById: text("invited_by_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  email: text("email"),
  role: text("role", { enum: INVITE_ROLES }).notNull(),
  token: text("token").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  acceptedAt: text("accepted_at"),
  acceptedById: text("accepted_by_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: text("created_at").notNull(),
});

export const tripDays = sqliteTable(
  "trip_days",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    dayIndex: integer("day_index").notNull(),
    date: text("date"),
    title: text("title"),
    notes: text("notes"),
    color: text("color"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [index("trip_days_trip_day_idx").on(table.tripId, table.dayIndex)],
);

export const stops = sqliteTable(
  "stops",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    dayId: text("day_id").references(() => tripDays.id, { onDelete: "set null" }),
    position: integer("position").notNull().default(0),
    name: text("name").notNull(),
    category: text("category", { enum: STOP_CATEGORIES }).notNull().default("other"),
    address: text("address"),
    lat: real("lat"),
    lng: real("lng"),
    externalPlaceId: text("external_place_id"),
    startTime: text("start_time"),
    durationMinutes: integer("duration_minutes"),
    notes: text("notes"),
    url: text("url"),
    phone: text("phone"),
    estimatedCostCents: integer("estimated_cost_cents"),
    currency: text("currency"),
    visited: integer("visited", { mode: "boolean" }).notNull().default(false),
    transportModeToNext: text("transport_mode_to_next", { enum: TRANSPORT_MODES })
      .notNull()
      .default("none"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [
    index("stops_trip_day_pos_idx").on(table.tripId, table.dayId, table.position),
    index("stops_trip_updated_idx").on(table.tripId, table.updatedAt),
  ],
);

export const bookings = sqliteTable(
  "bookings",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    dayId: text("day_id").references(() => tripDays.id, { onDelete: "set null" }),
    stopId: text("stop_id").references(() => stops.id, { onDelete: "set null" }),
    type: text("type", { enum: BOOKING_TYPES }).notNull().default("other"),
    title: text("title").notNull(),
    provider: text("provider"),
    confirmationCodeEncrypted: text("confirmation_code_encrypted"),
    startsAt: text("starts_at"),
    endsAt: text("ends_at"),
    timezone: text("timezone"),
    locationName: text("location_name"),
    lat: real("lat"),
    lng: real("lng"),
    priceCents: integer("price_cents"),
    currency: text("currency"),
    notes: text("notes"),
    metadataJson: text("metadata_json").notNull().default("{}"),
    createdById: text("created_by_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [index("bookings_trip_updated_idx").on(table.tripId, table.updatedAt)],
);

export const expenses = sqliteTable(
  "expenses",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    paidByUserId: text("paid_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    stopId: text("stop_id").references(() => stops.id, { onDelete: "set null" }),
    bookingId: text("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    category: text("category", { enum: EXPENSE_CATEGORIES }).notNull().default("other"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull().default("USD"),
    incurredOn: text("incurred_on"),
    splitType: text("split_type", { enum: EXPENSE_SPLIT_TYPES }).notNull().default("equal"),
    notes: text("notes"),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (table) => [index("expenses_trip_updated_idx").on(table.tripId, table.updatedAt)],
);

export const expenseSplits = sqliteTable(
  "expense_splits",
  {
    id: text("id").primaryKey(),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    settled: integer("settled", { mode: "boolean" }).notNull().default(false),
    settledAt: text("settled_at"),
  },
  (table) => [uniqueIndex("expense_splits_expense_user_idx").on(table.expenseId, table.userId)],
);

export const checklists = sqliteTable("checklists", {
  id: text("id").primaryKey(),
  tripId: text("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  kind: text("kind", { enum: CHECKLIST_KINDS }).notNull().default("todo"),
  isPersonal: integer("is_personal", { mode: "boolean" }).notNull().default(false),
  ownerId: text("owner_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  position: integer("position").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export const checklistItems = sqliteTable("checklist_items", {
  id: text("id").primaryKey(),
  checklistId: text("checklist_id")
    .notNull()
    .references(() => checklists.id, { onDelete: "cascade" }),
  tripId: text("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  label: text("label").notNull(),
  checked: integer("checked", { mode: "boolean" }).notNull().default(false),
  assigneeUserId: text("assignee_user_id").references(() => users.id, { onDelete: "set null" }),
  position: integer("position").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  deletedAt: text("deleted_at"),
});

export const attachments = sqliteTable("attachments", {
  id: text("id").primaryKey(),
  tripId: text("trip_id")
    .notNull()
    .references(() => trips.id, { onDelete: "cascade" }),
  uploadedById: text("uploaded_by_id").references(() => users.id, { onDelete: "set null" }),
  entityType: text("entity_type", { enum: ATTACHMENT_ENTITY_TYPES }).notNull(),
  entityId: text("entity_id").notNull(),
  filename: text("filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  storageKey: text("storage_key").notNull().unique(),
  createdAt: text("created_at").notNull(),
  deletedAt: text("deleted_at"),
});
