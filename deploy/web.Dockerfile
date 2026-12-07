FROM node:26-bookworm-slim AS build
# The application to build: its directory under apps/ and its project prefix.
ARG APP=app
WORKDIR /workspace
RUN npm install -g npm@12.0.2
COPY package.json package-lock.json ./
COPY apps ./apps
COPY libs ./libs
COPY tools ./tools
RUN npm ci
COPY nx.json tsconfig*.json eslint.config.mjs vitest.config.mts ./
ARG VITE_GOOGLE_ENABLED=false
ENV VITE_GOOGLE_ENABLED=$VITE_GOOGLE_ENABLED
ENV NX_DAEMON=false
RUN npx nx build ${APP}-web
FROM nginxinc/nginx-unprivileged:stable-alpine
ARG APP=app
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/dist/apps/${APP}-web /usr/share/nginx/html
EXPOSE 8080
