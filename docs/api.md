# API & Client Codegen

All application endpoints live under `/api/v1`. Health check is at `GET /health`.

## Interactive Reference & OpenAPI Spec

- **Interactive UI (Scalar)**: `GET /docs`
- **OpenAPI 3.1.0 JSON**: `GET /openapi.json`

## Authentication Flows

Meridian supports three credential mechanisms accepted by `requireAuth`:

### 1. Web Client (HttpOnly Cookies)

Send `X-Client-Type: web` (or `?cookies=true`) on `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, and `POST /api/v1/auth/refresh`:

- Sets `meridian_access` (`HttpOnly`, `SameSite=Lax`, `Path=/`, 15-minute TTL).
- Sets `meridian_refresh` (`HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth`, 30-day TTL).
- `POST /api/v1/auth/logout` revokes the refresh token and clears both cookies.

### 2. Mobile / Native Clients (Bearer + Refresh Rotation)

Omit `X-Client-Type: web` and read `accessToken` (15m JWT) and `refreshToken` (30d opaque token) from the JSON response:

- Pass `Authorization: Bearer <accessToken>` on API requests.
- Rotate via `POST /api/v1/auth/refresh` with `{ "refreshToken": "...", "deviceName": "Pixel 9" }`.
- **Reuse detection**: Refresh tokens are single-use. Replaying a previously rotated or revoked refresh token immediately revokes all active refresh tokens for that user (`401 TOKEN_REUSE_DETECTED`).

### 3. Personal API Keys (`mrd_`)

Create scoped automation keys via `POST /api/v1/auth/api-keys`. Keys use the `mrd_` prefix, are stored as SHA-256 hashes, and can be passed directly as `Authorization: Bearer mrd_...`.

## Key Endpoint Groups

- **Auth**: `/api/v1/auth/{register,login,refresh,logout,me,change-password,api-keys}`
- **Trips & Collaboration**: `/api/v1/trips`, `/api/v1/trips/{tripId}/{duplicate,export,share,members,invites}`, `/api/v1/public/trips/{shareToken}`
- **Itinerary**: `/api/v1/trips/{tripId}/days`, `/api/v1/trips/{tripId}/stops` (+ `/reorder`)
- **Wallet & Expenses**: `/api/v1/trips/{tripId}/bookings`, `/api/v1/trips/{tripId}/expenses` (+ `/summary`, `/splits/{splitId}`), `/api/v1/trips/{tripId}/checklists`, `/api/v1/trips/{tripId}/attachments`
- **Offline Sync**: `GET /api/v1/trips/{tripId}/sync?since=...`
- **Geo & Weather**: `/api/v1/geo/{search,reverse,route,weather}`, `POST /api/v1/trips/{tripId}/days/{dayId}/optimize`
- **Smart Ingest**: `POST /api/v1/trips/{tripId}/ingest`

## Client Codegen

### TypeScript (`@meridian/contracts`)

Regenerate `packages/contracts/openapi.json` and `packages/contracts/src/api.d.ts` after editing API routes or Zod schemas:

```sh
bun run openapi:export
```

Web clients import types directly from `@meridian/contracts` (`paths`, `components`).

### Android / Kotlin Multiplatform

Generate Kotlin data classes and Retrofit/Ktor clients directly from the exported OpenAPI 3.1 schema:

```sh
# Example using OpenAPI Generator against packages/contracts/openapi.json
openapi-generator generate \
  -i packages/contracts/openapi.json \
  -g kotlin \
  -o apps/android/generated-api \
  --additional-properties=library=jvm-ktor,serializationLibrary=kotlinx_serialization
```
