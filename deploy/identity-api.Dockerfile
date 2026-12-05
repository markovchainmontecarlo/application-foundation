FROM node:22-bookworm-slim AS build
WORKDIR /workspace
RUN npm install -g npm@12.0.2
COPY package.json package-lock.json ./
COPY apps ./apps
COPY libs ./libs
COPY tools ./tools
RUN npm ci
COPY nx.json tsconfig*.json eslint.config.mjs vitest.config.mts ./
ENV NX_DAEMON=false
RUN npx nx run identity-api:prune-lockfile && npm install --package-lock-only --ignore-scripts --prefer-offline --prefix dist/apps/identity-api

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=build /workspace/dist/apps/identity-api/ ./
RUN npm install -g npm@12.0.2 && npm ci --omit=dev && npm cache clean --force
USER node
EXPOSE 8080
CMD ["node","main.js"]
