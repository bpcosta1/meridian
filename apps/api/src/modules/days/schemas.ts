import { z } from "@hono/zod-openapi";

export const TripIdParamSchema = z.object({
  tripId: z.string().uuid(),
});

export const DayIdParamSchema = z.object({
  tripId: z.string().uuid(),
  dayId: z.string().uuid(),
});

export const DaySchema = z
  .object({
    id: z.string().uuid(),
    tripId: z.string().uuid(),
    dayIndex: z.number().int().min(0),
    date: z.string().nullable(),
    title: z.string().nullable(),
    notes: z.string().nullable(),
    color: z.string().nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
  })
  .openapi("Day");

export const CreateDayBodySchema = z
  .object({
    date: z.string().trim().max(32).nullable().optional(),
    title: z.string().trim().max(160).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    color: z.string().trim().max(32).nullable().optional(),
    dayIndex: z.number().int().min(0).optional(),
  })
  .openapi("CreateDayBody");

export const UpdateDayBodySchema = z
  .object({
    date: z.string().trim().max(32).nullable().optional(),
    title: z.string().trim().max(160).nullable().optional(),
    notes: z.string().max(4000).nullable().optional(),
    color: z.string().trim().max(32).nullable().optional(),
  })
  .openapi("UpdateDayBody");

export const ReorderDaysBodySchema = z
  .object({
    dayIds: z.array(z.string().uuid()).min(1),
  })
  .openapi("ReorderDaysBody");

export const DayResponseSchema = z
  .object({
    day: DaySchema,
  })
  .openapi("DayResponse");

export const DayListResponseSchema = z
  .object({
    days: z.array(DaySchema),
  })
  .openapi("DayListResponse");

export const DeleteDayResponseSchema = z
  .object({
    ok: z.literal(true),
    movedStopCount: z.number().int().min(0),
  })
  .openapi("DeleteDayResponse");
