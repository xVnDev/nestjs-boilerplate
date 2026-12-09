# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app

FROM base AS deps
COPY --link package.json package-lock.json ./
RUN --mount=type=cache,id=npm,target=/root/.npm \
    npm ci --legacy-peer-deps --prefer-offline --no-audit --no-fund --ignore-scripts

FROM base AS build
COPY --link --from=deps /app/node_modules ./node_modules
COPY --link . .
RUN npm run build

FROM base AS prod-deps
COPY --link package.json package-lock.json ./
RUN --mount=type=cache,id=npm,target=/root/.npm \
    npm ci --omit=dev --legacy-peer-deps --prefer-offline --no-audit --no-fund --ignore-scripts

FROM base AS production
ENV NODE_ENV=production
WORKDIR /app

COPY --link --chown=1000:1000 package.json ./
COPY --link --from=prod-deps --chown=1000:1000 /app/node_modules ./node_modules
COPY --link --from=build --chown=1000:1000 /app/dist ./dist

USER 1000:1000
EXPOSE 3000
CMD ["node", "dist/main.js"]
