import { z } from "@hono/zod-openapi";
import { CHECKLIST_KINDS } from "../../db/schema";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const ChecklistIdParamSchema = z.object({
  tripId: z.string().uuid(),
  checklistId: z.string().uuid(),
});

export const ChecklistItemIdParamSchema = z.object({
  tripId: z.string().uuid(),
  checklistId: z.string().uuid(),
  itemId: z.string().uuid(),
});

export const ChecklistItemSchema = z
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
  .openapi("ChecklistItem");

export const ChecklistSchema = z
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
    items: z.array(ChecklistItemSchema),
  })
  .openapi("Checklist");

export const CreateChecklistBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    kind: z.enum(CHECKLIST_KINDS).default("todo"),
    isPersonal: z.boolean().default(false),
    position: z.number().int().min(0).optional(),
  })
  .openapi("CreateChecklistBody");

export const UpdateChecklistBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    kind: z.enum(CHECKLIST_KINDS).optional(),
    position: z.number().int().min(0).optional(),
  })
  .openapi("UpdateChecklistBody");

export const CreateChecklistItemBodySchema = z
  .object({
    label: z.string().trim().min(1).max(300),
    checked: z.boolean().default(false),
    assigneeUserId: z.string().uuid().nullable().optional(),
    position: z.number().int().min(0).optional(),
  })
  .openapi("CreateChecklistItemBody");

export const UpdateChecklistItemBodySchema = z
  .object({
    label: z.string().trim().min(1).max(300).optional(),
    checked: z.boolean().optional(),
    assigneeUserId: z.string().uuid().nullable().optional(),
    position: z.number().int().min(0).optional(),
  })
  .openapi("UpdateChecklistItemBody");

export const ReorderChecklistItemsBodySchema = z
  .object({
    itemIds: z.array(z.string().uuid()).min(1),
  })
  .openapi("ReorderChecklistItemsBody");

export const ChecklistResponseSchema = z
  .object({
    checklist: ChecklistSchema,
  })
  .openapi("ChecklistResponse");

export const ChecklistListResponseSchema = z
  .object({
    checklists: z.array(ChecklistSchema),
  })
  .openapi("ChecklistListResponse");

export const ChecklistItemResponseSchema = z
  .object({
    item: ChecklistItemSchema,
  })
  .openapi("ChecklistItemResponse");

export const ChecklistItemListResponseSchema = z
  .object({
    items: z.array(ChecklistItemSchema),
  })
  .openapi("ChecklistItemListResponse");

export const ChecklistOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("ChecklistOkResponse");
