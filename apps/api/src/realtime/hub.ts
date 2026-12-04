export interface RealtimeSocket {
  send(data: string): unknown;
}

export interface PresenceUser {
  clientId: string;
  userId: string;
  name: string;
  connectedAt: string;
}

export interface TripRealtimeEvent {
  type: string;
  tripId: string;
  actorId?: string;
  timestamp: string;
  payload: unknown;
}

interface RoomClient {
  clientId: string;
  userId: string;
  name: string;
  connectedAt: string;
  socket: RealtimeSocket;
}

export class RealtimeHub {
  private readonly rooms = new Map<string, Map<string, RoomClient>>();

  join(
    tripId: string,
    clientId: string,
    user: { id: string; name: string },
    socket: RealtimeSocket,
  ): void {
    let room = this.rooms.get(tripId);
    if (!room) {
      room = new Map<string, RoomClient>();
      this.rooms.set(tripId, room);
    }

    const client: RoomClient = {
      clientId,
      userId: user.id,
      name: user.name,
      connectedAt: new Date().toISOString(),
      socket,
    };

    room.set(clientId, client);

    this.safeSend(socket, {
      type: "presence.state",
      tripId,
      timestamp: new Date().toISOString(),
      payload: {
        users: this.getPresence(tripId),
      },
    });

    this.broadcast(
      tripId,
      {
        type: "presence.joined",
        tripId,
        actorId: user.id,
        timestamp: new Date().toISOString(),
        payload: {
          clientId,
          userId: user.id,
          name: user.name,
        },
      },
      clientId,
    );
  }

  leave(tripId: string, clientId: string): void {
    const room = this.rooms.get(tripId);
    if (!room) return;
    const existing = room.get(clientId);
    if (!existing) return;

    room.delete(clientId);
    if (room.size === 0) {
      this.rooms.delete(tripId);
      return;
    }

    this.broadcast(tripId, {
      type: "presence.left",
      tripId,
      actorId: existing.userId,
      timestamp: new Date().toISOString(),
      payload: {
        clientId,
        userId: existing.userId,
        name: existing.name,
      },
    });
  }

  broadcast(
    tripId: string,
    event: Omit<TripRealtimeEvent, "tripId" | "timestamp"> & {
      tripId?: string;
      timestamp?: string;
    },
    excludeClientId?: string,
  ): void {
    const room = this.rooms.get(tripId);
    if (!room || room.size === 0) return;

    const fullEvent: TripRealtimeEvent = {
      type: event.type,
      tripId,
      actorId: event.actorId,
      timestamp: event.timestamp ?? new Date().toISOString(),
      payload: event.payload,
    };

    for (const [id, client] of room.entries()) {
      if (excludeClientId && id === excludeClientId) continue;
      this.safeSend(client.socket, fullEvent);
    }
  }

  getPresence(tripId: string): PresenceUser[] {
    const room = this.rooms.get(tripId);
    if (!room) return [];
    return Array.from(room.values()).map((c) => ({
      clientId: c.clientId,
      userId: c.userId,
      name: c.name,
      connectedAt: c.connectedAt,
    }));
  }

  private safeSend(socket: RealtimeSocket, data: unknown): void {
    try {
      socket.send(JSON.stringify(data));
    } catch {
      // Socket may already be closing; leave() handles cleanup on close.
    }
  }
}
