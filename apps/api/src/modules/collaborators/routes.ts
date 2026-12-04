import { randomUUID } from "node:crypto";
import { createRoute } from "@hono/zod-openapi";
import { and, asc, desc, eq, isNull, ne } from "drizzle-orm";
import { tripInvites, tripMembers, trips, users } from "../../db/schema";
import { generateOpaqueToken } from "../../lib/crypto";
import { badRequest, conflict, ErrorResponseSchema, forbidden, notFound } from "../../lib/errors";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  AcceptInviteResponseSchema,
  CollaboratorsOkResponseSchema,
  CreateInviteBodySchema,
  InviteListResponseSchema,
  InviteResponseSchema,
  InviteTokenParamSchema,
  MemberListResponseSchema,
  MemberResponseSchema,
  TripIdParamSchema,
  TripInviteParamSchema,
  TripMemberParamSchema,
  UpdateMemberRoleBodySchema,
} from "./schemas";

const conflictResponse = {
  description: "Resource state conflict",
  content: {
    "application/json": {
      schema: ErrorResponseSchema,
    },
  },
} as const;

const listMembersRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/members",
  tags: ["Collaborators"],
  summary: "List trip members",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Trip members",
      content: { "application/json": { schema: MemberListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateMemberRoleRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/members/{userId}",
  tags: ["Collaborators"],
  summary: "Update a trip member's role",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("owner")],
  request: {
    params: TripMemberParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateMemberRoleBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated member",
      content: { "application/json": { schema: MemberResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
    409: conflictResponse,
  },
});

const removeMemberRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/members/{userId}",
  tags: ["Collaborators"],
  summary: "Remove a trip member or leave a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripMemberParamSchema,
  },
  responses: {
    200: {
      description: "Member removed",
      content: { "application/json": { schema: CollaboratorsOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
    409: conflictResponse,
  },
});

const listInvitesRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/invites",
  tags: ["Collaborators"],
  summary: "List invites for a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Trip invites",
      content: { "application/json": { schema: InviteListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createInviteRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/invites",
  tags: ["Collaborators"],
  summary: "Create a trip collaboration invite",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateInviteBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Invite created",
      content: { "application/json": { schema: InviteResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteInviteRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/invites/{inviteId}",
  tags: ["Collaborators"],
  summary: "Delete a trip invite",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripInviteParamSchema,
  },
  responses: {
    200: {
      description: "Invite deleted",
      content: { "application/json": { schema: CollaboratorsOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const acceptInviteRoute = createRoute({
  method: "post",
  path: "/api/v1/invites/{token}/accept",
  tags: ["Collaborators"],
  summary: "Accept a trip invite using its opaque token",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    params: InviteTokenParamSchema,
  },
  responses: {
    200: {
      description: "Invite accepted",
      content: { "application/json": { schema: AcceptInviteResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
    409: conflictResponse,
  },
});

export function createCollaboratorsRouter() {
  const router = createRouter();

  router.openapi(listMembersRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");

    const members = await deps.db
      .select({
        id: tripMembers.id,
        userId: tripMembers.userId,
        email: users.email,
        name: users.name,
        avatarUrl: users.avatarUrl,
        role: tripMembers.role,
        joinedAt: tripMembers.joinedAt,
      })
      .from(tripMembers)
      .innerJoin(users, eq(tripMembers.userId, users.id))
      .where(eq(tripMembers.tripId, tripId))
      .orderBy(asc(tripMembers.joinedAt));

    return c.json({ members }, 200);
  });

  router.openapi(updateMemberRoleRoute, async (c) => {
    const deps = c.get("deps");
    const caller = c.get("user")!;
    const { tripId, userId } = c.req.valid("param");
    const { role } = c.req.valid("json");

    const updatedMember = await deps.db.transaction(async (tx) => {
      const targetRows = await tx
        .select()
        .from(tripMembers)
        .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)))
        .limit(1);

      const target = targetRows[0];
      if (!target) {
        throw notFound("Trip member not found");
      }

      if (target.role === "owner" && role !== "owner") {
        const otherOwners = await tx
          .select({ userId: tripMembers.userId })
          .from(tripMembers)
          .where(
            and(
              eq(tripMembers.tripId, tripId),
              eq(tripMembers.role, "owner"),
              ne(tripMembers.userId, userId),
            ),
          );

        if (otherOwners.length === 0) {
          throw conflict("Cannot demote the sole owner of a trip", "SOLE_OWNER_PROTECTED");
        }

        const tripRows = await tx
          .select({ ownerId: trips.ownerId })
          .from(trips)
          .where(eq(trips.id, tripId))
          .limit(1);
        if (tripRows[0]?.ownerId === userId) {
          await tx
            .update(trips)
            .set({ ownerId: otherOwners[0]!.userId, updatedAt: new Date().toISOString() })
            .where(eq(trips.id, tripId));
        }
      }

      await tx
        .update(tripMembers)
        .set({ role })
        .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)));

      const rows = await tx
        .select({
          id: tripMembers.id,
          userId: tripMembers.userId,
          email: users.email,
          name: users.name,
          avatarUrl: users.avatarUrl,
          role: tripMembers.role,
          joinedAt: tripMembers.joinedAt,
        })
        .from(tripMembers)
        .innerJoin(users, eq(tripMembers.userId, users.id))
        .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, userId)))
        .limit(1);

      return rows[0]!;
    });

    deps.realtime.broadcast(tripId, {
      type: "member.updated",
      actorId: caller.id,
      payload: { member: updatedMember },
    });

    return c.json({ member: updatedMember }, 200);
  });

  router.openapi(removeMemberRoute, async (c) => {
    const deps = c.get("deps");
    const caller = c.get("user")!;
    const callerMembership = c.get("tripMembership")!;
    const { tripId, userId: targetUserId } = c.req.valid("param");

    if (callerMembership.role !== "owner" && caller.id !== targetUserId) {
      throw forbidden("Only trip owners can remove other members");
    }

    await deps.db.transaction(async (tx) => {
      const targetRows = await tx
        .select()
        .from(tripMembers)
        .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, targetUserId)))
        .limit(1);

      const target = targetRows[0];
      if (!target) {
        throw notFound("Trip member not found");
      }

      if (target.role === "owner") {
        const otherOwners = await tx
          .select({ userId: tripMembers.userId })
          .from(tripMembers)
          .where(
            and(
              eq(tripMembers.tripId, tripId),
              eq(tripMembers.role, "owner"),
              ne(tripMembers.userId, targetUserId),
            ),
          );

        if (otherOwners.length === 0) {
          throw conflict("Cannot remove the sole owner of a trip", "SOLE_OWNER_PROTECTED");
        }

        const tripRows = await tx
          .select({ ownerId: trips.ownerId })
          .from(trips)
          .where(eq(trips.id, tripId))
          .limit(1);
        if (tripRows[0]?.ownerId === targetUserId) {
          await tx
            .update(trips)
            .set({ ownerId: otherOwners[0]!.userId, updatedAt: new Date().toISOString() })
            .where(eq(trips.id, tripId));
        }
      }

      await tx
        .delete(tripMembers)
        .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.userId, targetUserId)));
    });

    deps.realtime.broadcast(tripId, {
      type: "member.removed",
      actorId: caller.id,
      payload: { userId: targetUserId },
    });

    return c.json({ ok: true as const }, 200);
  });

  router.openapi(listInvitesRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");

    const invites = await deps.db
      .select()
      .from(tripInvites)
      .where(eq(tripInvites.tripId, tripId))
      .orderBy(desc(tripInvites.createdAt));

    return c.json({ invites }, 200);
  });

  router.openapi(createInviteRoute, async (c) => {
    const deps = c.get("deps");
    const caller = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");

    const nowMs = Date.now();
    const now = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + body.expiresInHours * 3_600_000).toISOString();
    const id = randomUUID();
    const token = generateOpaqueToken(24);
    const email = body.email ? body.email.toLowerCase() : null;

    await deps.db.insert(tripInvites).values({
      id,
      tripId,
      invitedById: caller.id,
      email,
      role: body.role,
      token,
      expiresAt,
      acceptedAt: null,
      acceptedById: null,
      createdAt: now,
    });

    const rows = await deps.db
      .select()
      .from(tripInvites)
      .where(and(eq(tripInvites.id, id), eq(tripInvites.tripId, tripId)))
      .limit(1);

    return c.json({ invite: rows[0]! }, 201);
  });

  router.openapi(deleteInviteRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId, inviteId } = c.req.valid("param");

    const existing = await deps.db
      .select({ id: tripInvites.id })
      .from(tripInvites)
      .where(and(eq(tripInvites.id, inviteId), eq(tripInvites.tripId, tripId)))
      .limit(1);

    if (!existing[0]) {
      throw notFound("Invite not found");
    }

    await deps.db
      .delete(tripInvites)
      .where(and(eq(tripInvites.id, inviteId), eq(tripInvites.tripId, tripId)));

    return c.json({ ok: true as const }, 200);
  });

  router.openapi(acceptInviteRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { token } = c.req.valid("param");
    const now = new Date().toISOString();

    const inviteRows = await deps.db
      .select()
      .from(tripInvites)
      .where(eq(tripInvites.token, token))
      .limit(1);

    const invite = inviteRows[0];
    if (!invite) {
      throw notFound("Invite not found", "INVITE_NOT_FOUND");
    }
    if (invite.acceptedAt !== null) {
      throw conflict("Invite has already been accepted", "INVITE_ALREADY_ACCEPTED");
    }
    if (invite.expiresAt <= now) {
      throw badRequest("Invite has expired", undefined, "INVITE_EXPIRED");
    }
    if (invite.email !== null && user.email.toLowerCase() !== invite.email.toLowerCase()) {
      throw forbidden("This invite was issued for a different email address");
    }

    const result = await deps.db.transaction(async (tx) => {
      const updated = await tx
        .update(tripInvites)
        .set({
          acceptedAt: now,
          acceptedById: user.id,
        })
        .where(and(eq(tripInvites.id, invite.id), isNull(tripInvites.acceptedAt)))
        .returning({ id: tripInvites.id });

      if (updated.length === 0) {
        throw conflict("Invite has already been accepted", "INVITE_ALREADY_ACCEPTED");
      }

      const existingMembership = await tx
        .select()
        .from(tripMembers)
        .where(and(eq(tripMembers.tripId, invite.tripId), eq(tripMembers.userId, user.id)))
        .limit(1);

      if (existingMembership[0]) {
        return {
          tripId: invite.tripId,
          role: existingMembership[0].role,
          alreadyMember: true,
        };
      }

      await tx.insert(tripMembers).values({
        id: randomUUID(),
        tripId: invite.tripId,
        userId: user.id,
        role: invite.role,
        joinedAt: now,
      });

      return {
        tripId: invite.tripId,
        role: invite.role,
        alreadyMember: false,
      };
    });

    deps.realtime.broadcast(result.tripId, {
      type: "member.joined",
      actorId: user.id,
      payload: {
        userId: user.id,
        role: result.role,
        alreadyMember: result.alreadyMember,
      },
    });

    return c.json(result, 200);
  });

  return router;
}
