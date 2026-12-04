import { z } from "@hono/zod-openapi";
import { INVITE_ROLES, TRIP_MEMBER_ROLES } from "../../db/schema";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const TripMemberParamSchema = z.object({
  tripId: z.string().uuid(),
  userId: z.string().uuid(),
});

export const TripInviteParamSchema = z.object({
  tripId: z.string().uuid(),
  inviteId: z.string().uuid(),
});

export const InviteTokenParamSchema = z.object({
  token: z.string().min(1).max(256),
});

export const CollaboratorMemberSchema = z
  .object({
    id: z.string().uuid(),
    userId: z.string().uuid(),
    email: z.string().email(),
    name: z.string(),
    avatarUrl: z.string().nullable(),
    role: z.enum(TRIP_MEMBER_ROLES),
    joinedAt: z.string(),
  })
  .openapi("CollaboratorMember");

export const MemberListResponseSchema = z
  .object({
    members: z.array(CollaboratorMemberSchema),
  })
  .openapi("MemberListResponse");

export const MemberResponseSchema = z
  .object({
    member: CollaboratorMemberSchema,
  })
  .openapi("MemberResponse");

export const UpdateMemberRoleBodySchema = z
  .object({
    role: z.enum(TRIP_MEMBER_ROLES),
  })
  .openapi("UpdateMemberRoleBody");

export const TripInviteSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    invitedById: z.string().uuid(),
    email: z.string().nullable(),
    role: z.enum(INVITE_ROLES),
    token: z.string(),
    expiresAt: z.string(),
    acceptedAt: z.string().nullable(),
    acceptedById: z.string().uuid().nullable(),
    createdAt: z.string(),
  })
  .openapi("TripInvite");

export const InviteListResponseSchema = z
  .object({
    invites: z.array(TripInviteSchema),
  })
  .openapi("InviteListResponse");

export const InviteResponseSchema = z
  .object({
    invite: TripInviteSchema,
  })
  .openapi("InviteResponse");

export const CreateInviteBodySchema = z
  .object({
    email: z.string().trim().email().max(254).nullable().optional(),
    role: z.enum(INVITE_ROLES),
    expiresInHours: z.number().int().min(1).max(720).default(168),
  })
  .openapi("CreateInviteBody");

export const AcceptInviteResponseSchema = z
  .object({
    tripId: z.string().uuid(),
    role: z.enum(TRIP_MEMBER_ROLES),
    alreadyMember: z.boolean(),
  })
  .openapi("AcceptInviteResponse");

export const CollaboratorsOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("CollaboratorsOkResponse");
