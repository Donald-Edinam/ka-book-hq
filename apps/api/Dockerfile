# syntax=docker/dockerfile:1
# Multi-stage Dockerfile for @ka-book/api (Koyeb)
# Build context must be the monorepo root (.), Dockerfile path: apps/api/Dockerfile

FROM oven/bun:1-debian AS base
WORKDIR /app

# Prisma requires OpenSSL and CA certs for TLS connections (e.g. Neon)
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
	&& rm -rf /var/lib/apt/lists/*

FROM base AS builder

# Copy workspace manifests first for layer caching
COPY package.json bun.lock tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

RUN bun install --frozen-lockfile

# Copy shared package and API source
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

# Build shared package, generate Prisma Client, and compile Express API
RUN bun --filter @ka-book/shared build \
	&& bun --filter @ka-book/api db:generate \
	&& bun --filter @ka-book/api build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=8000

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/dist ./apps/api/dist

WORKDIR /app/apps/api
EXPOSE 8000

CMD ["bun", "dist/server.js"]
