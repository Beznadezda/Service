# Build stage — собираем статику Vite
FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
# --ignore-scripts: пропускаем husky "prepare" (в контейнере git-хуки не нужны).
# Платформенный бинарь esbuild ставится как обычная зависимость и работает.
RUN npm ci --ignore-scripts

COPY . .

# VITE_BASE_URL «зашивается» в сборку (Vite — переменные времени сборки).
# Пробрасывается из docker-compose (build.args) / workflow.
ARG VITE_BASE_URL
ENV VITE_BASE_URL=$VITE_BASE_URL
RUN npm run build

# Serve stage — раздаём собранную статику через nginx
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
