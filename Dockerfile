# Multi-stage Dockerfile for Apollo AI / APOLLO
FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache dumb-init

# Install dependencies
FROM base AS deps
COPY package*.json ./
RUN npm ci --omit=dev

# Development stage
FROM base AS dev
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 4242 5173
CMD ["dumb-init", "npm", "run", "dev"]

# Build stage
FROM deps AS builder
COPY . .
RUN npm run build

# Production stage
FROM base AS prod
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.cjs ./
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./

ENV NODE_ENV=production
EXPOSE 4242

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server.cjs"]