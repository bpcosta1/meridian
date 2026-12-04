FROM oven/bun:1-alpine AS runtime

WORKDIR /app/apps/api

COPY package.json /app/package.json
COPY bun.lock /app/bun.lock
COPY apps/api/package.json /app/apps/api/package.json
COPY packages/contracts/package.json /app/packages/contracts/package.json

RUN cd /app && bun install --frozen-lockfile --production

COPY apps/api/src /app/apps/api/src
COPY apps/api/drizzle /app/apps/api/drizzle
COPY packages/contracts/src /app/packages/contracts/src

ENV NODE_ENV=production \
    DATA_DIR=/app/data \
    UPLOADS_DIR=/app/uploads

RUN addgroup -S -g 1001 meridian \
    && adduser -S -D -u 1001 -G meridian meridian \
    && mkdir -p /app/data /app/uploads \
    && chown -R meridian:meridian /app

USER meridian

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD bun -e "fetch('http://127.0.0.1:3000/health').then((r)=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["bun", "src/index.ts"]
