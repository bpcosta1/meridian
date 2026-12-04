FROM oven/bun:1-alpine AS web-builder

WORKDIR /app

COPY package.json bun.lock tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json

RUN bun install --frozen-lockfile

COPY packages/contracts packages/contracts
COPY apps/web apps/web

RUN bun --filter @meridian/web build

FROM oven/bun:1-alpine AS runtime

WORKDIR /app/apps/api

COPY package.json /app/package.json
COPY bun.lock /app/bun.lock
COPY apps/api/package.json /app/apps/api/package.json
COPY apps/web/package.json /app/apps/web/package.json
COPY packages/contracts/package.json /app/packages/contracts/package.json

RUN cd /app && bun install --frozen-lockfile --production

COPY apps/api/src /app/apps/api/src
COPY apps/api/drizzle /app/apps/api/drizzle
COPY packages/contracts/src /app/packages/contracts/src
COPY --from=web-builder /app/apps/web/dist /app/apps/web/dist

ENV NODE_ENV=production \
    DATA_DIR=/app/data \
    UPLOADS_DIR=/app/uploads \
    WEB_DIST_DIR=/app/apps/web/dist

RUN addgroup -S -g 1001 meridian \
    && adduser -S -D -u 1001 -G meridian meridian \
    && mkdir -p /app/data /app/uploads \
    && chown -R meridian:meridian /app

USER meridian

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:3000/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["bun", "src/index.ts"]
