FROM node:22-alpine AS build
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/core/package.json packages/core/
COPY packages/pix/package.json packages/pix/
COPY packages/gateway/package.json packages/gateway/
COPY packages/exchange/package.json packages/exchange/
COPY packages/hub/package.json packages/hub/
COPY packages/onboarding/package.json packages/onboarding/
COPY packages/hosted/package.json packages/hosted/
RUN pnpm install --frozen-lockfile
COPY scripts scripts
COPY packages packages
RUN pnpm --filter @payzu/mcp-hosted build && pnpm --filter @payzu/mcp-hosted --prod deploy /out

FROM node:22-alpine AS runtime
RUN apk add --no-cache dumb-init wget
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out /app
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/index.js"]
