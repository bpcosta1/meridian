# Meridian Android Client

Native Android client workspace for Meridian.

## Stack & Conventions

- **Map rendering**: Use MapLibre Android configured with `TextureView` (rather than `SurfaceView`) so translucent overlays compose cleanly without z-order artifacts.
- **UI & shaders**: Compose UI with Android 13+ AGSL Liquid Glass `RuntimeShader` surfaces over the live map canvas.
- **Offline-first sync**: Persist trips, days, stops, bookings, expenses, checklists, and attachments locally and reconcile using `GET /api/v1/trips/{tripId}/sync?since=<serverTime>`, applying `deleted` tombstone IDs cleanly.
- **Auth**: Store Bearer access tokens and 30-day refresh tokens in encrypted storage (`EncryptedSharedPreferences` / Keystore), rotating via `POST /api/v1/auth/refresh` (with `deviceName`).
- **API contracts**: Generate Kotlin models from `packages/contracts/openapi.json` (or `GET /openapi.json`).

See [API & Codegen](../../docs/api.md) and [Architecture](../../docs/architecture.md).
