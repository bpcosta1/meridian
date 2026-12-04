# Meridian Web Client

Web frontend workspace for Meridian.

## Stack & Conventions

- **API contracts**: Import generated OpenAPI types from `@meridian/contracts` (`packages/contracts/src/api.d.ts`). Run `bun run openapi:export` from the repo root whenever backend routes change.
- **Auth**: Send `X-Client-Type: web` on `/api/v1/auth/login`, `/register`, and `/refresh` so the API manages `HttpOnly` `meridian_access` and `meridian_refresh` cookies automatically with `credentials: "include"`.
- **Styling & Map UI**: Uses Tailwind CSS v4 with SVG refraction / glassmorphism surfaces layered over interactive MapLibre GL JS trip canvases.
- **Realtime**: Subscribe to `/ws/trips/:tripId` for live presence and optimistic itinerary updates.

See [API & Codegen](../../docs/api.md) and [Architecture](../../docs/architecture.md).
