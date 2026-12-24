# syntax=docker/dockerfile:1
# Image penuh (bukan standalone): seed dan import butuh src/, Prisma CLI, dan tsx.

FROM node:24-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
# postinstall menjalankan `prisma generate`, jadi schema harus ada lebih dulu.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci && npm cache clean --force

FROM deps AS build
COPY . .
# Tiruan: build tidak menyambung ke database.
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV NEXT_TELEMETRY_DISABLED=1
RUN DATABASE_URL="$DATABASE_URL" npm run build && chown -R node:node .next

FROM build AS run
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm", "start"]
