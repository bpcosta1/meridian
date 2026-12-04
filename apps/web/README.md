# Meridian Web Client

Liquid Glass, map-first React 19 + Vite web workspace for Meridian (`@meridian/web`).

## Stack & Features

- **API contracts**: Typed `openapi-fetch` client bound to `@meridian/contracts` (`packages/contracts/src/api.d.ts`) with automatic single-flight cookie refresh. Run `bun run openapi:export` from the repo root whenever API schemas change.
- **Auth**: Uses `X-Client-Type: web` and `credentials: "include"` so the API manages `HttpOnly` `meridian_access` and `meridian_refresh` cookies automatically.
- **Map & Liquid Glass UI**: Full-bleed MapLibre GL JS canvas (CARTO Dark Matter / OpenFreeMap Liberty) layered with translucent backdrop-blurred Liquid Glass surfaces, SVG refraction defs, and light/dark theme toggle.
- **Workspace Tabs**: Drag-and-drop Itinerary (`@dnd-kit/sortable`), Photon place search, map Drop Pin mode, OSRM routing legs & 2-opt day optimization, encrypted Booking Wallet + Attachments, Split Expenses & simplified settlements, Shared/Personal Checklists, Smart Ingest, Public Share view (`/share/:shareToken`), and Invite acceptance (`/invite/:token`).
- **Realtime**: Subscribes to `/ws/trips/:tripId` for live presence and automatic TanStack Query invalidation.

## Development

```sh
bun run dev:api   # terminal 1 (port 3000)
bun run dev:web   # terminal 2 (port 5173, proxies /api and /ws)
```

In production Docker builds (`Dockerfile`), `apps/web/dist` is compiled and served directly by `@meridian/api` via `WEB_DIST_DIR=/app/apps/web/dist`.

See [API & Codegen](../../docs/api.md) and [Architecture](../../docs/architecture.md).
