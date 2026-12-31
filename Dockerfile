ARG NODE_VERSION=26.15.1
ARG PNPM_VERSION=12.31.0

FROM node:${NODE_VERSION}-slim AS builder

ARG PNPM_VERSION

ENV NEXT_TELEMETRY_DISABLED=1 \
    SMM_STORE_DATA_AT=/workspace/.data

RUN npm install --global pnpm@${PNPM_VERSION}

WORKDIR /workspace

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json tsup.config.ts .npmrc README.md LICENSE ./
COPY packages ./packages
COPY apps ./apps
COPY scripts ./scripts

RUN mkdir -p /workspace/.data \
    && pnpm install --frozen-lockfile --ignore-scripts \
    && cp apps/webapp/.env.local.example apps/webapp/.env \
    && pnpm run build:npm \
    && npm pack --ignore-scripts --pack-destination /workspace \
    && mv /workspace/smmachine-launcher-*.tgz /workspace/smm.tgz

FROM node:${NODE_VERSION}-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates default-jre-headless git \
    && rm -rf /var/lib/apt/lists/* \
    && git config --system --add safe.directory '*'

COPY --from=builder /workspace/smm.tgz /tmp/smm.tgz

RUN npm install --global /tmp/smm.tgz --ignore-scripts \
    && rm /tmp/smm.tgz

ENV NODE_ENV=production \
    SMM_STORE_DATA_AT=/data

RUN mkdir -p /data

WORKDIR /data
VOLUME ["/data"]

EXPOSE 3000 3001

CMD ["smm", "dashboard", "serve"]
