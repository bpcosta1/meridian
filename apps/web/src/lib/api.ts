import type { paths } from "@meridian/contracts";
import createClient, { type Middleware } from "openapi-fetch";

let refreshPromise: Promise<boolean> | null = null;
const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized() {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export async function refreshWebSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch("/api/v1/auth/refresh?cookies=true", {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Client-Type": "web",
          },
          body: "{}",
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
}

const SKIP_REFRESH_PATHS = new Set([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
  "/api/v1/meta",
]);

const clonedRequests = new Map<string, Request>();

const webAuthMiddleware: Middleware = {
  async onRequest({ request, id, schemaPath }) {
    const headers = new Headers(request.headers);
    headers.set("X-Client-Type", "web");
    const nextRequest = new Request(request, {
      headers,
      credentials: "include",
    });
    if (!SKIP_REFRESH_PATHS.has(schemaPath)) {
      clonedRequests.set(id, nextRequest.clone());
    }
    return nextRequest;
  },
  async onResponse({ response, id, schemaPath }) {
    const savedRequest = clonedRequests.get(id);
    clonedRequests.delete(id);

    if (response.status !== 401 || SKIP_REFRESH_PATHS.has(schemaPath) || !savedRequest) {
      return response;
    }

    const refreshed = await refreshWebSession();
    if (!refreshed) {
      notifyUnauthorized();
      return response;
    }

    return fetch(savedRequest);
  },
  onError({ id }) {
    clonedRequests.delete(id);
  },
};

export const api = createClient<paths>({
  baseUrl: "",
  credentials: "include",
});

api.use(webAuthMiddleware);

export function extractApiError(error: unknown, fallback = "Something went wrong"): string {
  if (!error) return fallback;
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null) {
    const rec = error as { error?: { message?: string }; message?: string };
    if (rec.error?.message) return rec.error.message;
    if (rec.message) return rec.message;
  }
  return fallback;
}

export async function uploadTripAttachment(input: {
  tripId: string;
  file: File;
  entityType: "trip" | "stop" | "booking" | "expense";
  entityId: string;
}) {
  const form = new FormData();
  form.set("file", input.file);
  form.set("entityType", input.entityType);
  form.set("entityId", input.entityId);

  const send = () =>
    fetch(`/api/v1/trips/${input.tripId}/attachments`, {
      method: "POST",
      credentials: "include",
      headers: { "X-Client-Type": "web" },
      body: form,
    });

  let res = await send();
  if (res.status === 401) {
    const refreshed = await refreshWebSession();
    if (refreshed) {
      res = await send();
    } else {
      notifyUnauthorized();
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => null);
    throw new Error(extractApiError(errBody, `Upload failed (${res.status})`));
  }

  return res.json();
}

export function downloadAttachmentUrl(tripId: string, attachmentId: string): string {
  return `/api/v1/trips/${tripId}/attachments/${attachmentId}/download`;
}

export function exportTripUrl(tripId: string, format: "json" | "ics" | "gpx"): string {
  return `/api/v1/trips/${tripId}/export?format=${format}`;
}
