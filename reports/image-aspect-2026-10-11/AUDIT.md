# Aspect ratio fix and staging readiness — 2026-10-11

## Aspect ratio

The user clarified that the downloaded PNG is normal; the page preview looks square. Native processing confirmed a 1200×800 input produces a 900×600 preview for both removal and blur. The cause is the fixed-height comparison containers (210px mobile / 340px desktop), whose surrounding backgrounds can appear square despite object-contain preserving the actual image. Restored-result containers also had a fixed 210px / 420px height.

PortraitAIImageTool now derives the original frame's aspect ratio from HD dimensions and the result frame's from preview dimensions. The restored-result frame uses preview dimensions as well. No processing model, cost limits or exported pixel dimensions changed.

Six real browser jobs passed in desktop Chromium and 390px WebKit: landscape removal, landscape blur (including adjustment to strength 30), and portrait removal per browser. Assertions check actual image dimensions, visible frame ratio, downloaded PNG ratio, page errors and horizontal overflow. Landscape: 1200×800 → 900×600; portrait: 800×1200 → 600×900. The preview scale change is intentional; aspect ratio remains the same. Screenshots saved beside this report.

Build passed (70 routes, logic/SEO checks and static output checks). git diff --check passed.

## Billing staging readiness

Verdict: local code is implemented and tested; staging environments/values/provider acceptance are NOT ready.

Read-only provider inspection used the actual Vercel project fast-edit-fully-client-side-image-editor in some1uknows-projects. Environment values were not decrypted. Only explicitly non-secret mode/origin values were recorded. hiddenProductionEnvCount=0.

Vercel Preview includes existing Batch Pass configuration: Dodo sandbox API/webhook keys, business ID, one-time product/entitlement IDs, signing keys and BATCH_SITE_ORIGIN. DODO_PAYMENTS_ENVIRONMENT=test_mode; BATCH_SITE_ORIGIN targets the existing batch-pass staging hostname. This does not configure Premium subscription checkout.

Absent from the returned project environment inventory: Premium monthly/yearly product IDs; DATABASE_URL; Better Auth origin/secret; Google credentials; Premium site origin and checkout account allowlist; private image storage configuration; five image reservation/cost inputs. Only Google client ID/secret are configured in the ignored local .env.google.local. No staging callback is recorded in the existing setup evidence.

Railway project iloveimg-mcp production inventory has one existing MCP service, one /data volume, zero buckets and no shared variables or staged changes. No dedicated Premium worker/database/storage resource was found in that inspected environment. Unrelated projects were not altered or repurposed.

Still required:
- A stable HTTPS Premium staging URL, matching Better Auth/Premium origins and registered Google callback; server auth secret and database with migrations/TLS/capacity verified.
- Dodo sandbox recurring monthly/yearly products matching the defined plans; subscription product IDs, validated webhook delivery, exact tester account allowlist, real sandbox purchase/return, cancellation and entitlement reconciliation.
- Private storage endpoint/region/bucket/credentials, lifecycle/cleanup, one Premium worker, health/heartbeat, cost reservations/rates and measured load/cost acceptance.

Local Spec 2 billing gate rerun: 14 checks passed, 0 failures. This includes checks documenting the outstanding sandbox gate, so it is not evidence of a real Dodo purchase. Existing provider-fake tests cover idempotency, settled-payment gating, webhooks, refunds/disputes, retries and private status. Test helpers support isolated ports so testing does not stop the user's preview.

No deployment, live payment, paid resource, environment mutation or commit was performed.
