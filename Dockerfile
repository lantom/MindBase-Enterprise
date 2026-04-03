# Multi-stage build: Build stage
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci --ignore-scripts

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build

# Runtime stage
FROM node:22-alpine AS runtime

WORKDIR /app

# Install production dependencies only
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copy built application
COPY --from=builder /app/dist ./dist

# Copy migration files (needed at runtime)
COPY src/db/migrations ./dist/db/migrations

# Copy protocol files
COPY protocols/ ./protocols/

# Non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S mindbase -u 1001
USER mindbase

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/v1/health').then(r=>r.ok?process.exit(0):process.exit(1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]
