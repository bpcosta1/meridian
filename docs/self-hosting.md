# Self-Hosting Guide

Meridian runs as a single container with SQLite WAL persistence and zero required external API keys.

## Docker Compose Quickstart

```sh
cp .env.example .env
docker compose -f deploy/docker-compose.yml up -d --build
```

The container runs as non-root UID `1001` (`meridian`) with a read-only root filesystem, `cap_drop: [ALL]`, and `no-new-privileges:true`.

In `self-hosted` mode, if `JWT_SECRET` and `ENCRYPTION_KEY` are omitted, Meridian automatically generates and persists `.jwt_secret` and `.encryption_key` (`0600`) inside `DATA_DIR` on first boot. For reproducible backups, setting them explicitly in `.env` is recommended:

```sh
openssl rand -hex 32 # use separate values for JWT_SECRET and ENCRYPTION_KEY
```

For multi-tenant hosted deployments backed by S3/MinIO object storage, see `deploy/docker-compose.hosted.yml`.

## Environment Variables

| Variable                    | Default                                       | Description                                                |
| --------------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| `PORT`                      | `3000`                                        | HTTP listen port                                           |
| `HOST`                      | `0.0.0.0`                                     | Bind address                                               |
| `NODE_ENV`                  | `development` (`production` in Docker)        | Runtime mode (`development`, `test`, `production`)         |
| `DEPLOYMENT_MODE`           | `self-hosted`                                 | `self-hosted` or `hosted`                                  |
| `APP_URL`                   | `http://localhost:3000`                       | Public base URL (enables `Secure` cookies when `https://`) |
| `ALLOWED_ORIGINS`           | `http://localhost:3000,http://localhost:5173` | Comma-separated CORS origins (or `*`)                      |
| `DATA_DIR`                  | `./data` (`/app/data` in Docker)              | Directory for SQLite DB and bootstrapped secrets           |
| `UPLOADS_DIR`               | `./uploads` (`/app/uploads` in Docker)        | Local attachment storage directory                         |
| `DATABASE_PATH`             | `$DATA_DIR/meridian.db`                       | Override SQLite database path (or `:memory:` in tests)     |
| `JWT_SECRET`                | Auto-generated in self-hosted                 | Signing key, minimum 32 chars (required in `hosted`)       |
| `ENCRYPTION_KEY`            | Auto-generated in self-hosted                 | 64-char hex AES-256 key (required in `hosted`)             |
| `ALLOW_REGISTRATION`        | `true`                                        | Allow new user sign-ups (can be toggled in admin settings) |
| `RATE_LIMIT_ENABLED`        | `true`                                        | Enable built-in route rate limiting                        |
| `HOSTED_MAX_TRIPS_PER_USER` | `50`                                          | Maximum owned trips per user in `hosted` mode              |
| `STORAGE_DRIVER`            | `local`                                       | Attachment backend: `local` or `s3`                        |
| `MAX_UPLOAD_MB`             | `15`                                          | Max upload size in MiB (up to `250`)                       |
| `S3_BUCKET`                 | -                                             | S3 bucket name (required when `STORAGE_DRIVER=s3`)         |
| `S3_ENDPOINT`               | -                                             | Custom S3-compatible endpoint (e.g. `http://minio:9000`)   |
| `S3_REGION`                 | -                                             | S3 region (e.g. `us-east-1`)                               |
| `S3_ACCESS_KEY_ID`          | -                                             | S3 access key ID                                           |
| `S3_SECRET_ACCESS_KEY`      | -                                             | S3 secret access key                                       |
| `PHOTON_BASE_URL`           | `https://photon.komoot.io`                    | Photon geocoder base URL                                   |
| `OSRM_BASE_URL`             | `https://router.project-osrm.org`             | OSRM routing service base URL                              |
| `OPEN_METEO_BASE_URL`       | `https://api.open-meteo.com`                  | Open-Meteo forecast API base URL                           |
| `LLM_API_URL`               | -                                             | Optional OpenAI-compatible base URL for Smart Ingest       |
| `LLM_API_KEY`               | -                                             | Optional bearer key for Smart Ingest LLM endpoint          |
| `LLM_MODEL`                 | `gpt-4o-mini`                                 | Model ID sent to `/chat/completions`                       |

## Reverse Proxy & WebSockets

Put Meridian behind HTTPS in production so `meridian_access` / `meridian_refresh` cookies and bearer tokens are protected in transit.

### Caddy

`deploy/Caddyfile.example` configures automatic TLS and WebSocket forwarding:

```caddyfile
{$APP_DOMAIN} {
  encode zstd gzip
  reverse_proxy meridian:3000 {
    header_up Host {host}
    header_up X-Real-IP {remote_host}
    header_up X-Forwarded-For {remote_host}
    header_up X-Forwarded-Proto {scheme}
  }
}
```

### Nginx

Ensure `Upgrade` and `Connection` headers are forwarded for `/ws/` realtime connections:

```nginx
server {
  listen 443 ssl http2;
  server_name travel.example.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 3600s;
  }
}
```

## Backup & Restore

Meridian uses SQLite in WAL mode (`meridian.db`, `meridian.db-wal`, `meridian.db-shm`). Always back up the database consistently alongside `/app/uploads` (and `.jwt_secret` / `.encryption_key` if auto-bootstrapped).

### Consistent Online Backup

```sh
# 1. Create a consistent SQLite snapshot using sqlite3 .backup inside a backup directory
mkdir -p ./backups/$(date +%F)
docker compose -f deploy/docker-compose.yml exec -T meridian \
  bun -e "import { Database } from 'bun:sqlite'; const db = new Database('/app/data/meridian.db'); db.exec(\"VACUUM INTO '/tmp/meridian-backup.db'\");"
docker compose -f deploy/docker-compose.yml cp meridian:/tmp/meridian-backup.db ./backups/$(date +%F)/meridian.db

# 2. Copy secrets and local uploads
docker run --rm -v meridian_meridian_data:/data -v $(pwd)/backups/$(date +%F):/out alpine \
  sh -c "cp -a /data/.jwt_secret /data/.encryption_key /out/ 2>/dev/null || true"
docker run --rm -v meridian_meridian_uploads:/uploads -v $(pwd)/backups/$(date +%F):/out alpine \
  tar czf /out/uploads.tar.gz -C /uploads .
```

### Restore

```sh
docker compose -f deploy/docker-compose.yml down
docker run --rm -v meridian_meridian_data:/data -v $(pwd)/backups/YYYY-MM-DD:/in alpine \
  sh -c "rm -f /data/meridian.db-wal /data/meridian.db-shm && cp /in/meridian.db /data/meridian.db && cp -a /in/.jwt_secret /in/.encryption_key /data/ 2>/dev/null || true && chown -R 1001:1001 /data"
docker run --rm -v meridian_meridian_uploads:/uploads -v $(pwd)/backups/YYYY-MM-DD:/in alpine \
  sh -c "tar xzf /in/uploads.tar.gz -C /uploads && chown -R 1001:1001 /uploads"
docker compose -f deploy/docker-compose.yml up -d
```

## Upgrading

```sh
git pull
docker compose -f deploy/docker-compose.yml up -d --build
```

Drizzle migrations in `apps/api/drizzle` run cleanly on startup against the persistent SQLite database.
