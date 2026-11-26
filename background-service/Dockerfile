FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production ONNXRUNTIME_NODE_INSTALL=skip
COPY background-service/package.json background-service/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY api ./api
COPY lib/premium-pricing.ts lib/image-preview-settings.ts lib/sponsorship-policy.ts lib/sponsorship-contract.ts ./lib/
COPY lib/i18n/locales.ts ./lib/i18n/
COPY background-service ./background-service
COPY scripts/staging-worker.mjs ./scripts/staging-worker.mjs
USER node
CMD ["node", "--experimental-strip-types", "background-service/index.mjs"]
