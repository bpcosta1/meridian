import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

export interface RealtimePresenceUser {
  clientId: string;
  userId: string;
  name: string;
  connectedAt: string;
}

interface RealtimeFrame {
  type: string;
  tripId?: string;
  actorId?: string;
  payload?: {
    users?: RealtimePresenceUser[];
    clientId?: string;
    userId?: string;
    name?: string;
  };
}

export function useTripRealtime(tripId: string | null, enabled: boolean) {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const [presence, setPresence] = useState<RealtimePresenceUser[]>([]);

  useEffect(() => {
    if (!tripId || !enabled) {
      setConnected(false);
      setPresence([]);
      return;
    }

    let closed = false;
    let ws: WebSocket | null = null;
    let pingTimer: number | null = null;
    let reconnectTimer: number | null = null;
    let retryCount = 0;

    const invalidateTripKey = (subkey?: string) => {
      if (subkey) {
        void queryClient.invalidateQueries({ queryKey: ["trip", tripId, subkey] });
      } else {
        void queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
      }
    };

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const url = `${proto}//${window.location.host}/ws/trips/${tripId}`;
      ws = new WebSocket(url);

      ws.addEventListener("open", () => {
        if (closed) {
          ws?.close();
          return;
        }
        retryCount = 0;
        setConnected(true);
        pingTimer = window.setInterval(() => {
          if (ws?.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 25_000);
      });

      ws.addEventListener("message", (evt) => {
        try {
          const frame = JSON.parse(String(evt.data)) as RealtimeFrame;
          if (frame.type === "presence.state") {
            setPresence(frame.payload?.users ?? []);
            return;
          }
          if (frame.type === "presence.joined" && frame.payload?.clientId && frame.payload.userId) {
            const joined: RealtimePresenceUser = {
              clientId: frame.payload.clientId,
              userId: frame.payload.userId,
              name: frame.payload.name ?? "Traveler",
              connectedAt: new Date().toISOString(),
            };
            setPresence((prev) => [...prev.filter((u) => u.clientId !== joined.clientId), joined]);
            return;
          }
          if (frame.type === "presence.left" && frame.payload?.clientId) {
            setPresence((prev) => prev.filter((u) => u.clientId !== frame.payload?.clientId));
            return;
          }
          if (frame.type === "pong") {
            return;
          }

          if (frame.type.startsWith("trip.")) {
            void queryClient.invalidateQueries({ queryKey: ["trips"] });
            invalidateTripKey("detail");
          } else if (frame.type.startsWith("day.")) {
            invalidateTripKey("days");
            invalidateTripKey("stops");
            invalidateTripKey("detail");
          } else if (frame.type.startsWith("stop.")) {
            invalidateTripKey("stops");
            invalidateTripKey("detail");
          } else if (frame.type.startsWith("booking.")) {
            invalidateTripKey("bookings");
          } else if (frame.type.startsWith("expense.")) {
            invalidateTripKey("expenses");
            invalidateTripKey("expenses-summary");
          } else if (frame.type.startsWith("checklist.")) {
            invalidateTripKey("checklists");
          } else if (frame.type.startsWith("attachment.")) {
            invalidateTripKey("attachments");
          } else if (frame.type.startsWith("member.")) {
            invalidateTripKey("members");
            invalidateTripKey("detail");
            invalidateTripKey("invites");
          }
        } catch {
          // Ignore malformed WS frames.
        }
      });

      ws.addEventListener("close", () => {
        setConnected(false);
        if (pingTimer !== null) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!closed) {
          const delay = Math.min(15_000, 1000 * 2 ** retryCount);
          retryCount += 1;
          reconnectTimer = window.setTimeout(connect, delay);
        }
      });
    };

    connect();

    return () => {
      closed = true;
      setConnected(false);
      setPresence([]);
      if (pingTimer !== null) window.clearInterval(pingTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [tripId, enabled, queryClient]);

  return { connected, presence };
}
