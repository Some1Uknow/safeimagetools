# Batch 4D.9 — AI detector backend (staging). CPU-only onnxruntime-node + sharp.
FROM node:24-bookworm-slim AS models
# Models are fetched at BUILD time from pinned revisions and verified by
# SHA-256; nothing floats at runtime and no model is fetched after boot.
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
ARG DETECTRA_URL=https://huggingface.co/Vontra/detectra-v1/resolve/d8709d3c39aa69ab862748badce0d4a06e90bf4c/model.onnx
ARG DETECTRA_SHA256=1414b9aafaa01a644ed706224973f09b53a1388282104409862df9893b1b962b
ARG FRONTIER_URL=https://huggingface.co/Thermostatic/community-forensics-frontier-detector-2026-08/resolve/16db135220b318d811b207db576d90368980b595/community_forensics_frontier_fp16.onnx
ARG FRONTIER_SHA256=d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d
RUN mkdir -p /models && curl -fsSL "$DETECTRA_URL" -o /models/detectra-v3-vits16-384.onnx \
 && echo "$DETECTRA_SHA256  /models/detectra-v3-vits16-384.onnx" | sha256sum -c - \
 && curl -fsSL "$FRONTIER_URL" -o /models/frontier-community-forensics-2026-08.onnx \
 && echo "$FRONTIER_SHA256  /models/frontier-community-forensics-2026-08.onnx" | sha256sum -c -

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production ONNXRUNTIME_NODE_INSTALL=skip ORT_DISABLE_TELEMETRY=1
COPY background-service/detector-package.json ./package.json
RUN npm install --omit=dev --ignore-scripts && npm cache clean --force
COPY lib/ai-detector.ts lib/ai-detector-benchmark.ts ./lib/
COPY scripts/detector-profiles ./background-service/detector-profiles
COPY background-service/detector-service.mjs ./background-service/detector-service.mjs
COPY --from=models /models ./background-service/models
RUN printf 'detectra-v3-vits16-384@d8709d3c39aa69ab862748badce0d4a06e90bf4c\n  sha256 1414b9aafaa01a644ed706224973f09b53a1388282104409862df9893b1b962b\nfrontier-community-forensics-2026-08@16db135220b318d811b207db576d90368980b595\n  sha256 d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d\nFetched at build time from the pinned Hugging Face revisions above;\nverified by sha256sum during docker build and re-verified at service boot.\n' > background-service/models/PROVENANCE.txt
USER node
EXPOSE 8080
CMD ["node", "--experimental-strip-types", "background-service/detector-service.mjs"]
