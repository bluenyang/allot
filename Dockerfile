# Production image: ghcr.io/bluenyang/allot
# One Node process serves the built front end and the API, and applies migrations on start.
# The database is external (DATABASE_URL). See docker/compose.yaml.

FROM node:26.13.0-alpine AS builder
RUN npm install -g pnpm@12.18.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/core/package.json ./packages/core/
COPY apps/web/package.json ./apps/web/
COPY apps/api/package.json ./apps/api/
COPY scripts ./scripts
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm build:server

FROM node:26.13.0-alpine AS deps
RUN npm install -g pnpm@12.18.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/core/package.json ./packages/core/
COPY apps/web/package.json ./apps/web/
COPY apps/api/package.json ./apps/api/
# the api's production dependencies only (core is bundled into dist-server, the web app is built into dist)
RUN pnpm --filter @allot/api deploy --prod --ignore-scripts /out

FROM node:26.13.0-alpine
ENV NODE_ENV=production \
    TZ=Asia/Seoul \
    API_PORT=3000 \
    STATIC_DIR=/app/dist
WORKDIR /app
COPY --from=deps /out/node_modules ./node_modules
COPY --from=builder /app/apps/web/dist ./dist
COPY --from=builder /app/apps/api/dist-server ./dist-server
COPY apps/api/drizzle ./drizzle
# the skills download (spec 017 S-4): apps/api/src/skills.ts makes one ZIP per folder
COPY skills ./skills
COPY package.json ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null || exit 1
CMD ["node", "dist-server/index.mjs"]
