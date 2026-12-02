FROM node:24-bookworm-slim AS admin
WORKDIR /work/admin
COPY admin/package*.json ./
RUN npm ci
COPY admin/ ./
# .env* is gitignored; ensure production API prefix is always baked into the admin build.
RUN printf '%s\n' \
      "ENV = 'production'" \
      "VITE_BASE_API = /api/admin" \
      "VITE_FILE_API = /api/admin" \
      "VITE_BASE_PATH = https://demo.gin-vue-admin.com" \
      > .env.production
RUN npm run build

FROM golang:1.27.4-bookworm AS builder
WORKDIR /work/backend
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -tags nodynamic -trimpath -o /out/posewear ./cmd/posewear

FROM debian:bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /out/posewear /usr/local/bin/posewear
COPY --from=admin /work/admin/dist /app/admin/dist
COPY src/ /app/src/
COPY backend/config.yaml /app/backend/config.yaml
COPY data/bootstrap/ /app/data/bootstrap/
COPY depth/ /app/depth/
COPY tr_pose.txt tr_portrait.txt /app/
ENV POSEWEAR_ROOT=/app POSEWEAR_DATA=/data POSEWEAR_LISTEN=:8788
EXPOSE 8788
ENTRYPOINT ["posewear"]
CMD ["api"]

FROM nginx:1.28-alpine AS web
COPY --from=admin /work/admin/dist /usr/share/nginx/html/admin
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
