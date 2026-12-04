# Meridian

Open-source, map-first trip planner built for self-hosting and hosted multi-tenant deployments.

Meridian pairs a shared collaborative itinerary and map workspace with an encrypted travel wallet, split expense ledger, packing checklists, offline delta sync, and zero-key geo/routing/weather integrations.

## Why Meridian

Compared to proprietary planners like Wanderlog or early single-user self-hosted tools like TREK:

- **Self-hosted or hosted from one binary** - SQLite WAL + local disk out of the box, or `DEPLOYMENT_MODE=hosted` with strict secret enforcement, trip quotas, and S3-compatible object storage.
- **Map-first itinerary + day optimizer** - Photon geocoding, OSRM walking/driving/cycling routes with Haversine fallback, Open-Meteo daily forecasts, and built-in nearest-neighbor + 2-opt day stop ordering.
- **Smart Ingest** - Paste flight/hotel confirmations, Google Maps links, or bulleted notes to extract structured stops and bookings deterministically (or via an optional OpenAI-compatible LLM).
- **Encrypted travel wallet** - Booking confirmation codes and PNRs are encrypted at rest with AES-256-GCM (`v1:iv:tag:ciphertext`) and never leaked over WebSocket broadcasts.
- **Realtime + offline-first** - Trip-scoped WebSocket rooms (`/ws/trips/:tripId`) plus incremental delta sync (`?since=`) with soft-delete tombstones for mobile and PWA clients.
- **Typed OpenAPI 3.1 contracts** - Generated TypeScript contracts in `@meridian/contracts` and interactive Scalar reference at `/docs`.

## 2-Minute Docker Quickstart

```sh
cp .env.example .env
# Optional in self-hosted mode (auto-bootstrapped into DATA_DIR on first boot),
# or set JWT_SECRET and ENCRYPTION_KEY explicitly:
docker compose -f deploy/docker-compose.yml up -d --build
```

Verify the server is healthy and open `http://localhost:3000` for the Liquid Glass Web UI (`http://localhost:3000/docs` for the API reference):

```sh
curl http://localhost:3000/health
```

## Local Bun Development

Requires [Bun](https://bun.sh) 1.2+.

```sh
bun install
cp .env.example .env
bun run db:seed # Optional demo trip (demo@meridian.local / MeridianDemo123!)
bun run dev:api
```

In a second terminal, start the Vite web client (proxies `/api` and `/ws` to port `3000`):

```sh
bun run dev:web
```

Run checks from the repository root:

```sh
bun run lint
bun run typecheck
bun test
bun run build:web
```

## Native Android Client

Build the Jetpack Compose Android client (`apps/android/app/build/outputs/apk/debug/app-debug.apk`) via Gradle or Docker (`ghcr.io/cirruslabs/android-sdk:36`):

```sh
cd apps/android
./gradlew testDebugUnitTest assembleDebug
```

See the [Android Client README](apps/android/README.md) for emulator and Tailscale setup.

## Monorepo Structure

- `apps/api` - Hono + `@hono/zod-openapi` API server, Drizzle ORM + SQLite migrations, realtime hub, and geo/ingest services
- `apps/web` - Liquid Glass React + MapLibre web client workspace (`@meridian/contracts`)
- `apps/android` - Native Jetpack Compose Android client (MapLibre `TextureView`, AGSL Liquid Glass, Room offline delta sync)
- `packages/contracts` - Exported OpenAPI 3.1 schema and generated TypeScript API types
- `deploy` - Docker Compose profiles (`self-hosted` and `hosted` + MinIO) and Caddy reverse proxy template
- `docs` - Operational and architectural guides

## Documentation

- [Self-Hosting Guide](docs/self-hosting.md)
- [Architecture Overview](docs/architecture.md)
- [API & Client Codegen](docs/api.md)
- [Contributing](CONTRIBUTING.md)

## License

Meridian is licensed under the [AGPL-3.0](LICENSE).
