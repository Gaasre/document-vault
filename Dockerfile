# syntax=docker/dockerfile:1
# Document Vault: one image, one process, one /data volume.

ARG BUN_VERSION=1.4.5

# Every workspace manifest, so `bun install` can use the lockfile in each stage.
# The build stages run on the build machine's own platform, so building the arm64
# image never runs Bun under emulation. Only the runtime stage is per platform.
FROM --platform=$BUILDPLATFORM oven/bun:${BUN_VERSION}-slim AS manifests
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/contract/package.json packages/contract/
COPY packages/fixtures/package.json packages/fixtures/
COPY packages/ui/package.json packages/ui/
COPY e2e/package.json e2e/

# Build the web app. The server needs no build: Bun runs its TypeScript directly.
FROM manifests AS web-build
RUN bun install --frozen-lockfile --ignore-scripts
COPY tsconfig.base.json ./
COPY packages/contract packages/contract
COPY packages/ui packages/ui
COPY apps/web apps/web
RUN bun run --filter @document-vault/web build

# The server's production dependencies for the target platform, and nothing else.
# --cpu picks sharp's native package; Bun spells amd64 as x64.
FROM manifests AS server-deps
ARG TARGETARCH
RUN bun install --frozen-lockfile --ignore-scripts --production --filter @document-vault/server \
    --os=linux --cpu="$(if [ "$TARGETARCH" = amd64 ]; then echo x64; else echo "$TARGETARCH"; fi)"

FROM oven/bun:${BUN_VERSION}-slim AS runtime

# Text and previews: Tesseract with English, French, German and Arabic, poppler for PDFs, libheif for HEIC.
# libheif decodes HEIC through a plugin, which is only a recommendation of the library, so it is named here.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    tesseract-ocr tesseract-ocr-eng tesseract-ocr-fra tesseract-ocr-deu tesseract-ocr-ara \
    poppler-utils libheif-examples libheif-plugin-libde265 \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY --from=server-deps /app/node_modules node_modules
COPY --from=server-deps /app/apps/server/node_modules apps/server/node_modules
COPY --from=server-deps /app/packages/contract/node_modules packages/contract/node_modules
COPY package.json ./
COPY packages/contract/package.json packages/contract/
COPY packages/contract/src packages/contract/src
COPY apps/server/package.json apps/server/
COPY apps/server/src apps/server/src
COPY apps/server/migrations apps/server/migrations
COPY --from=web-build /app/apps/web/dist apps/web/dist

RUN mkdir -p /data && chown bun:bun /data
USER bun

ARG VERSION=dev
ENV NODE_ENV=production \
    APP_VERSION=${VERSION} \
    DATA_DIR=/data \
    PORT=8080

VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["bun", "apps/server/src/healthcheck.ts"]
CMD ["bun", "apps/server/src/main.ts"]
