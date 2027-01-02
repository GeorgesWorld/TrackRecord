# syntax=docker/dockerfile:1

FROM node:26-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:26-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build
RUN npm run build:migrate

FROM node:26-alpine AS runner
ARG VERSION=dev
ARG REVISION=unknown
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    AUTO_MIGRATE=true \
    COVER_CACHE_DIR=/app/cover-cache

LABEL org.opencontainers.image.title="TrackRecord" \
      org.opencontainers.image.description="Self-hosted music journal" \
      org.opencontainers.image.source="https://github.com/GeorgesWorld/TrackRecord" \
      org.opencontainers.image.url="https://github.com/GeorgesWorld/TrackRecord" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}"

# pg_dump/pg_restore are used for scheduled backups. Version 18 can dump
# older PostgreSQL servers, including the PostgreSQL 16 server in the compose
# example, as well as newer versions.
RUN apk add --no-cache postgresql18-client su-exec

RUN addgroup -S nodejs && adduser -S nextjs -G nodejs \
    && mkdir -p /app/backups /app/cover-cache \
    && chown nextjs:nodejs /app/backups /app/cover-cache

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/drizzle ./drizzle
COPY --from=builder --chown=nextjs:nodejs /app/dist/migrate.mjs ./migrate.mjs
COPY --from=builder --chown=nextjs:nodejs /app/scripts/docker-entrypoint.sh ./scripts/docker-entrypoint.sh
RUN chmod +x /app/scripts/docker-entrypoint.sh

# The entrypoint starts as root only long enough to sync volume ownership with
# PUID/PGID, then drops privileges before migrations and the server start.
EXPOSE 3000
STOPSIGNAL SIGTERM

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

ENTRYPOINT ["/app/scripts/docker-entrypoint.sh"]
CMD ["node", "server.js"]
