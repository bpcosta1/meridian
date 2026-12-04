# Meridian Android Client

Native Android client for Meridian built with Jetpack Compose, AGSL Liquid Glass shaders, MapLibre Android (`TextureView`), Ktor, and Room offline-first delta sync.

## Features

- **Map-first Liquid Glass UI** - Full-bleed MapLibre GL canvas (`android-sdk-opengl` with `TextureView`) behind optically refracting AGSL `RuntimeShader` overlays on Android 13+ (with smooth blur/edge fallback on Android 8.0-12).
- **Offline-first delta sync** - Persists trips, days, stops, bookings, expenses, splits, checklists, and attachments in Room (`meridian_offline.db`), reconciling incremental updates and soft-delete tombstones via `GET /api/v1/trips/{tripId}/sync?since=`.
- **Self-hosted server support** - Connect to any Tailscale IP, LAN URL, emulator host (`http://10.0.2.2:3000`), or HTTPS domain directly from the Auth or Account screen, with Keystore-backed token storage and automatic refresh rotation.
- **Full trip workspace** - Day scrubber with Open-Meteo weather pill, Photon place search, long-press pin drop with reverse geocoding, 2-opt day route optimizer, OSRM route rendering, realtime WebSocket presence + auto-sync, Travel Wallet with revealable confirmation codes, Shared Budget + Who Owes Whom settlements, Shared & Personal Checklists, and Smart Ingest.

## Building & Testing

Run unit tests and build the debug APK (`apps/android/app/build/outputs/apk/debug/app-debug.apk`):

```sh
cd apps/android
./gradlew testDebugUnitTest assembleDebug
```

Or build cleanly without a local Android SDK using Docker:

```sh
docker run --rm \
  -v "$(pwd)":/build \
  -v meridian-gradle-cache:/root/.gradle \
  -w /build \
  ghcr.io/cirruslabs/android-sdk:36 \
  ./gradlew testDebugUnitTest assembleDebug
```

## Connecting to a Self-Hosted Instance

- **Android Emulator** - Default pre-filled URL is `http://10.0.2.2:3000` (maps to host `localhost:3000`).
- **Physical Phone via Tailscale / LAN** - Enter your server URL on the login screen (e.g. `http://100.67.4.10:3000` or `https://trips.example.com`) and tap **Test** to verify `/api/v1/meta`.

See [API & Codegen](../../docs/api.md) and [Architecture](../../docs/architecture.md).
