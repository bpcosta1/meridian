# Architecture

## Workspace Layout

```text
meridian/
├── apps/
│   ├── api/        # Hono + Zod-OpenAPI server, Drizzle SQLite, RealtimeHub
│   ├── web/        # Web client workspace
│   └── android/    # Native Android client workspace
├── packages/
│   └── contracts/  # Exported OpenAPI 3.1 spec + generated TypeScript types
├── deploy/         # Docker Compose files and Caddy reverse proxy example
└── docs/           # Self-hosting, architecture, and API documentation
```

Within `apps/api/src`, every request receives an `AppDeps` dependency container (`db`, `config`, `storage`, `realtime`, `fetchFn`) so tests run fully in-memory (`:memory:` SQLite, `MemoryStorageDriver`, mocked `fetchFn`) without external network calls.

## Deployment Modes

Meridian supports two runtime profiles via `DEPLOYMENT_MODE`:

| Capability                               | `self-hosted` (default)                    | `hosted`                                            |
| ---------------------------------------- | ------------------------------------------ | --------------------------------------------------- |
| Secrets (`JWT_SECRET`, `ENCRYPTION_KEY`) | Auto-bootstrapped into `DATA_DIR` if unset | Required explicitly on startup                      |
| Trip quota                               | Unlimited                                  | Enforced via `HOSTED_MAX_TRIPS_PER_USER`            |
| Rate limiting                            | Permissive defaults                        | Tighter auth & mutation limits                      |
| Storage driver                           | `local` disk (`UPLOADS_DIR`) or `s3`       | Typically `s3` (`deploy/docker-compose.hosted.yml`) |
| First registered user                    | Automatically promoted to `admin`          | Same (unless admin already exists)                  |

## Encryption at Rest

Sensitive reservation fields (`bookings.confirmationCodeEncrypted`, and encrypted `instance_settings`) are encrypted before SQLite persistence using AES-256-GCM (`apps/api/src/lib/crypto.ts`).

- **Format**: `v1:<base64(12-byte IV)>:<base64(16-byte GCM authTag)>:<base64(ciphertext)>`
- **Key**: 32-byte key supplied as 64 hex characters in `ENCRYPTION_KEY`.
- **Transport boundaries**: Encrypted values are decrypted only for authenticated trip members on HTTP read/export/sync responses and are stripped from WebSocket broadcast payloads.

## Realtime Collaboration (`/ws/trips/:tripId`)

`RealtimeHub` (`apps/api/src/realtime/hub.ts`) maintains per-trip in-memory rooms with connected client presence and broadcasts domain events after database writes succeed.

- **Authorization**: WebSocket upgrades authenticate the user and verify trip membership using the same `requireAuth` / `assertTripRole` rules as HTTP routes.
- **Presence events**: `presence.state`, `presence.joined`, `presence.left`.
- **Mutation events**: `stop.created`, `stop.updated`, `stop.deleted`, `stop.reordered`, `booking.created`, `booking.updated`, `booking.deleted`, plus day, expense, checklist, and attachment events.

## Offline-First Delta Sync

Mobile and PWA clients hydrate and synchronize local SQLite/IndexedDB stores via:

```http
GET /api/v1/trips/{tripId}/sync?since=<ISO-8601>
```

- **Full sync** (omitting `since`): Returns `isFullSync: true`, the `trip`, `members`, all active (`deletedAt IS NULL`) `days`, `stops`, `bookings` (with decrypted `confirmationCode`), `expenses`, `expenseSplits`, shared + caller's personal `checklists`, `checklistItems`, `attachments`, empty `deleted` tombstone arrays, and `serverTime`.
- **Incremental delta sync** (`?since=<previous serverTime>`): Returns `isFullSync: false`, records with `updatedAt >= since`, and `deleted` tombstone UUID arrays (`days`, `stops`, `bookings`, `expenses`, `checklists`, `checklistItems`, `attachments`) where `deletedAt >= since`.
- **Personal checklist isolation**: Private checklists (`isPersonal = true`) are filtered to `ownerId === currentUser.id` in both sync snapshots and standard CRUD endpoints.

## Geo, Routing, Weather, and Smart Ingest

- **Geo (`apps/api/src/modules/geo`)**: Proxies Photon (`/api`, `/reverse`) with 10-minute bounded LRU+TTL caching, OSRM (`/route/v1/{foot|car|bike}`) with automatic Haversine straight-line fallback, Open-Meteo daily forecasts with 30-minute caching, and nearest-neighbor + 2-opt day stop ordering (`POST /api/v1/trips/:tripId/days/:dayId/optimize`).
- **Smart Ingest (`apps/api/src/modules/ingest`)**: Extracts draft stops and bookings deterministically via `heuristic.ts` (Google Maps links, flights, PNR/confirmation codes, hotel check-in/out ranges, prices, bullet lists), or delegates to an optional OpenAI-compatible `/chat/completions` endpoint with automatic heuristic fallback.
