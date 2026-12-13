# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS build

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable

WORKDIR /app

# Install against the lockfile before copying source so layers cache well.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/core/package.json packages/core/package.json
COPY apps/site/package.json apps/site/package.json
COPY apps/studio/package.json apps/studio/package.json
COPY apps/api/package.json apps/api/package.json
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

FROM node:24-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV PORT=8787
ENV HOST=0.0.0.0
ENV FOLD_DATA_DIR=/data/.data
ENV FOLD_WORKSPACES_DIR=/data/workspaces
RUN corepack enable && corepack prepare pnpm@12.25.1 --activate && pnpm --version

WORKDIR /app
COPY --from=build /app /app
RUN mkdir -p /data/.data /data/workspaces

EXPOSE 8787
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["pnpm", "--filter", "@fold/api", "start"]
