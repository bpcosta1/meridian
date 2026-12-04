import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Copy,
  Globe,
  Link2,
  Lock,
  LogOut,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import {
  type CollaboratorMember,
  formatDateShort,
  type Trip,
  type TripDetail,
} from "../../lib/types";
import { GlassBadge, GlassButton, GlassInput, GlassModal, GlassSelect } from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface ShareCollaboratorsModalProps {
  open: boolean;
  trip: TripDetail;
  isOwner: boolean;
  canEdit: boolean;
  currentUserId: string;
  onClose: () => void;
  onLeftTrip: () => void;
}

type Visibility = Trip["visibility"];
type MemberRole = CollaboratorMember["role"];

export function ShareCollaboratorsModal({
  open,
  trip,
  isOwner,
  canEdit,
  currentUserId,
  onClose,
  onLeftTrip,
}: ShareCollaboratorsModalProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const tripId = trip.trip.id;

  const [visibility, setVisibility] = useState<Visibility>(trip.trip.visibility);
  const [shareToken, setShareToken] = useState<string | null>(trip.trip.shareToken);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor");

  useEffect(() => {
    setVisibility(trip.trip.visibility);
    setShareToken(trip.trip.shareToken);
  }, [trip.trip.visibility, trip.trip.shareToken]);

  const membersQuery = useQuery({
    queryKey: ["trip", tripId, "members"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/members", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load members"));
      }
      return data.members;
    },
  });

  const invitesQuery = useQuery({
    queryKey: ["trip", tripId, "invites"],
    enabled: open && canEdit,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/invites", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load invites"));
      }
      return data.invites;
    },
  });

  const shareMutation = useMutation({
    mutationFn: async (input: { visibility: Visibility; rotateToken?: boolean }) => {
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/share", {
        params: { path: { tripId } },
        body: {
          visibility: input.visibility,
          ...(input.rotateToken ? { rotateToken: true } : {}),
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to update sharing settings"));
      }
      return data.trip;
    },
    onSuccess: (updated, vars) => {
      setVisibility(updated.visibility);
      setShareToken(updated.shareToken);
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      pushToast(vars.rotateToken ? "Share link rotated" : "Sharing settings updated", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to update sharing"), "error");
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: async (input: { userId: string; role: MemberRole }) => {
      const { data, error } = await api.PATCH("/api/v1/trips/{tripId}/members/{userId}", {
        params: { path: { tripId, userId: input.userId } },
        body: { role: input.role },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to update role"));
      }
      return data.member;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "members"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      pushToast("Member role updated", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not update member role"), "error");
    },
  });

  const removeMemberMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await api.DELETE("/api/v1/trips/{tripId}/members/{userId}", {
        params: { path: { tripId, userId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to remove member"));
      }
      return userId;
    },
    onSuccess: (removedUserId) => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "members"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      queryClient.invalidateQueries({ queryKey: ["trips"] });
      if (removedUserId === currentUserId) {
        pushToast("You left the trip", "info");
        onClose();
        onLeftTrip();
      } else {
        pushToast("Collaborator removed", "info");
      }
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Action failed"), "error");
    },
  });

  const createInviteMutation = useMutation({
    mutationFn: async () => {
      const trimmedEmail = inviteEmail.trim();
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/invites", {
        params: { path: { tripId } },
        body: {
          role: inviteRole,
          email: trimmedEmail || null,
          expiresInHours: 168,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to create invite"));
      }
      return data.invite;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "invites"] });
      setInviteEmail("");
      pushToast("Invite link created", "success");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not create invite"), "error");
    },
  });

  const revokeInviteMutation = useMutation({
    mutationFn: async (inviteId: string) => {
      const { error } = await api.DELETE("/api/v1/trips/{tripId}/invites/{inviteId}", {
        params: { path: { tripId, inviteId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to revoke invite"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "invites"] });
      pushToast("Invite revoked", "info");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to revoke invite"), "error");
    },
  });

  const members = membersQuery.data ?? trip.members;
  const invites = invitesQuery.data ?? [];
  const pendingInvites = invites.filter((inv) => !inv.acceptedAt);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const publicShareUrl = shareToken ? `${origin}/share/${shareToken}` : "";

  async function copyUrl(key: string, text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      pushToast(`${label} copied`, "success");
      window.setTimeout(() => {
        setCopiedKey((cur) => (cur === key ? null : cur));
      }, 2000);
    } catch {
      pushToast("Could not copy to clipboard", "error");
    }
  }

  function handleCreateInvite(e: FormEvent) {
    e.preventDefault();
    createInviteMutation.mutate();
  }

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      title="Share & Collaborators"
      subtitle={trip.trip.title}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-6">
        {/* Public Sharing Section (Owner) */}
        {isOwner ? (
          <section className="glass-card space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[var(--glass-accent)]" />
                <h3 className="text-sm font-semibold">Public Sharing</h3>
              </div>

              <div className="glass-segment">
                {(
                  [
                    { value: "private", label: "Private", icon: <Lock className="h-3 w-3" /> },
                    { value: "link", label: "Link", icon: <Link2 className="h-3 w-3" /> },
                    { value: "public", label: "Public", icon: <Globe className="h-3 w-3" /> },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={shareMutation.isPending}
                    onClick={() => shareMutation.mutate({ visibility: opt.value })}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition ${
                      visibility === opt.value
                        ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
                        : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                    }`}
                  >
                    {opt.icon}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {visibility === "private" ? (
              <p className="text-xs text-[var(--glass-text-muted)]">
                Only invited collaborators can view this trip.
              </p>
            ) : shareToken ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <GlassInput
                    readOnly
                    aria-label="Public share URL"
                    value={publicShareUrl}
                    className="font-mono text-xs"
                  />
                  <GlassButton
                    size="sm"
                    onClick={() => copyUrl("public-share", publicShareUrl, "Share URL")}
                    aria-label="Copy public share URL"
                  >
                    {copiedKey === "public-share" ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    Copy
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    variant="ghost"
                    onClick={() => shareMutation.mutate({ visibility, rotateToken: true })}
                    disabled={shareMutation.isPending}
                    title="Rotate share link"
                    aria-label="Rotate share link"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Rotate
                  </GlassButton>
                </div>
                <p className="text-[11px] text-[var(--glass-text-subtle)]">
                  Read-only public view. Booking confirmation codes and expenses are never exposed.
                </p>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Members List */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--glass-accent)]" />
            <h3 className="text-sm font-semibold">Members ({members.length})</h3>
          </div>

          <div className="space-y-2">
            {members.map((member) => {
              const isSelf = member.userId === currentUserId;
              const initial = member.name.trim().charAt(0).toUpperCase() || "?";

              return (
                <div
                  key={member.id}
                  className="glass-card flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/20 bg-sky-500/20 text-xs font-semibold text-sky-200">
                      {initial}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold">{member.name}</span>
                        {isSelf ? <GlassBadge tone="accent">You</GlassBadge> : null}
                      </div>
                      <p className="truncate text-[11px] text-[var(--glass-text-muted)]">
                        {member.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {isOwner && !isSelf ? (
                      <GlassSelect
                        aria-label={`Role for ${member.name}`}
                        value={member.role}
                        disabled={updateRoleMutation.isPending}
                        onChange={(e) =>
                          updateRoleMutation.mutate({
                            userId: member.userId,
                            role: e.target.value as MemberRole,
                          })
                        }
                        className="w-auto rounded-full px-2.5 py-1 text-xs"
                      >
                        <option value="owner">Owner</option>
                        <option value="editor">Editor</option>
                        <option value="viewer">Viewer</option>
                      </GlassSelect>
                    ) : (
                      <GlassBadge tone={member.role === "owner" ? "accent" : "neutral"}>
                        {member.role}
                      </GlassBadge>
                    )}

                    {isOwner && !isSelf ? (
                      <GlassButton
                        size="sm"
                        variant="ghost"
                        onClick={() => removeMemberMutation.mutate(member.userId)}
                        disabled={removeMemberMutation.isPending}
                        aria-label={`Remove ${member.name}`}
                        title="Remove collaborator"
                        className="h-8 w-8 rounded-full p-0 text-rose-300 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </GlassButton>
                    ) : null}

                    {isSelf && !isOwner ? (
                      <GlassButton
                        size="sm"
                        variant="danger"
                        onClick={() => removeMemberMutation.mutate(currentUserId)}
                        disabled={removeMemberMutation.isPending}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Leave Trip
                      </GlassButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Invites Section (Editor / Owner) */}
        {canEdit ? (
          <section className="space-y-3 border-t border-white/12 pt-4">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-[var(--glass-accent)]" />
              <h3 className="text-sm font-semibold">Invite Collaborators</h3>
            </div>

            <form onSubmit={handleCreateInvite} className="flex flex-wrap items-center gap-2">
              <GlassInput
                type="email"
                aria-label="Invite email (optional)"
                placeholder="Email (optional for open link)"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="min-w-[180px] flex-1 py-1.5 text-xs"
              />
              <GlassSelect
                aria-label="Invite role"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as "editor" | "viewer")}
                className="w-auto py-1.5 text-xs"
              >
                <option value="editor">Editor</option>
                <option value="viewer">Viewer</option>
              </GlassSelect>
              <GlassButton
                type="submit"
                size="sm"
                variant="primary"
                disabled={createInviteMutation.isPending}
              >
                <UserPlus className="h-3.5 w-3.5" />
                {createInviteMutation.isPending ? "Creating..." : "Create Invite"}
              </GlassButton>
            </form>

            {invitesQuery.isLoading ? (
              <p className="text-xs text-[var(--glass-text-muted)]">Loading invites...</p>
            ) : pendingInvites.length === 0 ? (
              <p className="text-xs text-[var(--glass-text-subtle)]">
                No active pending invite links.
              </p>
            ) : (
              <div className="space-y-2">
                {pendingInvites.map((inv) => {
                  const inviteUrl = `${origin}/invite/${inv.token}`;
                  return (
                    <div
                      key={inv.id}
                      className="glass-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-medium">
                            {inv.email ?? "Anyone with invite link"}
                          </span>
                          <GlassBadge tone="accent">{inv.role}</GlassBadge>
                        </div>
                        <p className="text-[11px] text-[var(--glass-text-subtle)]">
                          Expires {formatDateShort(inv.expiresAt)}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <GlassButton
                          size="sm"
                          onClick={() => copyUrl(`inv-${inv.id}`, inviteUrl, "Invite link")}
                          aria-label="Copy invite link"
                        >
                          {copiedKey === `inv-${inv.id}` ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          Copy Link
                        </GlassButton>
                        <GlassButton
                          size="sm"
                          variant="ghost"
                          onClick={() => revokeInviteMutation.mutate(inv.id)}
                          disabled={revokeInviteMutation.isPending}
                          aria-label="Revoke invite"
                          title="Revoke invite"
                          className="h-8 w-8 rounded-full p-0 text-rose-300 hover:bg-rose-500/15"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </GlassButton>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        ) : null}
      </div>
    </GlassModal>
  );
}
