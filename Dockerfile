FROM node:24.22.3-slim AS installer

ARG DSH_VERSION=0.4.0-alpha.1
WORKDIR /app

# Native dependencies can use node-gyp when a prebuilt binary is unavailable.
RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 make g++ git && \
    rm -rf /var/lib/apt/lists/*
RUN npm install --omit=dev --no-audit --no-fund --save-exact --engine-strict "@deepseek-ai/dsh@${DSH_VERSION}"

FROM node:24.22.3-slim AS runtime

# Harness uses pnpm to install external plugins.
ENV COREPACK_HOME=/opt/corepack
RUN corepack enable && corepack install --global pnpm@11.28.5

RUN apt-get update && \
    apt-get install -y --no-install-recommends git && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app
RUN groupadd -r dsh && useradd -r -g dsh -d /app dsh && \
    mkdir -p /workspace /data && chown dsh:dsh /app /workspace /data

COPY --from=installer /app/package.json /app/package-lock.json ./
COPY --from=installer /app/node_modules ./node_modules
COPY entrypoint.sh docker-patch.yml ./
COPY docker/auth/cordis.patch.yml docker/auth/proxy-auth.mjs ./docker/auth/

EXPOSE 3080

# The protected index can return 401 when the listener is ready.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://' + require('node:os').hostname() + ':3080').catch(() => process.exit(1))"

ENTRYPOINT ["/bin/sh", "/app/entrypoint.sh"]

FROM runtime AS browser
ARG PLAYWRIGHT_MCP_VERSION=0.0.87
RUN apt-get update && \
    apt-get install -y --no-install-recommends chromium fonts-noto-cjk && \
    rm -rf /var/lib/apt/lists/*
RUN npm install --prefix /opt/playwright-mcp --omit=dev --no-audit --no-fund --save-exact "@playwright/mcp@${PLAYWRIGHT_MCP_VERSION}"
COPY docker/browser/cordis.patch.yml /app/docker/browser/cordis.patch.yml
RUN printf '\n' >> /app/docker-patch.yml && cat /app/docker/browser/cordis.patch.yml >> /app/docker-patch.yml

FROM runtime AS standard
