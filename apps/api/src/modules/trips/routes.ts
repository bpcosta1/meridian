import { createRoute, z } from "@hono/zod-openapi";
import { authSecurity, createRouter, defaultErrorResponses } from "../../lib/openapi";
import { requireAuth, requireTripRole } from "../../middleware/auth";
import { buildGpxExport, buildIcsExport, sanitizeExportFilename } from "./export";
import {
  DuplicateTripBodySchema,
  ExportTripQuerySchema,
  PublicTripResponseSchema,
  ShareTokenParamSchema,
  ShareTripBodySchema,
  TripCreateBodySchema,
  TripDetailResponseSchema,
  TripIdParamSchema,
  TripJsonExportResponseSchema,
  TripListResponseSchema,
  TripPatchBodySchema,
  TripResponseSchema,
  TripsListQuerySchema,
  TripsOkResponseSchema,
} from "./schemas";
import {
  createTrip,
  deleteTrip,
  duplicateTrip,
  getPublicTripByShareToken,
  getTripDetail,
  listUserTrips,
  loadTripExportData,
  updateTrip,
  updateTripSharing,
} from "./service";

const listTripsRoute = createRoute({
  method: "get",
  path: "/api/v1/trips",
  tags: ["Trips"],
  summary: "List authenticated user's trips",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    query: TripsListQuerySchema,
  },
  responses: {
    200: {
      description: "Trips list with member role and item counts",
      content: { "application/json": { schema: TripListResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
  },
});

const createTripRoute = createRoute({
  method: "post",
  path: "/api/v1/trips",
  tags: ["Trips"],
  summary: "Create a new trip and auto-generate days when start/end dates are provided",
  security: authSecurity,
  middleware: [requireAuth],
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: TripCreateBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Trip created",
      content: { "application/json": { schema: TripResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
  },
});

const getTripRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}",
  tags: ["Trips"],
  summary: "Get trip details, entity counts, and member list",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Trip detail",
      content: { "application/json": { schema: TripDetailResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const patchTripRoute = createRoute({
  method: "patch",
  path: "/api/v1/trips/{tripId}",
  tags: ["Trips"],
  summary: "Update trip fields or archive status",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("editor")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: TripPatchBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated trip",
      content: { "application/json": { schema: TripResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const deleteTripRoute = createRoute({
  method: "delete",
  path: "/api/v1/trips/{tripId}",
  tags: ["Trips"],
  summary: "Hard-delete a trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("owner")],
  request: {
    params: TripIdParamSchema,
  },
  responses: {
    200: {
      description: "Trip deleted",
      content: { "application/json": { schema: TripsOkResponseSchema } },
    },
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const duplicateTripRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/duplicate",
  tags: ["Trips"],
  summary: "Clone a trip's days, stops, and shared checklists into a new private trip",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: false,
      content: { "application/json": { schema: DuplicateTripBodySchema } },
    },
  },
  responses: {
    201: {
      description: "Duplicated trip",
      content: { "application/json": { schema: TripResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const shareTripRoute = createRoute({
  method: "post",
  path: "/api/v1/trips/{tripId}/share",
  tags: ["Trips"],
  summary: "Update trip visibility and share token",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("owner")],
  request: {
    params: TripIdParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: ShareTripBodySchema } },
    },
  },
  responses: {
    200: {
      description: "Updated sharing configuration",
      content: { "application/json": { schema: TripResponseSchema } },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

const getPublicTripRoute = createRoute({
  method: "get",
  path: "/api/v1/public/trips/{shareToken}",
  tags: ["Trips"],
  summary: "Read a publicly shared trip by share token",
  request: {
    params: ShareTokenParamSchema,
  },
  responses: {
    200: {
      description: "Read-only public trip view",
      content: { "application/json": { schema: PublicTripResponseSchema } },
    },
    404: defaultErrorResponses[404],
  },
});

const exportTripRoute = createRoute({
  method: "get",
  path: "/api/v1/trips/{tripId}/export",
  tags: ["Trips"],
  summary: "Export a trip as JSON, ICS calendar, or GPX track",
  security: authSecurity,
  middleware: [requireAuth, requireTripRole("viewer")],
  request: {
    params: TripIdParamSchema,
    query: ExportTripQuerySchema,
  },
  responses: {
    200: {
      description: "Trip export payload",
      content: {
        "application/json": { schema: TripJsonExportResponseSchema },
        "text/calendar": { schema: z.string() },
        "application/gpx+xml": { schema: z.string() },
      },
    },
    400: defaultErrorResponses[400],
    401: defaultErrorResponses[401],
    403: defaultErrorResponses[403],
    404: defaultErrorResponses[404],
  },
});

export function createTripsRouter() {
  const router = createRouter();

  router.openapi(listTripsRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const query = c.req.valid("query");
    const items = await listUserTrips(deps, user.id, query);
    return c.json({ trips: items }, 200);
  });

  router.openapi(createTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const body = c.req.valid("json");
    const trip = await createTrip(deps, user, body);
    return c.json({ trip }, 201);
  });

  router.openapi(getTripRoute, async (c) => {
    const deps = c.get("deps");
    const { tripId } = c.req.valid("param");
    const detail = await getTripDetail(deps, tripId);
    return c.json(detail, 200);
  });

  router.openapi(patchTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");
    const trip = await updateTrip(deps, tripId, user.id, body);
    return c.json({ trip }, 200);
  });

  router.openapi(deleteTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    await deleteTrip(deps, tripId, user.id);
    return c.json({ ok: true as const }, 200);
  });

  router.openapi(duplicateTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    let body: { title?: string } = {};
    try {
      body = c.req.valid("json") ?? {};
    } catch {
      body = {};
    }
    const trip = await duplicateTrip(deps, tripId, user, body.title);
    return c.json({ trip }, 201);
  });

  router.openapi(shareTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const body = c.req.valid("json");
    const trip = await updateTripSharing(deps, tripId, user.id, body);
    return c.json({ trip }, 200);
  });

  router.openapi(getPublicTripRoute, async (c) => {
    const deps = c.get("deps");
    const { shareToken } = c.req.valid("param");
    const result = await getPublicTripByShareToken(deps, shareToken);
    return c.json(result, 200);
  });

  router.openapi(exportTripRoute, async (c) => {
    const deps = c.get("deps");
    const user = c.get("user")!;
    const { tripId } = c.req.valid("param");
    const { format } = c.req.valid("query");
    const data = await loadTripExportData(deps, tripId, user.id);

    if (format === "ics") {
      const ics = buildIcsExport({
        trip: data.trip,
        days: data.rawDays,
        stops: data.rawStops,
        bookings: data.bookings,
      });
      const filename = sanitizeExportFilename(data.trip.title, "ics");
      return new Response(ics, {
        status: 200,
        headers: {
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    if (format === "gpx") {
      const gpx = buildGpxExport({
        trip: data.trip,
        days: data.rawDays,
        stops: data.rawStops,
      });
      const filename = sanitizeExportFilename(data.trip.title, "gpx");
      return new Response(gpx, {
        status: 200,
        headers: {
          "Content-Type": "application/gpx+xml; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    return c.json(
      {
        exportedAt: new Date().toISOString(),
        trip: data.trip,
        days: data.days.map(({ deletedAt: _deleted, ...rest }) => rest),
        stops: data.stops.map(({ deletedAt: _deleted, ...rest }) => rest),
        bookings: data.bookings,
        expenses: data.expenses,
        expenseSplits: data.expenseSplits,
        checklists: data.checklists,
        checklistItems: data.checklistItems,
      },
      200,
    );
  });

  return router;
}
