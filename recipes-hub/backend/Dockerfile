# Build context is the repo root so the pnpm workspace can be installed.
ARG NODE_IMAGE_TAG=22.24.0-alpine

# Install only backend's production dependencies, keeping devDependencies
# (typescript, tsx, vitest, @types/*) and frontend's deps out of the runtime image.
FROM node:${NODE_IMAGE_TAG} AS deps

WORKDIR /app

# node:18.12.0-alpine's bundled corepack couldn't resolve the bare "pnpm@9" tag; 20.9.0-alpine can.
RUN corepack enable && corepack prepare pnpm@9 --activate

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml .pnpmrc ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

RUN pnpm install --frozen-lockfile --prod --filter backend

FROM node:${NODE_IMAGE_TAG}

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/backend/node_modules ./backend/node_modules
COPY backend ./backend

# Pin the RDS CA bundle so the backend can verify TLS certs instead of disabling validation.
RUN apk add --no-cache curl && \
    curl -fsSL https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem -o backend/rds-ca-bundle.pem && \
    apk del curl

WORKDIR /app/backend

RUN chown -R node:node /app
USER node

EXPOSE 4000

CMD ["node", "dist/index.js"]

