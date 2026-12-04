import { z } from "@hono/zod-openapi";
import { ATTACHMENT_ENTITY_TYPES } from "../../db/schema";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const AttachmentIdParamSchema = z.object({
  tripId: z.string().uuid(),
  attachmentId: z.string().uuid(),
});

export const ListAttachmentsQuerySchema = z.object({
  entityType: z.enum(ATTACHMENT_ENTITY_TYPES).optional(),
  entityId: z.string().uuid().optional(),
});

export const AttachmentSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    uploadedById: z.string().uuid().nullable(),
    entityType: z.enum(ATTACHMENT_ENTITY_TYPES),
    entityId: z.string().uuid(),
    filename: z.string(),
    mimeType: z.string(),
    sizeBytes: z.number().int(),
    createdAt: z.string(),
  })
  .openapi("Attachment");

export const UploadAttachmentBodySchema = z
  .object({
    file: z.any().openapi({ type: "string", format: "binary" }),
    entityType: z.enum(ATTACHMENT_ENTITY_TYPES),
    entityId: z.string().uuid(),
  })
  .openapi("UploadAttachmentBody");

export const AttachmentResponseSchema = z
  .object({
    attachment: AttachmentSchema,
  })
  .openapi("AttachmentResponse");

export const AttachmentListResponseSchema = z
  .object({
    attachments: z.array(AttachmentSchema),
  })
  .openapi("AttachmentListResponse");

export const AttachmentOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("AttachmentOkResponse");
