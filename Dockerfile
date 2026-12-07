# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app

FROM base AS deps
COPY --link package.json package-lock.json ./
RUN --mount=type=cache,id=npm,target=/root/.npm \
    npm ci --prefer-offline --no-audit --no-fund --ignore-scripts

FROM base AS build
COPY --link --from=deps /app/node_modules ./node_modules
COPY --link . .
RUN npm run build

FROM base AS prod-deps
COPY --link package.json package-lock.json ./
RUN --mount=type=cache,id=npm,target=/root/.npm \
    npm ci --omit=dev --prefer-offline --no-audit --no-fund --ignore-scripts

FROM base AS production
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app

COPY --link --chown=app:app package.json ./
COPY --link --from=prod-deps --chown=app:app /app/node_modules ./node_modules
COPY --link --from=build --chown=app:app /app/dist ./dist

USER app
EXPOSE 3000
CMD ["node", "dist/main.js"]
