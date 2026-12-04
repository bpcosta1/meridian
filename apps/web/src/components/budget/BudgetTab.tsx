import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { api, extractApiError } from "../../lib/api";
import {
  type Booking,
  EXPENSE_CATEGORY_LABELS,
  type Expense,
  type ExpenseCategory,
  formatDateShort,
  formatMoney,
  type Stop,
  type TripDetail,
  type TripMemberSummary,
} from "../../lib/types";
import {
  EmptyState,
  GlassBadge,
  GlassButton,
  GlassInput,
  GlassModal,
  GlassSelect,
  GlassTextarea,
} from "../glass/primitives";
import { useToast } from "../glass/Toast";

export interface BudgetTabProps {
  trip: TripDetail;
  members: TripMemberSummary[];
  stops: Stop[];
  bookings: Booking[];
  canEdit: boolean;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "lodging",
  "food",
  "transit",
  "activities",
  "shopping",
  "other",
];

type SplitType = Expense["splitType"];

interface ExpenseFormState {
  title: string;
  amount: string;
  currency: string;
  category: ExpenseCategory;
  paidByUserId: string;
  incurredOn: string;
  stopId: string;
  bookingId: string;
  splitType: SplitType;
  participantUserIds: string[];
  exactAmounts: Record<string, string>;
  notes: string;
}

function makeDefaultExpenseForm(
  defaultCurrency: string,
  members: TripMemberSummary[],
): ExpenseFormState {
  const allIds = members.map((m) => m.userId);
  const exactAmounts: Record<string, string> = {};
  for (const id of allIds) {
    exactAmounts[id] = "";
  }
  return {
    title: "",
    amount: "",
    currency: defaultCurrency,
    category: "food",
    paidByUserId: allIds[0] ?? "",
    incurredOn: new Date().toISOString().slice(0, 10),
    stopId: "",
    bookingId: "",
    splitType: "equal",
    participantUserIds: allIds,
    exactAmounts,
    notes: "",
  };
}

