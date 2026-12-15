# syntax=docker/dockerfile:1
# TheShip API — production image for lab-01 (linux/arm64)
#
# Layout note: apps/api is a thin Express shell around packages/trpc, so the
# runtime only needs the API's *production* dependency tree — not the pnpm
# store, not Next.js, not the Prisma CLI.
#
# Stage 1 (build)  : install + compile the workspace packages
# Stage 2 (bundle) : `pnpm deploy --prod` -> a self-contained, flattened dir
# Stage 3 (runtime): copy only that dir onto a clean base

FROM node:22-slim AS build

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV CI=1
RUN corepack enable

WORKDIR /app

# Manifests only, so dependency layers cache independently of source edits.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json turbo.json ./
COPY packages/utils/package.json    packages/utils/
COPY packages/database/package.json packages/database/
COPY packages/trpc/package.json     packages/trpc/
COPY apps/api/package.json          apps/api/
COPY apps/web/package.json          apps/web/

RUN pnpm install --frozen-lockfile --ignore-scripts \
      --filter "@ai-code-reviewer-trpc/api..."

COPY packages  ./packages
COPY apps/api  ./apps/api

# `prisma generate` parses the schema but never connects, so this placeholder
# only has to be a valid URL.
ENV DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build"

RUN pnpm --filter @ai-code-reviewer-trpc/utils    build \
 && pnpm --filter @ai-code-reviewer-trpc/database build \
 && pnpm --filter @ai-code-reviewer-trpc/trpc     build \
 && pnpm --filter @ai-code-reviewer-trpc/api      build


# ---- Stage 2: flatten to production-only, workspace-symlink-free output ----
FROM build AS bundle

# The root package has a `postinstall` that rebuilds every workspace package.
# We already built them, so skip it instead of paying ~150s twice.
RUN pnpm --filter @ai-code-reviewer-trpc/api deploy --prod --legacy \
      --config.ignore-scripts=true /out

# Prune what the runtime genuinely does not need. Everything removed here was
# verified absent from the compiled output:
#   - prisma CLI + engines + studio + @prisma/dev: we use the `pg` driver adapter
#     (no Rust query engine) and never run migrations from this container
#   - typescript / turbo / esbuild / next / sharp: build-time or web-only
#   - react, react-dom, chart.js: pulled in transitively by the web app's deps,
#     never imported by apps/api or packages/trpc
RUN cd /out && rm -rf \
      node_modules/.pnpm/prisma@* \
      node_modules/.pnpm/@prisma+engines@* \
      node_modules/.pnpm/@prisma+studio-core@* \
      node_modules/.pnpm/@prisma+dev@* \
      node_modules/.pnpm/@electric-sql+* \
      node_modules/.pnpm/typescript@* \
      node_modules/.pnpm/@turbo+* \
      node_modules/.pnpm/@next+* \
      node_modules/.pnpm/next@* \
      node_modules/.pnpm/@img+* \
      node_modules/.pnpm/@esbuild+* \
      node_modules/.pnpm/react@* \
      node_modules/.pnpm/react-dom@* \
      node_modules/.pnpm/chart.js@* \
      node_modules/prisma \
      node_modules/typescript \
      node_modules/turbo \
      2>/dev/null || true


# ---- Stage 3: runtime ----
FROM node:22-slim AS runtime

ENV NODE_ENV=production
ENV PORT=5000
WORKDIR /app

# Only the flattened production bundle crosses the stage boundary.
COPY --from=bundle /out ./

USER node
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]
