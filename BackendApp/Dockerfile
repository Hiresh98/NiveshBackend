# syntax=docker/dockerfile:1

# ──────────────────────────────────────────────────────────────────────────
# Base: Node 20 on Alpine. openssl is required by the Prisma query engine.
# ──────────────────────────────────────────────────────────────────────────
FROM node:20-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl

# ──────────────────────────────────────────────────────────────────────────
# deps: install ALL dependencies (incl. dev) for building + tooling.
# ──────────────────────────────────────────────────────────────────────────
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ──────────────────────────────────────────────────────────────────────────
# build: generate the Prisma client and compile TypeScript to dist/.
# This stage is also reused as the "migrator" image (it has the Prisma CLI,
# tsx and the schema/seed) to run `prisma db push` + `prisma db seed`.
# ──────────────────────────────────────────────────────────────────────────
FROM deps AS build
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# ──────────────────────────────────────────────────────────────────────────
# prod-deps: production-only node_modules (smaller runtime image).
# ──────────────────────────────────────────────────────────────────────────
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ──────────────────────────────────────────────────────────────────────────
# runner: lean runtime image that serves the compiled API.
# ──────────────────────────────────────────────────────────────────────────
FROM base AS runner
ENV NODE_ENV=production \
    PORT=4000
RUN apk add --no-cache tini

# Production deps, then overlay the generated Prisma client from the builder.
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build /app/node_modules/@prisma/client ./node_modules/@prisma/client
COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma ./prisma
COPY package.json ./

# Run as the built-in non-root `node` user.
USER node

EXPOSE 4000

# tini reaps zombies and forwards signals for graceful shutdown (SIGTERM/SIGINT).
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/server.js"]
