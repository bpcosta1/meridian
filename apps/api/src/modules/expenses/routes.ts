import { createRoute } from "@hono/zod-openapi";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import {
  CreateExpenseBodySchema,
  ExpenseIdParamSchema,
  ExpenseListResponseSchema,
  ExpenseOkResponseSchema,
  ExpenseResponseSchema,
  ExpenseSplitIdParamSchema,
  ExpenseSplitResponseSchema,
  ExpenseSummaryResponseSchema,
  SettleSplitBodySchema,
  TripIdParamSchema,
  UpdateExpenseBodySchema,
} from "./schemas";
import {
  createTripExpense,
  deleteTripExpense,
  getTripExpenseSummary,
  listTripExpenses,
  updateExpenseSplitSettled,
  updateTripExpense,
} from "./service";

const listExpensesRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/expenses",
  tags: ["Expenses"],
  summary: "List trip expenses and their splits",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Trip expenses",
      content: { "application/json": { schema: ExpenseListResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const getExpenseSummaryRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/expenses/summary",
  tags: ["Expenses"],
  summary: "Get trip expense totals, budget status, and simplified debt settlements",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Expense summary and balances",
      content: { "application/json": { schema: ExpenseSummaryResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const createExpenseRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/expenses",
  tags: ["Expenses"],
  summary: "Create a shared or personal trip expense",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: CreateExpenseBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Expense created",
      content: { "application/json": { schema: ExpenseResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateExpenseRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/expenses/{expenseId}",
  tags: ["Expenses"],
  summary: "Update a trip expense and optionally recompute splits",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: ExpenseIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: UpdateExpenseBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Expense updated",
      content: { "application/json": { schema: ExpenseResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteExpenseRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}/expenses/{expenseId}",
  tags: ["Expenses"],
  summary: "Soft-delete a trip expense",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: ExpenseIdParamSchema,
  },
  responses: {
    200: {
      description: "Expense deleted",
      content: { "application/json": { schema: ExpenseOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const updateExpenseSplitRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}/expenses/{expenseId}/splits/{splitId}",
  tags: ["Expenses"],
  summary: "Mark an expense split as settled or unsettled",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: ExpenseSplitIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: SettleSplitBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Split settlement updated",
      content: { "application/json": { schema: ExpenseSplitResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createExpensesRouter() {
  const router = createRouter();

  router.openapi(listExpensesRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");
    const items = await listTripExpenses(deps, tripId);
    return c.json({ expenses: items }, 200);
  });

  router.openapi(getExpenseSummaryRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");
    const summary = await getTripExpenseSummary(deps, tripId);
    return c.json(summary, 200);
  });

  router.openapi(createExpenseRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");
    const expense = await createTripExpense(deps, tripId, user.id, body);
    return c.json({ expense }, 201);
  });

  router.openapi(updateExpenseRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, expenseId } = c.req.valid("param");
    const body = c.req.valid("json");
    const expense = await updateTripExpense(deps, tripId, expenseId, user.id, body);
    return c.json({ expense }, 200);
  });

  router.openapi(deleteExpenseRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, expenseId } = c.req.valid("param");
    await deleteTripExpense(deps, tripId, expenseId, user.id);
    return c.json({ ok: true as const }, 200);
  });

  router.openapi(updateExpenseSplitRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId, expenseId, splitId } = c.req.valid("param");
    const body = c.req.valid("json");
    const split = await updateExpenseSplitSettled(
      deps,
      tripId,
      expenseId,
      splitId,
      user.id,
      body.settled,
    );
    return c.json({ split }, 200);
  });

  return router;
}
