import { BOOKING_TYPES, STOP_CATEGORIES } from "../../db/schema";
import type { AppDeps } from "../../lib/openapi";
import { extractHeuristically } from "./heuristic";
import { type DraftBooking, type DraftStop, ExtractPayloadSchema } from "./schemas";

const LLM_TIMEOUT_MS = 15_000;
const DEFAULT_LLM_BASE_URL = "https://api.openai.com/v1";

const VALID_STOP_CATEGORIES = new Set<string>(STOP_CATEGORIES);
const VALID_BOOKING_TYPES = new Set<string>(BOOKING_TYPES);

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced?.[1] ? fenced[1].trim() : trimmed;
}

function normalizeLlmPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") {
    return raw;
  }
  const obj = raw as { stops?: unknown[]; bookings?: unknown[] };
  const stops = Array.isArray(obj.stops)
    ? obj.stops.map((item) => {
        if (!item || typeof item !== "object") return item;
        const s = item as Record<string, unknown>;
        const category =
          typeof s.category === "string" && VALID_STOP_CATEGORIES.has(s.category)
            ? s.category
            : "other";
        return { ...s, category };
      })
    : [];

  const bookings = Array.isArray(obj.bookings)
    ? obj.bookings.map((item) => {
        if (!item || typeof item !== "object") return item;
        const b = item as Record<string, unknown>;
        const type =
          typeof b.type === "string" && VALID_BOOKING_TYPES.has(b.type) ? b.type : "other";
        return { ...b, type };
      })
    : [];

  return { stops, bookings };
}

export async function extractContent(
  deps: AppDeps,
  text: string,
): Promise<{
  source: "heuristic" | "llm";
  stops: DraftStop[];
  bookings: DraftBooking[];
}> {
  if (!deps.config.LLM_API_KEY && !deps.config.LLM_API_URL) {
    return extractHeuristically(text);
  }

  const baseUrl = (deps.config.LLM_API_URL || DEFAULT_LLM_BASE_URL).replace(/\/$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (deps.config.LLM_API_KEY) {
    headers.Authorization = `Bearer ${deps.config.LLM_API_KEY}`;
  }

  try {
    const response = await deps.fetchFn(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: AbortSignal.timeout(LLM_TIMEOUT_MS),
      headers,
      body: JSON.stringify({
        model: deps.config.LLM_MODEL,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Extract travel stops and bookings as JSON with keys 'stops' and 'bookings'. Stop categories: sight, food, cafe, stay, transit, activity, shopping, nightlife, other. Booking types: flight, hotel, train, car, restaurant, ticket, other.",
          },
          {
            role: "user",
            content: text,
          },
        ],
      }),
    });

    if (!response.ok) {
      return extractHeuristically(text);
    }

    const completion = (await response.json()) as ChatCompletionResponse;
    const rawContent = completion.choices?.[0]?.message?.content;
    if (typeof rawContent !== "string" || !rawContent.trim()) {
      return extractHeuristically(text);
    }

    const parsedJson: unknown = JSON.parse(stripJsonCodeFence(rawContent));
    const parsed = ExtractPayloadSchema.parse(normalizeLlmPayload(parsedJson));
    return {
      source: "llm",
      stops: parsed.stops,
      bookings: parsed.bookings,
    };
  } catch {
    return extractHeuristically(text);
  }
}
