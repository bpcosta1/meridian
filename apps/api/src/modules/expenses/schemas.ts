import { z } from "@hono/zod-openapi";
import { EXPENSE_CATEGORIES, EXPENSE_SPLIT_TYPES } from "../../db/schema";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const ExpenseIdParamSchema = z.object({
  tripId: z.string().uuid(),
  expenseId: z.string().uuid(),
});

export const ExpenseSplitIdParamSchema = z.object({
  tripId: z.string().uuid(),
  expenseId: z.string().uuid(),
  splitId: z.string().uuid(),
});

export const ExpenseSplitSchema = z
  .object({
    id: z.string().uuid(),
    expenseId: z.string().uuid(),
    userId: z.string().uuid(),
    amountCents: z.number().int(),
    settled: z.boolean(),
    settledAt: z.string().nullable(),
  })
  .openapi("ExpenseSplit");

export const ExpenseSchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    paidByUserId: z.string().uuid(),
    stopId: z.string().uuid().nullable(),
    bookingId: z.string().uuid().nullable(),
    title: z.string(),
    category: z.enum(EXPENSE_CATEGORIES),
    amountCents: z.number().int(),
    currency: z.string(),
    incurredOn: z.string().nullable(),
    splitType: z.enum(EXPENSE_SPLIT_TYPES),
    notes: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    splits: z.array(ExpenseSplitSchema),
  })
  .openapi("Expense");

export const ExactSplitInputSchema = z.object({
  userId: z.string().uuid(),
  amountCents: z.number().int().min(0),
});

export const CreateExpenseBodySchema = z
  .object({
    paidByUserId: z.string().uuid().optional(),
    stopId: z.string().uuid().nullable().optional(),
    bookingId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(1).max(200),
    category: z.enum(EXPENSE_CATEGORIES).default("other"),
    amountCents: z.number().int().min(1),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    incurredOn: z.string().trim().max(64).nullable().optional(),
    splitType: z.enum(EXPENSE_SPLIT_TYPES).default("equal"),
    participantUserIds: z.array(z.string().uuid()).optional(),
    splits: z.array(ExactSplitInputSchema).optional(),
    notes: z.string().max(4000).nullable().optional(),
  })
  .openapi("CreateExpenseBody");

export const UpdateExpenseBodySchema = z
  .object({
    paidByUserId: z.string().uuid().optional(),
    stopId: z.string().uuid().nullable().optional(),
    bookingId: z.string().uuid().nullable().optional(),
    title: z.string().trim().min(1).max(200).optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    amountCents: z.number().int().min(1).optional(),
    currency: z.string().trim().length(3).toUpperCase().optional(),
    incurredOn: z.string().trim().max(64).nullable().optional(),
    splitType: z.enum(EXPENSE_SPLIT_TYPES).optional(),
    participantUserIds: z.array(z.string().uuid()).optional(),
    splits: z.array(ExactSplitInputSchema).optional(),
    notes: z.string().max(4000).nullable().optional(),
  })
  .openapi("UpdateExpenseBody");

export const SettleSplitBodySchema = z
  .object({
    settled: z.boolean(),
  })
  .openapi("SettleSplitBody");

export const ExpenseResponseSchema = z
  .object({
    expense: ExpenseSchema,
  })
  .openapi("ExpenseResponse");

export const ExpenseListResponseSchema = z
  .object({
    expenses: z.array(ExpenseSchema),
  })
  .openapi("ExpenseListResponse");

export const ExpenseSplitResponseSchema = z
  .object({
    split: ExpenseSplitSchema,
  })
  .openapi("ExpenseSplitResponse");

export const ExpenseOkResponseSchema = z
  .object({
    ok: z.literal(true),
  })
  .openapi("ExpenseOkResponse");

export const CategoryTotalSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES),
    currency: z.string(),
    totalCents: z.number().int(),
    count: z.number().int(),
  })
  .openapi("CategoryTotal");

export const TripBudgetSummarySchema = z
  .object({
    budgetCents: z.number().int().nullable(),
    currency: z.string(),
    spentInTripCurrencyCents: z.number().int(),
    remainingCents: z.number().int().nullable(),
  })
  .openapi("TripBudgetSummary");

export const MemberBalanceSchema = z
  .object({
    userId: z.string().uuid(),
    name: z.string(),
    paidCents: z.number().int(),
    owedCents: z.number().int(),
    netCents: z.number().int(),
  })
  .openapi("MemberBalance");

export const SettlementTransferSchema = z
  .object({
    fromUserId: z.string().uuid(),
    fromName: z.string(),
    toUserId: z.string().uuid(),
    toName: z.string(),
    amountCents: z.number().int(),
  })
  .openapi("SettlementTransfer");

export const CurrencyBalanceSummarySchema = z
  .object({
    balances: z.array(MemberBalanceSchema),
    settlements: z.array(SettlementTransferSchema),
  })
  .openapi("CurrencyBalanceSummary");

export const ExpenseSummaryResponseSchema = z
  .object({
    totalsByCurrency: z.record(z.string(), z.number().int()),
    totalsByCategory: z.array(CategoryTotalSchema),
    tripBudget: TripBudgetSummarySchema,
    balancesByCurrency: z.record(z.string(), CurrencyBalanceSummarySchema),
  })
  .openapi("ExpenseSummaryResponse");