function parseCents(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const num = Number.parseFloat(trimmed);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

export function BudgetTab({ trip, members, stops, bookings, canEdit }: BudgetTabProps) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const tripId = trip.trip.id;
  const tripCurrency = trip.trip.currency;

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseFormState>(() =>
    makeDefaultExpenseForm(tripCurrency, members),
  );
  const [formError, setFormError] = useState<string | null>(null);

  const expensesQuery = useQuery({
    queryKey: ["trip", tripId, "expenses"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/expenses", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load expenses"));
      }
      return data.expenses;
    },
  });

  const summaryQuery = useQuery({
    queryKey: ["trip", tripId, "expenses", "summary"],
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/trips/{tripId}/expenses/summary", {
        params: { path: { tripId } },
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to load expense summary"));
      }
      return data;
    },
  });

  const saveExpenseMutation = useMutation({
    mutationFn: async (payload: { expenseId?: string; form: ExpenseFormState }) => {
      const title = payload.form.title.trim();
      if (!title) throw new Error("Expense title is required");

      const totalCents = parseCents(payload.form.amount);
      if (totalCents === null || totalCents < 1) {
        throw new Error("Amount must be greater than zero");
      }

      const currency = payload.form.currency.trim().toUpperCase();
      if (currency.length !== 3) {
        throw new Error("Currency must be a 3-letter code (e.g. USD)");
      }

      if (!payload.form.paidByUserId) {
        throw new Error("Select who paid for this expense");
      }

      let participantUserIds: string[] | undefined;
      let splits: { userId: string; amountCents: number }[] | undefined;

      if (payload.form.splitType === "equal") {
        if (payload.form.participantUserIds.length === 0) {
          throw new Error("Select at least one participant for an equal split");
        }
        participantUserIds = payload.form.participantUserIds;
      } else if (payload.form.splitType === "exact") {
        const rows: { userId: string; amountCents: number }[] = [];
        let sum = 0;
        for (const m of members) {
          const raw = payload.form.exactAmounts[m.userId] ?? "";
          if (raw.trim() === "") {
            rows.push({ userId: m.userId, amountCents: 0 });
            continue;
          }
          const cents = parseCents(raw);
          if (cents === null) {
            throw new Error(`Invalid exact split amount for ${m.name}`);
          }
          sum += cents;
          if (cents > 0) {
            rows.push({ userId: m.userId, amountCents: cents });
          }
        }
        if (sum !== totalCents) {
          throw new Error(
            `Exact splits must match total (${formatMoney(totalCents - sum, currency)} remaining)`,
          );
        }
        splits = rows.filter((r) => r.amountCents > 0);
      }

      const body = {
        title,
        amountCents: totalCents,
        currency,
        category: payload.form.category,
        paidByUserId: payload.form.paidByUserId,
        incurredOn: payload.form.incurredOn.trim() || null,
        stopId: payload.form.stopId || null,
        bookingId: payload.form.bookingId || null,
        splitType: payload.form.splitType,
        ...(participantUserIds ? { participantUserIds } : {}),
        ...(splits ? { splits } : {}),
        notes: payload.form.notes.trim() || null,
      };

      if (payload.expenseId) {
        const { data, error } = await api.PATCH("/api/v1/trips/{tripId}/expenses/{expenseId}", {
          params: { path: { tripId, expenseId: payload.expenseId } },
          body,
        });
        if (error || !data) {
          throw new Error(extractApiError(error, "Failed to update expense"));
        }
        return data.expense;
      }

      const { data, error } = await api.POST("/api/v1/trips/{tripId}/expenses", {
        params: { path: { tripId } },
        body,
      });
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to create expense"));
      }
      return data.expense;
    },
    onSuccess: (_exp, vars) => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "expenses"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "expenses", "summary"] });
      pushToast(vars.expenseId ? "Expense updated" : "Expense recorded", "success");
      setModalOpen(false);
      setEditingExpense(null);
      setFormError(null);
    },
    onError: (err) => {
      setFormError(extractApiError(err, "Could not save expense"));
    },
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: async (expenseId: string) => {
      const { error } = await api.DELETE("/api/v1/trips/{tripId}/expenses/{expenseId}", {
        params: { path: { tripId, expenseId } },
      });
      if (error) {
        throw new Error(extractApiError(error, "Failed to delete expense"));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "expenses"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "expenses", "summary"] });
      pushToast("Expense deleted", "info");
      setModalOpen(false);
      setEditingExpense(null);
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Failed to delete expense"), "error");
    },
  });

  const toggleSplitMutation = useMutation({
    mutationFn: async (input: { expenseId: string; splitId: string; settled: boolean }) => {
      const { data, error } = await api.PATCH(
        "/api/v1/trips/{tripId}/expenses/{expenseId}/splits/{splitId}",
        {
          params: { path: { tripId, expenseId: input.expenseId, splitId: input.splitId } },
          body: { settled: input.settled },
        },
      );
      if (error || !data) {
        throw new Error(extractApiError(error, "Failed to update split status"));
      }
      return data.split;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "expenses"] });
      queryClient.invalidateQueries({ queryKey: ["trip", tripId, "expenses", "summary"] });
    },
    onError: (err) => {
      pushToast(extractApiError(err, "Could not update split status"), "error");
    },
  });

  const memberMap = useMemo(() => {
    const map = new Map<string, TripMemberSummary>();
    for (const m of members) map.set(m.userId, m);
    return map;
  }, [members]);

  const stopMap = useMemo(() => {
    const map = new Map<string, Stop>();
    for (const s of stops) map.set(s.id, s);
    return map;
  }, [stops]);

  const bookingMap = useMemo(() => {
    const map = new Map<string, Booking>();
    for (const b of bookings) map.set(b.id, b);
    return map;
  }, [bookings]);

  const expenses = expensesQuery.data ?? [];
  const summary = summaryQuery.data;

  const exactValidation = useMemo(() => {
    const totalCents = parseCents(form.amount) ?? 0;
    let assignedCents = 0;
    for (const m of members) {
      const cents = parseCents(form.exactAmounts[m.userId] ?? "");
      if (cents !== null) assignedCents += cents;
    }
    return {
      totalCents,
      assignedCents,
      remainingCents: totalCents - assignedCents,
    };
  }, [form.amount, form.exactAmounts, members]);

  function openCreateModal() {
    setEditingExpense(null);
    setForm(makeDefaultExpenseForm(tripCurrency, members));
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(exp: Expense) {
    const exactAmounts: Record<string, string> = {};
    for (const m of members) {
      const sp = exp.splits.find((s) => s.userId === m.userId);
      exactAmounts[m.userId] = sp ? (sp.amountCents / 100).toFixed(2) : "";
    }
    const splitUserIds = exp.splits.map((s) => s.userId);

    setEditingExpense(exp);
    setForm({
      title: exp.title,
      amount: (exp.amountCents / 100).toFixed(2),
      currency: exp.currency,
      category: exp.category,
      paidByUserId: exp.paidByUserId,
      incurredOn: exp.incurredOn ? exp.incurredOn.slice(0, 10) : "",
      stopId: exp.stopId ?? "",
      bookingId: exp.bookingId ?? "",
      splitType: exp.splitType,
      participantUserIds: splitUserIds.length > 0 ? splitUserIds : members.map((m) => m.userId),
      exactAmounts,
      notes: exp.notes ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  function toggleParticipant(userId: string) {
    setForm((prev) => {
      const exists = prev.participantUserIds.includes(userId);
      return {
        ...prev,
        participantUserIds: exists
          ? prev.participantUserIds.filter((id) => id !== userId)
          : [...prev.participantUserIds, userId],
      };
    });
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    saveExpenseMutation.mutate({
      expenseId: editingExpense?.id,
      form,
    });
  }

  const budgetCents = summary?.tripBudget.budgetCents ?? trip.trip.budgetCents;
  const spentCents = summary?.tripBudget.spentInTripCurrencyCents ?? 0;
  const remainingCents = summary?.tripBudget.remainingCents ?? null;
  const budgetPct =
    budgetCents && budgetCents > 0
      ? Math.min(100, Math.round((spentCents / budgetCents) * 100))
      : 0;
  const isOverBudget = budgetCents !== null && budgetCents > 0 && spentCents > budgetCents;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">Budget & Expenses</h3>
          <p className="text-xs text-[var(--glass-text-muted)]">
            Track shared costs, category totals, and simplified settlements
          </p>
        </div>
        {canEdit ? (
          <GlassButton size="sm" variant="primary" onClick={openCreateModal}>
            <Plus className="h-3.5 w-3.5" />
            Add Expense
          </GlassButton>
        ) : null}
      </div>

      {/* Trip Budget Glass Card */}
      <div className="glass-surface p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--glass-text-muted)]">
              <Wallet className="h-3.5 w-3.5 text-[var(--glass-accent)]" />
              Trip Budget ({summary?.tripBudget.currency ?? tripCurrency})
            </span>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="text-xl font-semibold tracking-tight">
                {formatMoney(spentCents, summary?.tripBudget.currency ?? tripCurrency)}
              </span>
              {budgetCents !== null && budgetCents > 0 ? (
                <span className="text-xs text-[var(--glass-text-muted)]">
                  of {formatMoney(budgetCents, summary?.tripBudget.currency ?? tripCurrency)}
                </span>
              ) : (
                <span className="text-xs text-[var(--glass-text-subtle)]">No budget cap set</span>
              )}
            </div>
          </div>

          {remainingCents !== null ? (
            <GlassBadge tone={isOverBudget ? "danger" : "success"}>
              {remainingCents >= 0
                ? `${formatMoney(remainingCents, summary?.tripBudget.currency ?? tripCurrency)} remaining`
                : `${formatMoney(Math.abs(remainingCents), summary?.tripBudget.currency ?? tripCurrency)} over budget`}
            </GlassBadge>
          ) : null}
        </div>

        {budgetCents !== null && budgetCents > 0 ? (
          <div className="space-y-1">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isOverBudget
                    ? "bg-rose-400"
                    : budgetPct >= 85
                      ? "bg-amber-400"
                      : "bg-[var(--glass-accent)]"
                }`}
                style={{ width: `${budgetPct}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-[var(--glass-text-subtle)]">
              <span>{budgetPct}% used</span>
              <span>
                {budgetCents > 0 ? `${Math.round((spentCents / budgetCents) * 100)}%` : ""}
              </span>
            </div>
          </div>
        ) : null}

        {/* Totals by currency & category */}
        {summary &&
        (Object.keys(summary.totalsByCurrency).length > 0 ||
          summary.totalsByCategory.length > 0) ? (
          <div className="grid grid-cols-1 gap-3 border-t border-white/12 pt-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--glass-text-subtle)]">
                Totals by Currency
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(summary.totalsByCurrency).map(([cur, cents]) => (
                  <GlassBadge key={cur} tone="neutral">
                    {cur}: {formatMoney(cents, cur)}
                  </GlassBadge>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--glass-text-subtle)]">
                Totals by Category
              </p>
              <div className="flex flex-wrap gap-1.5">
                {summary.totalsByCategory.map((cat) => (
                  <GlassBadge key={`${cat.category}-${cat.currency}`} tone="accent">
                    {EXPENSE_CATEGORY_LABELS[cat.category]}:{" "}
                    {formatMoney(cat.totalCents, cat.currency)}
                  </GlassBadge>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {/* Who Owes Whom */}
      {summary && Object.keys(summary.balancesByCurrency).length > 0 ? (
        <section className="glass-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--glass-accent)]" />
            <h4 className="text-sm font-semibold">Who Owes Whom</h4>
          </div>

          <div className="space-y-4">
            {Object.entries(summary.balancesByCurrency).map(([cur, data]) => (
              <div
                key={cur}
                className="space-y-2.5 border-t border-white/10 pt-3 first:border-t-0 first:pt-0"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--glass-text-muted)]">
                    {cur}
                  </span>
                </div>

                {/* Member net balances */}
                <div className="flex flex-wrap gap-1.5">
                  {data.balances.map((bal) => {
                    const tone =
                      bal.netCents > 0 ? "success" : bal.netCents < 0 ? "danger" : "neutral";
                    const prefix = bal.netCents > 0 ? "+" : "";
                    return (
                      <GlassBadge key={bal.userId} tone={tone}>
                        <span>{bal.name}:</span>
                        <span className="font-semibold">
                          {prefix}
                          {formatMoney(bal.netCents, cur)}
                        </span>
                      </GlassBadge>
                    );
                  })}
                </div>

                {/* Simplified settlement transfers */}
                {data.settlements.length === 0 ? (
                  <p className="text-xs text-[var(--glass-text-subtle)]">
                    All balances settled in {cur}.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {data.settlements.map((s, idx) => (
                      <div
                        key={`${s.fromUserId}-${s.toUserId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-medium">{s.fromName}</span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--glass-accent)]" />
                          <span className="truncate font-medium">{s.toName}</span>
                        </div>
                        <span className="shrink-0 font-semibold text-amber-300">
                          {formatMoney(s.amountCents, cur)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Expense List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--glass-text-subtle)]">
            Expenses ({expenses.length})
          </h4>
        </div>

        {expensesQuery.isLoading ? (
          <div className="glass-card p-6 text-center text-xs text-[var(--glass-text-muted)]">
            Loading expenses...
          </div>
        ) : expensesQuery.isError ? (
          <div className="glass-card border-rose-400/30 p-4 text-xs text-rose-300">
            {extractApiError(expensesQuery.error, "Could not load expenses")}
          </div>
        ) : expenses.length === 0 ? (
          <EmptyState
            icon={<Receipt className="h-5 w-5" />}
            title="No expenses logged"
            description="Record hotels, meals, transit, and shared costs to split balances fairly across your group."
            action={
              canEdit ? (
                <GlassButton size="sm" variant="primary" onClick={openCreateModal}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Expense
                </GlassButton>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-2.5">
            {expenses.map((exp) => {
              const payer = memberMap.get(exp.paidByUserId);
              const linkedStop = exp.stopId ? stopMap.get(exp.stopId) : undefined;
              const linkedBooking = exp.bookingId ? bookingMap.get(exp.bookingId) : undefined;

              return (
                <div key={exp.id} className="glass-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h5 className="truncate text-sm font-semibold">{exp.title}</h5>
                        <GlassBadge tone="accent">
                          {EXPENSE_CATEGORY_LABELS[exp.category]}
                        </GlassBadge>
                        <GlassBadge tone="neutral">{exp.splitType}</GlassBadge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--glass-text-muted)]">
                        <span>Paid by {payer?.name ?? "Member"}</span>
                        {exp.incurredOn ? (
                          <>
                            <span>-</span>
                            <span>{formatDateShort(exp.incurredOn)}</span>
                          </>
                        ) : null}
                        {linkedStop ? (
                          <>
                            <span>-</span>
                            <span>Stop: {linkedStop.name}</span>
                          </>
                        ) : null}
                        {linkedBooking ? (
                          <>
                            <span>-</span>
                            <span>Booking: {linkedBooking.title}</span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-sm font-semibold">
                        {formatMoney(exp.amountCents, exp.currency)}
                      </span>
                      {canEdit ? (
                        <GlassButton
                          size="sm"
                          variant="ghost"
                          onClick={() => openEditModal(exp)}
                          aria-label={`Edit ${exp.title}`}
                          title="Edit expense"
                          className="h-8 w-8 rounded-full p-0"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </GlassButton>
                      ) : null}
                    </div>
                  </div>

                  {exp.notes ? (
                    <p className="text-xs text-[var(--glass-text-muted)]">{exp.notes}</p>
                  ) : null}

                  {/* Interactive split pills */}
                  {exp.splits.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {exp.splits.map((split) => {
                        const splitMember = memberMap.get(split.userId);
                        const label = `${splitMember?.name ?? "Member"}: ${formatMoney(
                          split.amountCents,
                          exp.currency,
                        )}`;

                        if (!canEdit) {
                          return (
                            <GlassBadge key={split.id} tone={split.settled ? "success" : "neutral"}>
                              {split.settled ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : (
                                <Circle className="h-3 w-3" />
                              )}
                              {label}
                            </GlassBadge>
                          );
                        }

                        return (
                          <button
                            key={split.id}
                            type="button"
                            disabled={toggleSplitMutation.isPending}
                            onClick={() =>
                              toggleSplitMutation.mutate({
                                expenseId: exp.id,
                                splitId: split.id,
                                settled: !split.settled,
                              })
                            }
                            title={
                              split.settled ? "Click to mark unsettled" : "Click to mark settled"
                            }
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                              split.settled
                                ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                                : "border-white/15 bg-white/5 text-[var(--glass-text-muted)] hover:bg-white/12"
                            }`}
                          >
                            {split.settled ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            ) : (
                              <Circle className="h-3 w-3 shrink-0" />
                            )}
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Create / Edit Expense Modal */}
      <GlassModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingExpense(null);
        }}
        title={editingExpense ? "Edit Expense" : "Add Expense"}
        subtitle="Split equally, enter exact shares, or log as a personal/unsplit cost."
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
              {formError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="expense-title" className="mb-1 block text-xs font-medium">
                Title
              </label>
              <GlassInput
                id="expense-title"
                required
                placeholder="e.g. Dinner at Omoide Yokocho"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="expense-amount" className="mb-1 block text-xs font-medium">
                Amount
              </label>
              <GlassInput
                id="expense-amount"
                type="number"
                required
                min="0.01"
                step="0.01"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="expense-currency" className="mb-1 block text-xs font-medium">
                Currency
              </label>
              <GlassInput
                id="expense-currency"
                required
                maxLength={3}
                value={form.currency}
                onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))}
              />
            </div>

            <div>
              <label htmlFor="expense-category" className="mb-1 block text-xs font-medium">
                Category
              </label>
              <GlassSelect
                id="expense-category"
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({ ...f, category: e.target.value as ExpenseCategory }))
                }
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div>
              <label htmlFor="expense-payer" className="mb-1 block text-xs font-medium">
                Paid By
              </label>
              <GlassSelect
                id="expense-payer"
                value={form.paidByUserId}
                onChange={(e) => setForm((f) => ({ ...f, paidByUserId: e.target.value }))}
              >
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div>
              <label htmlFor="expense-date" className="mb-1 block text-xs font-medium">
                Date
              </label>
              <GlassInput
                id="expense-date"
                type="date"
                value={form.incurredOn}
                onChange={(e) => setForm((f) => ({ ...f, incurredOn: e.target.value }))}
              />
            </div>

            <div>
              <label htmlFor="expense-stop" className="mb-1 block text-xs font-medium">
                Linked Stop (optional)
              </label>
              <GlassSelect
                id="expense-stop"
                value={form.stopId}
                onChange={(e) => setForm((f) => ({ ...f, stopId: e.target.value }))}
              >
                <option value="">None</option>
                {stops.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </GlassSelect>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="expense-booking" className="mb-1 block text-xs font-medium">
                Linked Booking (optional)
              </label>
              <GlassSelect
                id="expense-booking"
                value={form.bookingId}
                onChange={(e) => setForm((f) => ({ ...f, bookingId: e.target.value }))}
              >
                <option value="">None</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </GlassSelect>
            </div>
          </div>

          {/* Split Type */}
          <div className="space-y-3 rounded-2xl border border-white/12 bg-white/5 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium">Split Method</span>
              <div className="glass-segment">
                {(["equal", "exact", "none"] as SplitType[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, splitType: mode }))}
                    className={`rounded-full px-3 py-1 text-xs font-medium capitalize transition ${
                      form.splitType === mode
                        ? "bg-[var(--glass-bg-active)] text-[var(--glass-text)]"
                        : "text-[var(--glass-text-muted)] hover:text-[var(--glass-text)]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {form.splitType === "equal" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-[var(--glass-text-muted)]">
                  <span>Participants ({form.participantUserIds.length} selected)</span>
                  {form.participantUserIds.length > 0 && (parseCents(form.amount) ?? 0) > 0 ? (
                    <span>
                      ~
                      {formatMoney(
                        Math.round((parseCents(form.amount) ?? 0) / form.participantUserIds.length),
                        form.currency || tripCurrency,
                      )}{" "}
                      each
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {members.map((m) => {
                    const checked = form.participantUserIds.includes(m.userId);
                    return (
                      <label
                        key={m.userId}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(m.userId)}
                          className="h-3.5 w-3.5 accent-sky-400"
                        />
                        <span className="truncate">{m.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {form.splitType === "exact" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--glass-text-muted)]">Exact amounts per member</span>
                  <span
                    className={
                      exactValidation.remainingCents === 0 && exactValidation.totalCents > 0
                        ? "font-medium text-emerald-300"
                        : "font-medium text-amber-300"
                    }
                  >
                    {exactValidation.remainingCents === 0
                      ? "Matches total"
                      : `${formatMoney(
                          exactValidation.remainingCents,
                          form.currency || tripCurrency,
                        )} remaining`}
                  </span>
                </div>
                <div className="space-y-2">
                  {members.map((m) => (
                    <div key={m.userId} className="flex items-center justify-between gap-3">
                      <label
                        htmlFor={`exact-${m.userId}`}
                        className="min-w-0 flex-1 truncate text-xs"
                      >
                        {m.name}
                      </label>
                      <GlassInput
                        id={`exact-${m.userId}`}
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={form.exactAmounts[m.userId] ?? ""}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            exactAmounts: {
                              ...f.exactAmounts,
                              [m.userId]: e.target.value,
                            },
                          }))
                        }
                        className="w-28 py-1.5 text-right text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {form.splitType === "none" ? (
              <p className="text-[11px] text-[var(--glass-text-muted)]">
                Counts toward the trip budget without creating member IOUs.
              </p>
            ) : null}
          </div>

          <div>
            <label htmlFor="expense-notes" className="mb-1 block text-xs font-medium">
              Notes (optional)
            </label>
            <GlassTextarea
              id="expense-notes"
              rows={2}
              placeholder="Receipt note or details..."
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {editingExpense ? (
              <GlassButton
                variant="danger"
                size="sm"
                onClick={() => deleteExpenseMutation.mutate(editingExpense.id)}
                disabled={deleteExpenseMutation.isPending || saveExpenseMutation.isPending}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </GlassButton>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <GlassButton
                variant="ghost"
                onClick={() => setModalOpen(false)}
                disabled={saveExpenseMutation.isPending}
              >
                Cancel
              </GlassButton>
              <GlassButton
                type="submit"
                variant="primary"
                disabled={
                  saveExpenseMutation.isPending ||
                  (form.splitType === "exact" &&
                    (exactValidation.totalCents < 1 || exactValidation.remainingCents !== 0))
                }
              >
                {saveExpenseMutation.isPending
                  ? "Saving..."
                  : editingExpense
                    ? "Save Changes"
                    : "Save Expense"}
              </GlassButton>
            </div>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
