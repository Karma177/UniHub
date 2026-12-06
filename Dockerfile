# 1. Stage di build (compilazione TypeScript + bundle Vite Web/PWA)
FROM node:24-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_GOOGLE_CLIENT_ID=""
ARG BACKEND_SERVER_IP="localhost"
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}
ENV BACKEND_SERVER_IP=${BACKEND_SERVER_IP}

RUN npm run build \
  && npx --no-install esbuild server/index.ts --bundle --platform=node --format=esm --packages=external --outfile=dist-server/index.js

# 2. Stage di runtime leggero (pure Node.js 24, senza tsx/devDependencies)
FROM node:24-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV UNIHUB_DB_PATH=/app/data/unihub.db

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server/schema.sql ./server/schema.sql
COPY --from=builder /app/dist-server/index.js ./server/index.js
COPY --from=builder /app/dist ./dist

RUN mkdir -p /app/data

EXPOSE 3001
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3001) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.js"]
