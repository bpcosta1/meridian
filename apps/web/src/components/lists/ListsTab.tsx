import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  CheckSquare,
  ListChecks,
  ListTodo,
  Lock,
  Plus,
  Square,
  Trash2,
} from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import type { Checklist, TripMemberSummary } from "../../lib/types";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSelect,
} from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface ListsTabProps {
  tripId: string;
  members: TripMemberSummary[];
  canEdit: boolean;
}

type ChecklistKind = Checklist["kind"];

const KIND_LABELS: Record<ChecklistKind, string> = {
  packing: "Packing",
  todo: "To-Do",
  custom: "Custom",
};

function getKindIcon(kind: ChecklistKind) {
  switch (kind) {
    case "packing":
      return <Briefcase className="h-3.5 w-3.5" />;
    case "todo":
      return <ListTodo className="h-3.5 w-3.5" />;
    default:
      return <ListChecks className="h-3.5 w-3.5" />;
  }
}

export function ListsTab({ tripId, members, canEdit }: ListsTabProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ChecklistKind>("packing");
  const [isPersonal, setIsPersonal] = useState(!canEdit);
  const [draftItems, setDraftItems] = useState<Record<string, string>>({});

  const checklistsQuery = useQuery({
    queryKey: ["trip", tripId, "checklists"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/checklists", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load checklists"));
      }
      return data.checklists;
    },
  });

  const createChecklistMutation = useMutation({
    mutationFn: async (input: { title: string; kind: ChecklistKind; isPersonal: boolean }) => {
      const trimmed = input.title.trim();
      if (!trimmed) throw new Error("Checklist title is required");
      const { data, error } = await api.POST("/api/v1/trips/{tripId}/checklists", {
        params: { path: { tripId } },
        body: {
          title: trimmed,
          kind: input.kind,
          isPersonal: canEdit ? input.isPersonal : true,
        },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to create checklist"));
      }
      return data.checklist;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "checklists"] });
      pushToast("Checklist created", "success");
      setTitle("");
      setCreateOpen(false);
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to create checklist"), "error");
    },
  });

  const deleteChecklistMutation = useMutation({
    mutationFn: async (checklistId: string) => {
      const { error } = await api.DELETE("/api/v1/trips/{tripId}/checklists/{checklistId}", {
        params: { path: { tripId, checklistId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to delete checklist"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "checklists"] });
      pushToast("Checklist deleted", "info");
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to delete checklist"), "error");
    },
  });

  const addItemMutation = useMutation({
    mutationFn: async (input: { checklistId: string; label: string }) => {
      const trimmed = input.label.trim();
      if (!trimmed) throw new Error("Item label cannot be empty");
      const { data, error } = await api.POST(
        "/api/v1/trips/{tripId}/checklists/{checklistId}/items",
        {
          params: { path: { tripId, checklistId: input.checklistId } },
          body: { label: trimmed, checked: false },
        },
      );
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to add item"));
      }
      return data.item;
    },
    onSuccess: (_item, vars) => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "checklists"] });
      setDraftItems((prev) => ({ ...prev, [vars.checklistId]: "" }));
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to add item"), "error");
    },
  });

  const updateItemMutation = useMutation({
    mutationFn: async (input: {
      checklistId: string;
      itemId: string;
      checked?: boolean;
      assigneeUserId?: string | null;
    }) => {
      const { data, error } = await api.PATCH(
        "/api/v1/trips/{tripId}/checklists/{checklistId}/items/{itemId}",
        {
          params: { path: { tripId, checklistId: input.checklistId, itemId: input.itemId } },
          body: {
            ...(input.checked !== undefined ? { checked: input.checked } : {}),
            ...(input.assigneeUserId !== undefined ? { assigneeUserId: input.assigneeUserId } : {}),
          },
        },
      );
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to update item"));
      }
      return data.item;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "checklists"] });
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to update item"), "error");
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: async (input: { checklistId: string; itemId: string }) => {
      const { error } = await api.DELETE(
        "/api/v1/trips/{tripId}/checklists/{checklistId}/items/{itemId}",
        {
          params: { path: { tripId, checklistId: input.checklistId, itemId: input.itemId } },
        },
      );
      if (error) {
        throw new Error(extractApiError(error, "Failed to delete item"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "checklists"] });
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to delete item"), "error");
    },
  });

  const memberMap = useMemo(() => {
    const map = new Map<string, TripMemberSummary>();
    for (const m of members) map.set(m.userId, m);
    return map;
  }, [members]);

  const checklists = checklistsQuery.data ?? [];

  function canModifyChecklist(cl: Checklist): boolean {
    if (cl.isPersonal) {
      return cl.ownerId === user?.id;
    }
    return canEdit;
  }

  function openCreateModal() {
    setTitle("");
    setKind("packing");
    setIsPersonal(!canEdit);
    setCreateOpen(true);
  }

  function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    createChecklistMutation.mutate({ title, kind, isPersonal });
  }

  function handleQuickAdd(e: FormEvent, checklistId: string) {
    e.preventDefault();
    const label = draftItems[checklistId] ?? "";
    if (!label.trim()) return;
    addItemMutation.mutate({ checklistId, label });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Checklists</h3>
          <p className="text-xs text-[var(--glass-text-muted)]">
            Shared trip tasks and private personal packing lists
          </p>
        </div>
        <GlassButton size="sm" variant="primary" onClick={openCreateModal}>
          <Plus className="h-3.5 w-3.5" />
          New Checklist
        </GlassButton>
      </div>

      {checklistsQuery.isLoading ? (
        <div className="glass-card p-6 text-center text-xs text-[var(--glass-text-muted)]">
          Loading checklists...
        </div>
      ) : checklistsQuery.isError ? (
        <div className="glass-card border-rose-400/30 p-4 text-xs text-rose-300">
          {extractApiError(checklistsQuery.error, "Could not load checklists")}
        </div>
      ) : checklists.length === 0 ? (
        <EmptyState
          icon={<ListChecks className="h-5 w-5" />}
          title="No checklists yet"
          description="Create a shared packing list, pre-trip to-do list, or a personal checklist only you can see."
          action={
            <GlassButton size="sm" variant="primary" onClick={openCreateModal}>
              <Plus className="h-3.5 w-3.5" />
              New Checklist
            </GlassButton>
          }
        />
      ) : (
        <div className="space-y-4">
          {checklists.map((cl) => {
            const total = cl.items.length;
            const done = cl.items.filter((i) => i.checked).length;
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const modifiable = canModifyChecklist(cl);
            const draft = draftItems[cl.id] ?? "";

            return (
              <div key={cl.id} className="glass-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate text-sm font-semibold">{cl.title}</h4>
                      <GlassBadge tone="accent">
                        {getKindIcon(cl.kind)}
                        {KIND_LABELS[cl.kind]}
                      </GlassBadge>
                      {cl.isPersonal ? (
                        <GlassBadge tone="warning">
                          <Lock className="h-3 w-3" />
                          Personal
                        </GlassBadge>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[var(--glass-accent)] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[var(--glass-text-muted)]">
                        {done} / {total}
                      </span>
                    </div>
                  </div>

                  {modifiable ? (
                    <GlassButton
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteChecklistMutation.mutate(cl.id)}
                      disabled={deleteChecklistMutation.isPending}
                      aria-label={`Delete checklist ${cl.title}`}
                      title="Delete checklist"
                      className="h-8 w-8 rounded-full p-0 text-rose-300 hover:bg-rose-500/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </GlassButton>
                  ) : null}
                </div>

                {/* Items */}
                <div className="space-y-1.5">
                  {cl.items.length === 0 ? (
                    <p className="py-2 text-xs text-[var(--glass-text-subtle)]">
                      No items in this list yet.
                    </p>
                  ) : (
                    cl.items.map((item) => {
                      const assignee = item.assigneeUserId
                        ? memberMap.get(item.assigneeUserId)
                        : undefined;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <button
                              type="button"
                              disabled={!modifiable || updateItemMutation.isPending}
                              onClick={() =>
                                updateItemMutation.mutate({
                                  checklistId: cl.id,
                                  itemId: item.id,
                                  checked: !item.checked,
                                })
                              }
                              aria-label={
                                item.checked
                                  ? `Mark ${item.label} incomplete`
                                  : `Mark ${item.label} complete`
                              }
                              className="shrink-0 text-[var(--glass-accent)] disabled:opacity-50"
                            >
                              {item.checked ? (
                                <CheckSquare className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Square className="h-4 w-4 text-[var(--glass-text-muted)]" />
                              )}
                            </button>
                            <span
                              className={`min-w-0 flex-1 truncate text-xs ${
                                item.checked
                                  ? "text-[var(--glass-text-subtle)] line-through"
                                  : "text-[var(--glass-text)]"
                              }`}
                            >
                              {item.label}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {!cl.isPersonal && modifiable && members.length > 0 ? (
                              <GlassSelect
                                aria-label={`Assignee for ${item.label}`}
                                value={item.assigneeUserId ?? ""}
                                onChange={(e) =>
                                  updateItemMutation.mutate({
                                    checklistId: cl.id,
                                    itemId: item.id,
                                    assigneeUserId: e.target.value || null,
                                  })
                                }
                                className="w-auto max-w-[125px] rounded-full px-2.5 py-1 text-[11px]"
                              >
                                <option value="">Unassigned</option>
                                {members.map((m) => (
                                  <option key={m.userId} value={m.userId}>
                                    {m.name}
                                  </option>
                                ))}
                              </GlassSelect>
                            ) : assignee ? (
                              <GlassBadge tone="neutral">{assignee.name}</GlassBadge>
                            ) : null}

                            {modifiable ? (
                              <GlassButton
                                size="sm"
                                variant="ghost"
                                onClick={() =>
                                  deleteItemMutation.mutate({ checklistId: cl.id, itemId: item.id })
                                }
                                disabled={deleteItemMutation.isPending}
                                aria-label={`Delete item ${item.label}`}
                                title="Delete item"
                                className="h-7 w-7 rounded-full p-0 text-[var(--glass-text-subtle)] hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </GlassButton>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Inline quick-add */}
                {modifiable ? (
                  <form
                    onSubmit={(e) => handleQuickAdd(e, cl.id)}
                    className="flex items-center gap-2 pt-1"
                  >
                    <GlassInput
                      aria-label={`Add item to ${cl.title}`}
                      placeholder="Add an item..."
                      value={draft}
                      onChange={(e) =>
                        setDraftItems((prev) => ({ ...prev, [cl.id]: e.target.value }))
                      }
                      className="py-1.5 text-xs"
                    />
                    <GlassButton
                      type="submit"
                      size="sm"
                      disabled={!draft.trim() || addItemMutation.isPending}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </GlassButton>
                  </form>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Checklist Modal */}
      <GlassModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Checklist"
        subtitle="Organize packing items or pre-trip preparation."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div>
            <label htmlFor="checklist-title" className="mb-1 block text-xs font-medium">
              Title
            </label>
            <GlassInput
              id="checklist-title"
              required
              placeholder="e.g. Carry-on Essentials"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="checklist-kind" className="mb-1 block text-xs font-medium">
              Type
            </label>
            <GlassSelect
              id="checklist-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as ChecklistKind)}
            >
              <option value="packing">Packing</option>
              <option value="todo">To-Do</option>
              <option value="custom">Custom</option>
            </GlassSelect>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/12 bg-white/5 p-3">
            <input
              type="checkbox"
              checked={canEdit ? isPersonal : true}
              disabled={!canEdit}
              onChange={(e) => setIsPersonal(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-sky-400"
            />
            <div className="min-w-0">
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <Lock className="h-3.5 w-3.5 text-amber-300" />
                Personal checklist (only visible to you)
              </span>
              <span className="mt-0.5 block text-[11px] text-[var(--glass-text-muted)]">
                {canEdit
                  ? "Keep private packing notes separate from shared collaborator checklists."
                  : "As a viewer, checklists you create are private to your account."}
              </span>
            </div>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <GlassButton variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </GlassButton>
            <GlassButton
              type="submit"
              variant="primary"
              disabled={createChecklistMutation.isPending || !title.trim()}
            >
              {createChecklistMutation.isPending ? "Creating..." : "Create Checklist"}
            </GlassButton>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
