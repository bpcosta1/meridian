import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { checklistItems, checklists, tripMembers } from "../../db/schema";
import { badRequest, forbidden, notFound } from "../../lib/errors";
import {
  type AppContext,
  type AppDeps,
  authSecurity,
  createRouter,
  defaultErrorResponses,
} from "../../lib/openapi";
import { assertTripRole, requireAuth, requireTripRole } from "../../middleware/auth";
import {
  ChecklistIdParamSchema,
  ChecklistItemIdParamSchema,
  ChecklistItemListResponseSchema,
  ChecklistItemResponseSchema,
  ChecklistListResponseSchema,
  ChecklistOkResponseSchema,
  ChecklistResponseSchema,
  CreateChecklistBodySchema,
  CreateChecklistItemBodySchema,
  ReorderChecklistItemsBodySchema,
  TripIdParamSchema,
  UpdateChecklistBodySchema,
  UpdateChecklistItemBodySchema,
} from "./schemas";

type ChecklistRow = typeof checklists.$inferSelect;
type ChecklistItemRow = typeof checklistItems.$inferSelect;

function serializeItem(row: ChecklistItemRow) {
  return {
    id: row.id,
    checklistId: row.checklistId,
    tripId: row.tripId,
    label: row.label,
    checked: row.checked,
    assigneeUserId: row.assigneeUserId,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function serializeChecklist(row: ChecklistRow, items: ChecklistItemRow[]) {
  return {
    id: row.id,
    tripId: row.tripId,
    title: row.title,
    kind: row.kind,
    isPersonal: row.isPersonal,
    ownerId: row.ownerId,
    position: row.position,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    items: items.map(serializeItem),
  };
}

async function getAuthorizedChecklist(
  c: AppContext,
  tripId: string,
  checklistId: string,
  minSharedRole: "viewer" | "editor",
): Promise<ChecklistRow> {
  const deps = c.get("deps");
  const user = c.get("user")!;

  await assertTripRole(c, tripId, "viewer");

  const rows = await deps.db
    .select()
    .from(checklists)
    .where(
      and(
        eq(checklists.id, checklistId),
        eq(checklists.tripId, tripId),
        isNull(checklists.deletedAt),
      ),
    )
    .limit(1);

  const checklist = rows[0];
  if (!checklist) {
    throw notFound("Checklist not found");
  }

  if (checklist.isPersonal) {
    if (checklist.ownerId !== user.id) {
      throw forbidden("You do not have access to this personal checklist");
    }
  } else {
    await assertTripRole(c, tripId, minSharedRole);
  }

  return checklist;
}

async function assertAssigneeIsTripMember(
  deps: AppDeps,
  tripId: string,
  assigneeUserId: string,
): Promise<void> {
  const rows = await deps.db
    .select({ id: tripMembers.id })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, assigneeUserId)))
    .limit(1);

  if (!rows[0]) {
    throw badRequest("assigneeUserId must be a member of this trip", undefined, "INVALID_ASSIGNEE");
  }
}

async function listOrderedChecklistItems(
  deps: AppDeps,
  tripId: string,
  checklistId: string,
): Promise<ChecklistItemRow[]> {
  return deps.db
    .select()
    .from(checklistItems)
    .where(
      and(
        eq(checklistItems.checklistId, checklistId),
        eq(checklistItems.tripId, tripId),
        isNull(checklistItems.deletedAt),
      ),
    )
    .orderBy(asc(checklistItems.position), asc(checklistItems.createdAt));
}

const listChecklistsRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/checklists",
  tags: ["Checklists"],
  summary: "List shared checklists and caller's personal checklists",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Visible checklists with ordered items",
      content: { "application/json": { schema: ChecklistListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createChecklistRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/checklists",
  tags: ["Checklists"],
  summary: "Create a shared or personal checklist",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateChecklistBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Checklist created",
      content: { "application/json": { schema: ChecklistResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateChecklistRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/checklists/{checklistId}",
  tags: ["Checklists"],
  summary: "Update a checklist",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: ChecklistIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateChecklistBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Checklist updated",
      content: { "application/json": { schema: ChecklistResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteChecklistRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/checklists/{checklistId}",
  tags: ["Checklists"],
  summary: "Soft-delete a checklist",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: ChecklistIdParamSchema,
  },
  responses: {
    200: {
      description: "Checklist deleted",
      content: { "application/json": { schema: ChecklistOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createChecklistItemRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/checklists/{checklistId}/items",
  tags: ["Checklists"],
  summary: "Add an item to a checklist",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: ChecklistIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateChecklistItemBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Checklist item created",
      content: { "application/json": { schema: ChecklistItemResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateChecklistItemRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/checklists/{checklistId}/items/{itemId}",
  tags: ["Checklists"],
  summary: "Update a checklist item",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: ChecklistItemIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateChecklistItemBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Checklist item updated",
      content: { "application/json": { schema: ChecklistItemResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteChecklistItemRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/checklists/{checklistId}/items/{itemId}",
  tags: ["Checklists"],
  summary: "Soft-delete a checklist item",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: ChecklistItemIdParamSchema,
  },
  responses: {
    200: {
      description: "Checklist item deleted",
      content: { "application/json": { schema: ChecklistOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const reorderChecklistItemsRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/checklists/{checklistId}/items/reorder",
  tags: ["Checklists"],
  summary: "Reorder items in a checklist",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: ChecklistIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: ReorderChecklistItemsBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Checklist items reordered",
      content: { "application/json": { schema: ChecklistItemListResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createChecklistsRouter() {
  const router = createRouter();

  router.openapi(listChecklistsRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");

    const checklistRows = await deps.db
      .select()
      .from(checklists)
      .where(
        and(
          eq(checklists.tripId, tripId),
          isNull(checklists.deletedAt),
          or(
            eq(checklists.isPersonal, false),
            and(eq(checklists.isPersonal, true), eq(checklists.ownerId, user.id)),
          ),
        ),
      )
      .orderBy(asc(checklists.position), asc(checklists.createdAt));

    if (checklistRows.length === 0) {
      return c.json({ checklists: [] }, 200);
    }

    const checklistIds = checklistRows.map((cl) => cl.id);
    const itemRows = await deps.db
      .select()
      .from(checklistItems)
      .where(
        and(
          eq(checklistItems.tripId, tripId),
          inArray(checklistItems.checklistId, checklistIds),
          isNull(checklistItems.deletedAt),
        ),
      )
      .orderBy(asc(checklistItems.position), asc(checklistItems.createdAt));

    const itemsByChecklist = new Map<string, ChecklistItemRow[]>();
    for (const item of itemRows) {
      const arr = itemsByChecklist.get(item.checklistId);
      if (arr) arr.push(item);
      else itemsByChecklist.set(item.checklistId, [item]);
    }

    return c.json(
      {
        checklists: checklistRows.map((cl) =>
          serializeChecklist(cl, itemsByChecklist.get(cl.id) ?? []),
        ),
      },
      200,
    );
  });

  router.openapi(createChecklistRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    await assertTripRole(c, tripId, body.isPersonal ? "viewer" : "editor");

    let position = body.position;
    if (position === undefined) {
      const existingRows = await deps.db
        .select({ position: checklists.position })
        .from(checklists)
        .where(and(eq(checklists.tripId, tripId), isNull(checklists.deletedAt)));
      position = existingRows.length > 0 ? Math.max(...existingRows.map((r) => r.position)) + 1 : 0;
    }

    const now = new Date().toISOString();
    const [created] = await deps.db
      .insert(checklists)
      .values({
        id: randomUUID(),
        tripId,
        title: body.title,
        kind: body.kind,
        isPersonal: body.isPersonal,
        ownerId: user.id,
        position,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to create checklist");
    }

    const checklist = serializeChecklist(created, []);
    if (!created.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.created",
        actorId: user.id,
        payload: { checklist },
      });
    }

    return c.json({ checklist }, 201);
  });

  router.openapi(updateChecklistRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, checklistId } = c.req.valid("param");
    const body = c.req.valid("json");

    const existing = await getAuthorizedChecklist(c, tripId, checklistId, "editor");

    const now = new Date().toISOString();
    const updates: Partial<typeof checklists.$inferInsert> = {
      updatedAt: now,
    };
    if (body.title !== undefined) updates.title = body.title;
    if (body.kind !== undefined) updates.kind = body.kind;
    if (body.position !== undefined) updates.position = body.position;

    const [updated] = await deps.db
      .update(checklists)
      .set(updates)
      .where(
        and(
          eq(checklists.id, checklistId),
          eq(checklists.tripId, tripId),
          isNull(checklists.deletedAt),
        ),
      )
      .returning();

    if (!updated) {
      throw notFound("Checklist not found");
    }

    const items = await listOrderedChecklistItems(deps, tripId, checklistId);
    const checklist = serializeChecklist(updated, items);

    if (!existing.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.updated",
        actorId: user.id,
        payload: { checklist },
      });
    }

    return c.json({ checklist }, 200);
  });

  router.openapi(deleteChecklistRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, checklistId } = c.req.valid("param");

    const existing = await getAuthorizedChecklist(c, tripId, checklistId, "editor");
    const now = new Date().toISOString();

    await deps.db.transaction(async (tx) => {
      await tx
        .update(checklists)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          and(
            eq(checklists.id, checklistId),
            eq(checklists.tripId, tripId),
            isNull(checklists.deletedAt),
          ),
        );

      await tx
        .update(checklistItems)
        .set({ deletedAt: now, updatedAt: now })
        .where(
          and(
            eq(checklistItems.checklistId, checklistId),
            eq(checklistItems.tripId, tripId),
            isNull(checklistItems.deletedAt),
          ),
        );
    });

    if (!existing.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.deleted",
        actorId: user.id,
        payload: { checklistId },
      });
    }

    return c.json({ ok: true as const }, 200);
  });

  router.openapi(createChecklistItemRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, checklistId } = c.req.valid("param");
    const body = c.req.valid("json");

    const checklist = await getAuthorizedChecklist(c, tripId, checklistId, "editor");

    if (body.assigneeUserId) {
      await assertAssigneeIsTripMember(deps, tripId, body.assigneeUserId);
    }

    let position = body.position;
    if (position === undefined) {
      const existingItems = await listOrderedChecklistItems(deps, tripId, checklistId);
      position =
        existingItems.length > 0 ? Math.max(...existingItems.map((item) => item.position)) + 1 : 0;
    }

    const now = new Date().toISOString();
    const [created] = await deps.db
      .insert(checklistItems)
      .values({
        id: randomUUID(),
        checklistId,
        tripId,
        label: body.label,
        checked: body.checked,
        assigneeUserId: body.assigneeUserId ?? null,
        position,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      })
      .returning();

    if (!created) {
      throw new Error("Failed to create checklist item");
    }

    const item = serializeItem(created);
    if (!checklist.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.item_created",
        actorId: user.id,
        payload: { checklistId, item },
      });
    }

    return c.json({ item }, 201);
  });

  router.openapi(updateChecklistItemRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, checklistId, itemId } = c.req.valid("param");
    const body = c.req.valid("json");

    const checklist = await getAuthorizedChecklist(c, tripId, checklistId, "editor");

    const existingRows = await deps.db
      .select()
      .from(checklistItems)
      .where(
        and(
          eq(checklistItems.id, itemId),
          eq(checklistItems.checklistId, checklistId),
          eq(checklistItems.tripId, tripId),
          isNull(checklistItems.deletedAt),
        ),
      )
      .limit(1);

    if (!existingRows[0]) {
      throw notFound("Checklist item not found");
    }

    if (body.assigneeUserId) {
      await assertAssigneeIsTripMember(deps, tripId, body.assigneeUserId);
    }

    const now = new Date().toISOString();
    const updates: Partial<typeof checklistItems.$inferInsert> = {
      updatedAt: now,
    };
    if (body.label !== undefined) updates.label = body.label;
    if (body.checked !== undefined) updates.checked = body.checked;
    if (body.assigneeUserId !== undefined) updates.assigneeUserId = body.assigneeUserId;
    if (body.position !== undefined) updates.position = body.position;

    const [updated] = await deps.db
      .update(checklistItems)
      .set(updates)
      .where(
        and(
          eq(checklistItems.id, itemId),
          eq(checklistItems.checklistId, checklistId),
          eq(checklistItems.tripId, tripId),
          isNull(checklistItems.deletedAt),
        ),
      )
      .returning();

    if (!updated) {
      throw notFound("Checklist item not found");
    }

    const item = serializeItem(updated);
    if (!checklist.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.item_updated",
        actorId: user.id,
        payload: { checklistId, item },
      });
    }

    return c.json({ item }, 200);
  });

  router.openapi(deleteChecklistItemRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, checklistId, itemId } = c.req.valid("param");

    const checklist = await getAuthorizedChecklist(c, tripId, checklistId, "editor");
    const now = new Date().toISOString();

    const [deleted] = await deps.db
      .update(checklistItems)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(
          eq(checklistItems.id, itemId),
          eq(checklistItems.checklistId, checklistId),
          eq(checklistItems.tripId, tripId),
          isNull(checklistItems.deletedAt),
        ),
      )
      .returning({ id: checklistItems.id });

    if (!deleted) {
      throw notFound("Checklist item not found");
    }

    if (!checklist.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.item_deleted",
        actorId: user.id,
        payload: { checklistId, itemId },
      });
    }

    return c.json({ ok: true as const }, 200);
  });

  router.openapi(reorderChecklistItemsRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, checklistId } = c.req.valid("param");
    const { itemIds } = c.req.valid("json");

    const checklist = await getAuthorizedChecklist(c, tripId, checklistId, "editor");

    const seen = new Set<string>();
    for (const id of itemIds) {
      if (seen.has(id)) {
        throw badRequest("Duplicate itemIds are not allowed", undefined, "DUPLICATE_ITEM_ID");
      }
      seen.add(id);
    }

    const currentItems = await listOrderedChecklistItems(deps, tripId, checklistId);
    const currentById = new Map(currentItems.map((it) => [it.id, it]));

    for (const id of itemIds) {
      if (!currentById.has(id)) {
        throw badRequest(
          `Checklist item ${id} does not belong to this checklist`,
          undefined,
          "INVALID_ITEM_REFERENCE",
        );
      }
    }

    const remainingIds = currentItems.filter((it) => !seen.has(it.id)).map((it) => it.id);
    const finalOrder = [...itemIds, ...remainingIds];
    const now = new Date().toISOString();

    await deps.db.transaction(async (tx) => {
      for (let idx = 0; idx < finalOrder.length; idx += 1) {
        const id = finalOrder[idx]!;
        await tx
          .update(checklistItems)
          .set({ position: idx, updatedAt: now })
          .where(
            and(
              eq(checklistItems.id, id),
              eq(checklistItems.checklistId, checklistId),
              eq(checklistItems.tripId, tripId),
              isNull(checklistItems.deletedAt),
            ),
          );
      }
    });

    const reordered = await listOrderedChecklistItems(deps, tripId, checklistId);
    const items = reordered.map(serializeItem);

    if (!checklist.isPersonal) {
      deps.realtime.broadcast(tripId, {
        type: "checklist.items_reordered",
        actorId: user.id,
        payload: { checklistId, items },
      });
    }

    return c.json({ items }, 200);
  });

  return router;
}
