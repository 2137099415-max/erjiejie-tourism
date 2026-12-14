# ---- Build stage ----
FROM node:20-alpine AS build
WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- Runtime stage ----
FROM nginx:1.27-alpine
ARG BACKEND_UPSTREAM=http://travelguide-backend:8787
ENV BACKEND_UPSTREAM=${BACKEND_UPSTREAM}

# 用环境变量替换 nginx 模板里的后端地址
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /build/dist /usr/share/nginx/html

EXPOSE 80
