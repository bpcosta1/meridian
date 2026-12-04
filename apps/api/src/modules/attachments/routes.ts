import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, desc, eq, isNull } from "drizzle-orm";
import { ATTACHMENT_ENTITY_TYPES, attachments, bookings, expenses, stops } from "../../db/schema";
import { badRequest, notFound, payloadTooLarge, unprocessable } from "../../lib/errors";
import { type AppDeps, authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  AttachmentIdParamSchema,
  AttachmentListResponseSchema,
  AttachmentOkResponseSchema,
  AttachmentResponseSchema,
  ListAttachmentsQuerySchema,
  TripIdParamSchema,
  UploadAttachmentBodySchema,
} from "./schemas";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "text/plain",
  "application/gpx+xml",
  "text/calendar",
  "application/octet-stream",
]);

const MAX_FILENAME_LENGTH = 120;

function sanitizeFilename(rawName: string): string {
  const baseName = rawName.split(/[/\\]/).pop() ?? "";
  const withoutControls = Array.from(baseName)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127 && ch !== '"';
    })
    .join("");
  const stripped = withoutControls
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/^[._-]+/, "")
    .trim();

  if (!stripped) {
    return "attachment";
  }

  if (stripped.length <= MAX_FILENAME_LENGTH) {
    return stripped;
  }

  const dotIdx = stripped.lastIndexOf(".");
  if (dotIdx > 0 && stripped.length - dotIdx <= 16) {
    const ext = stripped.slice(dotIdx);
    const stem = stripped.slice(0, MAX_FILENAME_LENGTH - ext.length);
    return `${stem || "file"}${ext}`;
  }

  return stripped.slice(0, MAX_FILENAME_LENGTH);
}

function serializeAttachment(row: typeof attachments.$inferSelect) {
  return {
    id: row.id,
    tripId: row.tripId,
    uploadedById: row.uploadedById,
    entityType: row.entityType,
    entityId: row.entityId,
    filename: row.filename,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
  };
}

async function assertTargetEntityExistsInTrip(
  deps: AppDeps,
  tripId: string,
  entityType: (typeof ATTACHMENT_ENTITY_TYPES)[number],
  entityId: string,
): Promise<void> {
  if (entityType === "trip") {
    if (entityId !== tripId) {
      throw notFound("Referenced trip does not match route tripId");
    }
    return;
  }

  if (entityType === "stop") {
    const rows = await deps.db
      .select({ id: stops.id })
      .from(stops)
      .where(and(eq(stops.id, entityId), eq(stops.tripId, tripId), isNull(stops.deletedAt)))
      .limit(1);
    if (!rows[0]) {
      throw notFound("Referenced stop not found in this trip");
    }
    return;
  }

  if (entityType === "booking") {
    const rows = await deps.db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(eq(bookings.id, entityId), eq(bookings.tripId, tripId), isNull(bookings.deletedAt)),
      )
      .limit(1);
    if (!rows[0]) {
      throw notFound("Referenced booking not found in this trip");
    }
    return;
  }

  if (entityType === "expense") {
    const rows = await deps.db
      .select({ id: expenses.id })
      .from(expenses)
      .where(
        and(eq(expenses.id, entityId), eq(expenses.tripId, tripId), isNull(expenses.deletedAt)),
      )
      .limit(1);
    if (!rows[0]) {
      throw notFound("Referenced expense not found in this trip");
    }
  }
}

const listAttachmentsRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/attachments",
  tags: ["Attachments"],
  summary: "List attachments for a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
    query: ListAttachmentsQuerySchema,
  },
  responses: {
    200: {
      description: "Trip attachments",
      content: { "application/json": { schema: AttachmentListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const uploadAttachmentRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/attachments",
  tags: ["Attachments"],
  summary: "Upload a file attachment to a trip entity",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: UploadAttachmentBodySchema,
        },
      },
    },
  },
  responses: {
    201: {
      description: "Attachment uploaded",
      content: { "application/json": { schema: AttachmentResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
    413: {
      description: "File exceeds maximum upload size",
      content: {
        "application/json": {
          schema: defaultErrorResponses[400].content["application/json"].schema,
        },
      },
    },
    422: {
      description: "Disallowed file type",
      content: {
        "application/json": {
          schema: defaultErrorResponses[400].content["application/json"].schema,
        },
      },
    },
  },
});

const downloadAttachmentRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/attachments/{attachmentId}/download",
  tags: ["Attachments"],
  summary: "Download an attachment file",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: AttachmentIdParamSchema,
  },
  responses: {
    200: {
      description: "Binary file stream",
      content: {
        "application/octet-stream": {
          schema: {
            type: "string",
            format: "binary",
          },
        },
      },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteAttachmentRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/attachments/{attachmentId}",
  tags: ["Attachments"],
  summary: "Soft-delete an attachment and remove its stored object",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: AttachmentIdParamSchema,
  },
  responses: {
    200: {
      description: "Attachment deleted",
      content: { "application/json": { schema: AttachmentOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createAttachmentsRouter() {
  const router = createRouter();

  router.openapi(listAttachmentsRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");
    const query = c.req.valid("query");

    const conditions = [eq(attachments.tripId, tripId), isNull(attachments.deletedAt)];
    if (query.entityType) {
      conditions.push(eq(attachments.entityType, query.entityType));
    }
    if (query.entityId) {
      conditions.push(eq(attachments.entityId, query.entityId));
    }

    const rows = await deps.db
      .select()
      .from(attachments)
      .where(and(...conditions))
      .orderBy(desc(attachments.createdAt));

    return c.json({ attachments: rows.map(serializeAttachment) }, 200);
  });

  router.openapi(uploadAttachmentRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");

    const body = await c.req.parseBody();
    const rawFile = body.file;
    const rawEntityType = body.entityType;
    const rawEntityId = body.entityId;

    if (!(rawFile instanceof File)) {
      throw badRequest("Missing file upload in multipart field 'file'", undefined, "MISSING_FILE");
    }

    if (
      typeof rawEntityType !== "string" ||
      !(ATTACHMENT_ENTITY_TYPES as readonly string[]).includes(rawEntityType)
    ) {
      throw badRequest("Invalid entityType", undefined, "INVALID_ENTITY_TYPE");
    }
    const entityType = rawEntityType as (typeof ATTACHMENT_ENTITY_TYPES)[number];

    if (typeof rawEntityId !== "string" || !rawEntityId) {
      throw badRequest("Missing entityId", undefined, "INVALID_ENTITY_ID");
    }

    await assertTargetEntityExistsInTrip(deps, tripId, entityType, rawEntityId);

    const maxBytes = deps.config.MAX_UPLOAD_MB * 1024 * 1024;
    if (rawFile.size > maxBytes) {
      throw payloadTooLarge(`File exceeds maximum upload size of ${deps.config.MAX_UPLOAD_MB} MB`);
    }

    const normalizedMime = rawFile.type.split(";")[0]?.trim().toLowerCase() ?? "";
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      throw unprocessable(
        `Unsupported MIME type: ${normalizedMime || "unknown"}`,
        undefined,
        "UNSUPPORTED_MIME_TYPE",
      );
    }

    const bytes = new Uint8Array(await rawFile.arrayBuffer());
    if (bytes.byteLength > maxBytes) {
      throw payloadTooLarge(`File exceeds maximum upload size of ${deps.config.MAX_UPLOAD_MB} MB`);
    }

    const attachmentId = randomUUID();
    const safeName = sanitizeFilename(rawFile.name || "attachment");
    const storageKey = `trips/${tripId}/${attachmentId}-${safeName}`;
    const now = new Date().toISOString();

    await deps.storage.put(storageKey, bytes, normalizedMime);

    let created: typeof attachments.$inferSelect | undefined;
    try {
      const inserted = await deps.db
        .insert(attachments)
        .values({
          id: attachmentId,
          tripId,
          uploadedById: user.id,
          entityType,
          entityId: rawEntityId,
          filename: safeName,
          mimeType: normalizedMime,
          sizeBytes: bytes.byteLength,
          storageKey,
          createdAt: now,
          deletedAt: null,
        })
        .returning();
      created = inserted[0];
    } catch (err) {
      await deps.storage.delete(storageKey).catch(() => {});
      throw err;
    }

    if (!created) {
      await deps.storage.delete(storageKey).catch(() => {});
      throw new Error("Failed to save attachment metadata");
    }

    const attachment = serializeAttachment(created);
    deps.realtime.broadcast(tripId, {
      type: "attachment.created",
      actorId: user.id,
      payload: { attachment },
    });

    return c.json({ attachment }, 201);
  });

  router.openapi(downloadAttachmentRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId, attachmentId } = c.req.valid("param");

    const rows = await deps.db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.id, attachmentId),
          eq(attachments.tripId, tripId),
          isNull(attachments.deletedAt),
        ),
      )
      .limit(1);

    const row = rows[0];
    if (!row) {
      throw notFound("Attachment not found");
    }

    const bytes = await deps.storage.get(row.storageKey);
    if (!bytes) {
      throw notFound("Attachment content not found in storage");
    }

    const safeHeaderFilename = sanitizeFilename(row.filename);
    return new Response(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type": row.mimeType,
        "Content-Disposition": `attachment; filename="${safeHeaderFilename}"`,
        "Content-Length": String(bytes.byteLength),
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

  router.openapi(deleteAttachmentRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, attachmentId } = c.req.valid("param");

    const now = new Date().toISOString();
    const [deleted] = await deps.db
      .update(attachments)
      .set({ deletedAt: now })
      .where(
        and(
          eq(attachments.id, attachmentId),
          eq(attachments.tripId, tripId),
          isNull(attachments.deletedAt),
        ),
      )
      .returning();

    if (!deleted) {
      throw notFound("Attachment not found");
    }

    await deps.storage.delete(deleted.storageKey);

    deps.realtime.broadcast(tripId, {
      type: "attachment.deleted",
      actorId: user.id,
      payload: { attachmentId },
    });

    return c.json({ ok: true as const }, 200);
  });

  return router;
}
