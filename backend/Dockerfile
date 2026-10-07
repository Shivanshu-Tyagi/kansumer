FROM node:22-alpine

WORKDIR /app

# Install dependencies first so this layer only rebuilds when package*.json
# actually changes, not on every source edit.
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev

COPY . .

# Local file uploads (see services/storageService.js) — mount a volume here
# in production so images survive a redeploy; without STORAGE_PROVIDER=s3
# configured, this is the only place uploaded files live.
RUN mkdir -p uploads/seller-docs

ENV NODE_ENV=production
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "require('http').get('http://localhost:' + (process.env.PORT || 5000) + '/health', res => process.exit(res.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"

CMD ["node", "index.js"]
