FROM node:26-bookworm-slim AS build
# The application to package: its directory under apps/ and its project prefix.
ARG APP=app
ENV APP=$APP
WORKDIR /workspace
RUN npm install -g npm@12.0.2
COPY package.json package-lock.json ./
COPY apps ./apps
COPY libs ./libs
COPY tools ./tools
RUN npm ci
COPY nx.json tsconfig*.json eslint.config.mjs vitest.config.mts ./
ENV NX_DAEMON=false
RUN npm run package:api

FROM node:26-bookworm-slim AS runtime
ARG APP=app
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY --from=build /workspace/dist/apps/${APP}-api/ ./
RUN npm install -g npm@12.0.2 && npm ci --omit=dev && npm cache clean --force
USER node
EXPOSE 8080
CMD ["node","main.js"]
