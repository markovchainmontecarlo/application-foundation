FROM node:22-bookworm-slim AS build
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
RUN npx nx build app-web
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/dist/apps/app-web /usr/share/nginx/html
EXPOSE 8080
