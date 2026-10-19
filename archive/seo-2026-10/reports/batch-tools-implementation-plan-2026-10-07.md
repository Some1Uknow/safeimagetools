# Batch tools + Batch Pass v1 — implementation plan

**Date:** 2026-10-07
**Repository:** `/Users/raghavsharma/Documents/iluvimg`
**Status:** plan only; no implementation, dependency installation, application tests, deployment, commit, or push performed.
**Inputs:** the approved product blueprint in the conversation; [batch UX research](batch-processing-ux-competitive-research-2026-10-07.md); [monetization research](../../../reports/image-tools-monetization-competitive-research-2026-10-07.md); current repository inspection; current first-party Dodo and Astro/Vercel documentation.

## 1. Product contract

Build three public task-specific pages:

| URL | Task | Shared engine |
|---|---|---|
| `/batch-resize` | Apply common resize settings to selected images | `BatchProcessor`, with resize adapter |
| `/batch-compress` | Apply common compression target/output settings | Same component and queue, with compression adapter |
| `/batch-convert` | Convert eligible images to a common format | Same component and queue, with conversion adapter |

Each page performs **one operation per job**. The operation is determined by its URL. There is no operation picker inside the page and no chained recipe.

| Capability | Free | Batch Pass v1 |
|---|---|---|
| Files in one processing job | 1–5 eligible selected images | Up to 100 eligible selected images |
| Processing location | Browser/device | Browser/device |
| Quality | Existing operation algorithm | Same algorithm |
| Individual downloads | Included | Included |
| ZIP | Included | Included |
| Vendor watermark | None | None |
| Customer account | None | None |
| Price | $0 | **$9.99 one-time** |
| Product scope | Three named utility tasks | Same three named utility tasks |

**Purchase scope:** a non-expiring license to Batch Pass v1 functionality across these three tools. Clarify this before sale and in terms; the one-time price is not merely for one job. Do not promise all future features, future AI processing, API use, desktop software, or perpetual hosting. A short-lived verification cache is distinct from the non-expiring purchase.

**Normal tools:** `/resize-image`, `/compress-image`, `/convert-image` retain their existing upload, edit, and download behavior. Add only contextual batch links in V1. Multi-file selection on those normal pages is a later project.

**Price display:** USD is the base currency. Choose and document inclusive/exclusive tax configuration before creating the live product. If tax is additional, disclose it beside the price and show the final total in Dodo checkout. Do not promise that every localized checkout displays exactly USD 9.99.

## 2. Important implementation corrections to the blueprint

### 2.1 Overlay must explicitly prevent the default redirect

Dodo's current overlay docs support `options.manualRedirect: true`. Default successful checkout redirects to the return URL; merely choosing overlay does not preserve the parent page indefinitely. Use manual redirect handling so the batch island remains mounted while the server verifies purchase. Some bank/payment-method authentication can still require navigation: exercise those paths before enabling them and provide a recovery design. [Dodo overlay documentation](https://docs.dodopayments.com/developer-resources/overlay-checkout)

### 2.2 Browser success events are only prompts to verify

A checkout event, return URL, query parameter, or `localStorage.status = active` is not a purchase record. The browser must request verified status from the payment service. A scoped checkout ticket ties that request to the session created for this browser. Dodo is the durable purchase/entitlement authority. [Checkout integration](https://github.com/dodopayments/skills/blob/main/dodo-payments/checkout-integration/SKILL.md)

### 2.3 Three endpoint paths can still work

Keep the three proposed public paths, but give `/api/checkout` both create and status actions. Otherwise the webhook cannot communicate with the waiting browser without another mechanism. Do not try to hold a serverless invocation open until payment completes.

### 2.4 Use current Dodo grants for license delivery and revocation

Current documentation marks the old license-key list/get/update APIs deprecated. Grant APIs expose the delivered license, payment association, and grant status. Public license validation returns only a boolean, so it is not sufficient to establish that a key belongs to our merchant/product. Activation returns merchant/product/customer context, which can support scoped restoration. [License validation](https://docs.dodopayments.com/api-reference/licenses/validate-license), [license activation](https://docs.dodopayments.com/api-reference/licenses/activate-license), [grant API](https://docs.dodopayments.com/api-reference/entitlements/list-grants)

### 2.5 Static Astro needs an actual runtime for payment endpoints

The current `output: "static"` site has no runtime payment API. Adding an ordinary Astro endpoint file without configuring on-demand execution would not create a secret-bearing payment service. Keep image pages static and package payment functions deliberately. See section 10 for the selected deployment approach. [Astro endpoints](https://docs.astro.build/en/guides/endpoints/)

## 3. Architecture

```mermaid
flowchart TD
  P[Static task-specific Astro page] --> B[React BatchProcessor]
  B --> F[Local File collection]
  F --> V[Sequential local preflight]
  V --> S[Shared task settings]
  S --> Q[Sequential local operation queue]
  Q --> R[Per-image results and partial failures]
  R --> Z[Local ZIP and individual downloads]
  S --> G{More than 5 selected?}
  G -->|Free subset| Q
  G -->|Unlock| C[Payment service: create checkout]
  C --> D[Dodo overlay: manual redirect]
  D --> E[Server verifies session/payment/grant]
  E --> L[Verified Batch Pass receipt]
  L --> B
  D --> W[Signed Dodo webhook]
  W --> A[Dodo grant lifecycle]
```

The payment service receives product/session/license information. It receives **no File, Blob, thumbnail, filename, image dimensions, ZIP, or image bytes**. Operational analytics uses counts and outcome categories only.

### 3.1 Components and responsibilities

| Layer | Responsibility | Exclusions |
|---|---|---|
| Astro page/config | H1, metadata, content, breadcrumbs, task configuration | No image processing or checkout secrets |
| `BatchProcessor` | Page-level state, selection, task settings, entitlement UI, run lifecycle | No hard-coded provider secrets; no duplicated operation algorithms |
| Operation adapters | Resize/compress/convert one item using existing functions | No queue, payment, or result-page UI |
| Queue | Sequential scheduling, item status, cancellation boundaries | No global rejection when one image fails |
| Archive utility | Safe names, ZIP creation, download lifecycle | No image upload or server archive generation |
| Checkout client | Lazy-load overlay, create/status requests, recovery | No grant from browser callbacks alone |
| Payment functions | Allowlisted checkout, signed webhook, scoped restore/refresh | No customer application account or image storage |
| Dodo | Customer/payment records, automatic license entitlement and delivery | Not used as an image processor |

Use React hooks/reducer and typed adapters. No Redux, ORM, auth framework, or cloud media SDK.

## 4. Repository integration and proposed file map

The paths below are implementation proposals. Only this plan has been written now.

### 4.1 Current primitives to reuse

| Existing file | Current reality | Planned treatment |
|---|---|---|
| `src/components/ToolPage.astro` | Selects React tool by operation and renders surrounding content | Add batch branch before normal dispatch; existing branches keep their behavior |
| `src/pages/[slug].astro` | Prerendered pages from `getIndexableToolDefinitions()` | Keep route generator; add three definitions rather than a second routing system |
| `lib/tools.ts` | Operation metadata plus validation | Add optional typed `batch` configuration for resize/compression/conversion; preserve underlying operation values |
| `lib/tool-seo-content.ts` | Task-specific page sections/FAQs | Add meaningful content for the three batch tasks |
| `lib/resize.ts` | Browser resize; fixed output width/height, modes and format | Adapter computes per-item dimensions, then calls existing resize function |
| `lib/compress.ts` | Target-byte compression; JPEG/WebP outputs; already-under-target pass-through | Reuse; expose accurate status when target needs downsizing or is impossible |
| `lib/conversion.ts` | Format detection, filenames, quality/background helper functions | Reuse helpers; add/extract one pure conversion operation into a separate browser utility |
| `components/FormatConverter.tsx` | Own decode/canvas encode orchestration | Extraction must preserve single-tool behavior; no batch collection added here |
| `components/editor/UploadZone.tsx` | Single-file drop callback | Optional contextual link only; do not change first-file selection in this V1 |
| `components/editor/ImageEditor.tsx` | Single-source state; post-upload full-screen island | Pass/position contextual links inside visible upload/result UI; do not convert its state to an array |
| `components/editor/ResultStage.tsx` | Single result and Blob preview lifecycle | Optional secondary batch link prop; no global link on unrelated crop/filter tools |
| `lib/analytics.ts` | Typed single-tool events and properties | Extend deliberately for batch and payment outcomes |
| `lib/sitemap.ts`, static sitemap/llms routes | Generated URL/content surfaces | Verify new definitions propagate and transaction return page stays excluded |
| `vercel.json` | Static routing/security headers | Add explicit payment API rewrites only if using separate payment deployment |

**Tool definition shape:** keep `operation: "resize" | "compression" | "conversion"`; add `batch?: { task: "resize" | "compress" | "convert" }`. Validate compatible operation/task pairs. The ToolPage dispatch must check `tool.batch` first. This keeps analytics/families meaningful and avoids duplicating every operation into unrelated `batch-*` variants.

### 4.2 Proposed new files

```text
components/batch/
  BatchProcessor.tsx          # one task-specific shell
  BatchUpload.tsx             # multiple picker/drop and policy line
  BatchFileList.tsx           # item list, selection, remove, statuses
  BatchTaskSettings.tsx       # three focused control sets
  BatchResults.tsx            # summary, per-item download, ZIP
  BatchPassDialog.tsx         # unlock, restore and verification states

lib/batch/
  types.ts                   # items, task config and normalized result
  state.ts                   # reducer and allowed transitions
  preflight.ts               # supported types, dimensions and thumbnails
  queue.ts                   # sequential item execution
  operations.ts              # resize/compress/convert adapters
  filenames.ts               # deterministic collision-safe output names
  archive.ts                 # fflate archive orchestration
  limits.ts                  # free/paid count and resource policy

lib/convert-image.ts          # pure browser conversion extracted from UI
lib/batch-pass.ts             # receipt cache, restore/refresh client
lib/batch-checkout.ts         # lazy checkout SDK and API client

payments/                    # minimal separate Vercel functions project
  api/checkout.ts
  api/dodo-webhook.ts
  api/license/validate.ts
  lib/dodo.ts
  lib/receipts.ts
  lib/entitlements.ts
  package.json
  vercel.json

src/pages/batch-pass-return.astro  # noindex recovery page, only if redirect path needed
```

File boundaries can be consolidated if a module is tiny. One shared engine is the requirement; exact filenames are not a reason to create unnecessary abstractions.

**Dependencies:** `fflate` for archives; browser `dodopayments-checkout`, dynamically imported only when requested; server `dodopayments` in the payment project. Pin reviewed versions at implementation time. Use platform cryptography for signed tickets/receipts where practical; add a compact token library only if it reduces verification mistakes. Do not copy provider examples' development logging of full payment/license bodies.

## 5. Local job data model and lifecycle

### 5.1 Item data

Each selected entry retains:

- Random local item ID, original `File`, display name and order.
- Detected supported format; preflight dimensions once known.
- Small thumbnail URL, not a full-resolution decoded image retained in React state.
- Selection flag, preflight error if any, output status and normalized result.
- Result Blob, MIME, extension, dimensions, bytes, operation details, elapsed duration if useful.

The normalized result follows existing `ExportResult` concepts and adds source/item IDs plus operation metadata. Result Blob URLs are owned and revoked by one lifecycle owner.

### 5.2 Separate state machines

**Job:** empty → preflighting → configuring → processing → completed / stopped. `completed` can contain failed items. ZIP creation has its own busy/error state.

**Item:** checking → ready / invalid / no-change → queued → processing → done / failed / cancelled. No-change is relevant for conversion below. Completed results survive another item's failure.

**Entitlement:** free / checking / active / needs-restore / unavailable. Payment UI: opening / waiting / verifying / confirmed / cancelled / error. A processing failure does not invalidate a purchase.

### 5.3 Snapshot settings at run start

On Process:

1. Freeze selected item IDs and shared operation settings into an immutable job snapshot.
2. Check entitlement, selected eligible count and current resource policy.
3. Queue exactly those items, in stable order.
4. Disable settings changes and add/remove for that run; allow Stop.
5. After results, allow adjustment and a clearly identified new run.

Changing settings must not relabel old outputs as current. Clear or visibly separate prior results when starting a new run. Do not automatically restart a queue after payment.

### 5.4 Cancellation and retry

Stop prevents scheduling the next item. Existing canvas/encoder calls may not be interruptible; label the control **“Stop after current image”** until true cancellation exists. Preserve completed outputs. Mark unstarted items cancelled/not processed and offer a new run for them.

Retry operates on failed items with the same snapshot settings. It does not reprocess successful ones or consume another purchase. A user changing settings starts a new job. Entitlement applies to job selection capacity, not a consumable retry quota.

## 6. Task contracts — exact V1 behavior

### 6.1 Shared input support

Start all three batch tools with **static JPEG, PNG, WebP** to match the reusable conversion formats and keep the product contract predictable. Tell users before selection. No HEIC/AVIF/SVG/TIFF/RAW or animated GIF/WebP promises in V1. Unsupported formats remain listed with a clear reason, rather than disappearing.

Do not classify an animated WebP as supported solely from MIME. If animation detection is not reliable in the initial implementation, add a preflight detector or state the first-frame limitation clearly and require acknowledgement before processing; the preferred V1 policy is reject detected animation. This decision is a release requirement, not a silent fallback.

### 6.2 Batch resize

**Basic controls:** resize method, shared dimensions/percentage, output format. Add only the existing useful options required for the selected method.

Proposed methods:

1. **Fit within a maximum width/height** — preserve each image's aspect ratio, no padding, no crop, no enlargement by default. Initial proposed bounds: 1080 × 1080, clearly shown and changeable.
2. **Percentage** — scale each original by the same percentage; start at 50% when this method is selected.

For bounds `W × H`, calculate each output using `scale = min(W / inputWidth, H / inputHeight, 1)` with sensible rounding to at least one pixel. Feed those actual output dimensions to `resizeImage`. Do not pass common 1080 × 1080 to every image and accidentally introduce square padding or distortion.

Output choices: keep supported original format, JPEG, PNG, WebP. When JPEG is chosen for transparency-capable input, explicitly state that transparent areas become white, matching the existing resize background primitive. Do not add an arbitrary color picker that this adapter cannot honor. The existing resize encoder's quality is reused; do not display a quality slider that the adapter does not actually apply.

Show expected output dimensions per file before processing. Exact fixed-canvas padding/crop/stretch, social template galleries, manual per-image crop, and focal overrides are outside this first contract.

### 6.3 Batch compress

Reuse current **target-size compression**, not a made-up generic quality engine. Basic setting: a target KB per image; default 100 KB, with existing presets and custom target. Output: automatic per-image JPEG/WebP choice following current helper, or shared JPEG/WebP.

Explain that reaching a target can require dimension reduction and that some targets are impossible. Each result reports original/output bytes, achieved target, changed dimensions, and unchanged/already-under-target status. Never show negative savings as a positive improvement.

The existing compressor can return the source file when it is already below target in a compatible format. Keep that behavior; label it accurately. Do not promise metadata stripping or re-encoding on every file.

### 6.4 Batch convert

Basic setting: one target JPEG/PNG/WebP. Quality only for JPEG/WebP. Background color only when converting to JPEG from a transparency-capable source. Default target: WebP, matching the utility direction; do not derive a shared output from the first file in a mixed set.

Extract the existing decode/canvas/background/encode logic into a reusable function returning Blob/result data, without a presentation URL. Single converter can call it while preserving existing errors and its same-format rejection behavior.

**Mixed same-format policy:** if a file already has the selected target format, keep it visible as **“Already PNG — no conversion needed”**, with original download available. Exclude it from the conversion processing selection and processed-output ZIP. These no-change files do not create a paid count threshold. Show both total selected files and how many require conversion. If none need conversion, show guidance to choose another target; do not sell Batch Pass for a zero-work conversion job.

This prevents selling a purchase merely because a collection contains many files already in the requested format. An explicit same-format re-encode operation can be considered later, but it must not silently change the existing single converter's meaning.

## 7. Count boundary and selection UX

### 7.1 Before upload

One multiple picker and drag/drop area. Copy:

> Select images to resize. JPG, PNG and WebP. 5 images per free batch, including ZIP. Larger batches: Batch Pass.

Substitute task wording on other pages. Show privacy nearby. Do not require an account, price modal, or Single/Batch toggle before selection.

### 7.2 One to five eligible selected items

Render file list and current task settings. Primary action: **“Resize 4 images”**, **“Compress 4 images”**, or **“Convert 4 images.”** Include count after invalid/no-change exclusions. The checkout script does not load for this path unless Restore is requested.

### 7.3 Six to 100 eligible selected items without entitlement

Keep all entries. Shared settings and local preflight remain available. Show:

> 12 images ready. Free batches include 5 images and ZIP download.
>
> Process all 12 with Batch Pass v1 — $9.99 once.
>
> Or choose up to 5 and continue free.

Buttons: **Unlock Batch Pass**, **Choose 5 free**, secondary **Restore Batch Pass**.

Free-subset mode enables checkboxes. Offer **“Select first 5”** as an explicit action, not a hidden automatic drop. Remaining images stay visible and unselected. Show selected count. Each later free job can process another subset: no fake daily quota or attempt to stop users doing several free jobs.

Preflight supported files and expected dimensions before checkout. It does not prove final encoding cannot fail. If every candidate fails validation, the purchase action is unavailable and errors remain useful.

### 7.4 Over 100

Do not silently keep only the first 100. Keep an overflow list/notice with filenames and a selection option. Limit thumbnail decoding and processing to the allowed selected set. Offer choosing up to 100 with a pass or five free. Do not queue 100-plus, promise unlimited, or create an automatic paid workflow splitter in V1.

### 7.5 Already-paid user

Quiet **“Batch Pass active”** status with Restore/change-license action. No repeated upsell. Validate/refresh once per appropriate session/cache interval, not once per image. A 100-file job is 100 sequential items, not 100 concurrent canvases.

## 8. Results, archive, and file naming

Desktop configuration: compact thumbnail/file collection left, focused settings right. Results: summary plus a table/list. Mobile: short cards/list, collapsible settings, reachable sticky primary action.

Summary examples:

- `3 ready · 1 failed` with Download ZIP containing three files.
- Compression: total input/output for successful items, savings, and a separate count of failures. Do not include failed inputs in a misleading savings denominator.
- Resize: original/output dimensions per item; no aggregate dimension metric.
- Convert: target format and processed count; no-change originals remain separately identified.

Downloads:

1. Individual action available immediately for every completed output.
2. ZIP includes completed selected outputs only. Before export, display its count and estimated accumulated output bytes.
3. Archive generation is explicit, cancellable where feasible, with visible errors and retry.
4. Failed ZIP creation never removes individual downloads or output Blobs.
5. Do not trigger 100 separate automatic downloads.

Filename policy: reuse operation-specific filename helpers, remove path separators/control characters, preserve recognizable basename, and deduplicate case-insensitively with `-2`, `-3`, etc. ZIP files live at archive root in V1; no folder preservation. Archive name: `iloveimg-batch-resize.zip`, `iloveimg-batch-compress.zip`, `iloveimg-batch-convert.zip`.

Use `fflate` with ZIP storage/minimal compression for already-compressed image data rather than spending CPU deflating JPEG/PNG/WebP again. Prefer an archive worker for responsiveness. Streaming ZIP generation reduces intermediate copies but the final downloadable Blob can still occupy memory: do not claim zero-copy or unlimited-size archives. Lazy-load the archive implementation when needed.

## 9. Resource policy and privacy

### 9.1 Scheduling

Sequential preflight and sequential processing. Generate only small thumbnail Blobs, then release decoded source surfaces. Decode again for actual operation; release the surface/canvas promptly after output. Avoid `Promise.all(files.map(process))` and full-size image objects in persistent React state.

File count is a product limit. Input bytes, decoded pixels, dimensions, output accumulation, and ZIP capacity are separate safety constraints and apply to both tiers. Never advertise 100 arbitrarily large images.

### 9.2 Explicit limits to settle in the first technical spike

Do not call any untested number “safe.” Establish central constants and validate on desktop plus a representative lower-memory phone. Proposed initial **test values**, not final user promises:

| Limit dimension | Spike starting value | Reason / release decision |
|---|---:|---|
| Per-image input | 32 MB | Bounded decoding surface entry; compressed size does not prove pixel safety |
| Decoded input pixel area | 24 megapixels | Approximately 96 MB for one RGBA surface before other buffers; must be lowered if target phones cannot handle it |
| Output pixel area | 24 megapixels | Applies before resize/convert allocation; same paid/free safeguard |
| Output edge | No greater than existing 16,384, and pixel area cap also applies | Existing edge maximum alone is insufficient |
| Accumulated output/ZIP offer | 128 MB starting budget | Bound retained outputs/archive copies; tune from actual mobile results |
| Processing concurrency | 1 | Deliberate starting contract |

Preflight catches known resource violations before purchase. Actual conversion output size cannot always be predicted without encoding. If accumulated outputs reach the budget, pause/stop scheduling, preserve ready results, explain how to download and start a smaller job. Do not silently skip files or crash the whole batch. Advertised limits and pre-purchase notices must match the final policy.

### 9.3 Image persistence

Ordinary jobs remain in memory. No auto-save history, local gallery, or cloud storage. Entitlement cache stores only purchase/license information.

For payment methods requiring top-level navigation, use a deliberate recovery path: temporary IndexedDB checkpoint of the selected originals and settings **only when needed**, with user-visible local-storage explanation, quota handling and cleanup. Implement this only if the provider flow cannot keep the parent alive and support for that method is necessary at launch. If safe persistence is unavailable, warn before leaving that images will need reselection and preserve the purchase independently. Never solve this with server uploads.

Checkpoint expiry is enforced on next app access, and cleanup occurs after successful restoration/cancellation when possible. Do not promise deletion at an exact time while the browser is closed. Normal batch files are not persisted simply because payment caching exists.

## 10. Payment deployment and configuration

### 10.1 Preferred packaging

Keep the Astro application as currently configured: static output. Deploy `payments/` as a minimal separate Vercel functions project with three public endpoint paths. Add exact same-origin rewrites in the main site's `vercel.json` for those paths to the payment project. No catch-all rewrite and no dynamic rendering migration for image pages.

This is one tiny payment service, not a user/account application. The separation keeps Dodo secrets/dependencies outside the browser build and avoids relying on unsupported mixed static/API packaging. Verify rewritten POST bodies and webhook raw bytes are preserved in a preview environment before live configuration. Vercel documents standalone functions independently of Astro; current Astro documentation describes on-demand endpoints through an adapter. [Vercel functions](https://vercel.com/docs/functions), [Astro Vercel integration](https://docs.astro.build/en/guides/integrations-guide/vercel/)

If root-level standalone functions can be shown to coexist correctly with this exact Astro deployment, consolidating into one Vercel project is a later packaging simplification. Do not assume that without a deployment proof.

### 10.2 Required configuration

Server-only:

- Dodo API key for the selected test/live environment.
- Dodo webhook signing secret.
- Allowlisted Batch Pass product ID, license entitlement ID and merchant/business ID.
- Private signing key for receipts/tickets; use separate purpose/audience claims and key rotation IDs.
- Allowed production and explicit preview origins; fixed approved return URL paths.

Browser-public:

- Checkout mode and feature-enable configuration.
- Receipt verification public key, product scope/version.
- Relative API paths, never Dodo secret credentials.

Operational gates: merchant onboarding/approval, one-time product setup, price/tax policy, automatic generated License Key entitlement, buyer email delivery, refund terms/support contact, sandbox completion. Do not create these external resources in the planning turn.

### 10.3 One Dodo product

Create `Batch Pass v1`, quantity one, USD base price 999 cents, one-time/non-subscription. Attach one automatic license entitlement, no expiration and no restrictive device policy in V1. Use Dodo's automatic entitlement delivery; manually creating/importing license keys is not equivalent to automatic generation/email.

Current license-create documentation describes importing a supplied key and does not email API-created keys. Avoid building the purchase flow on that endpoint. [Create-license documentation](https://docs.dodopayments.com/api-reference/licenses/create-license-key)

## 11. Exact API contract and same-browser fulfillment

All browser APIs accept small JSON bodies; no multipart upload. Three paths:

| Endpoint | Action | Input | Output |
|---|---|---|---|
| `POST /api/checkout` | `create` | Public product slug `batch-pass-v1`; originating task; no client price/product ID | Dodo checkout URL plus short-lived signed checkout ticket |
| `POST /api/checkout` | `status` | Checkout ticket in authorization header | pending / failed / fulfilled; signed receipt and own license details only when verified |
| `POST /api/dodo-webhook` | Provider events | Exact signed raw body + signature headers | Acknowledgement after verified, idempotent handling |
| `POST /api/license/validate` | `restore` | License key; optional saved instance info | Scoped validation result, signed receipt, minimal restore data |
| `POST /api/license/validate` | `refresh` | Existing signed receipt + required key/instance credential | Fresh receipt / revoked / temporary service failure |

`create` always maps the public slug to the server's approved product, quantity and return path. The client cannot request arbitrary products, amounts, redirects, discounts, or subscriptions.

### 11.1 Checkout ticket

Create a signed short-lived bearer ticket containing session ID, merchant environment, product scope, audience/purpose, issued/expiry timestamps and random nonce. Proposed lifetime: 30 minutes, then support recovery/restore rather than treating it as payment proof. Store only recovery metadata in sessionStorage; not image data or a long-term active flag.

The `status` handler derives the session from the verified ticket, not an arbitrary client payment ID. Don't put the ticket or license key in URLs/analytics. Return private responses with `Cache-Control: no-store`.

### 11.2 Verified purchase resolver

1. Fetch the Dodo checkout session using server credentials.
2. Obtain its payment ID/status; pending is not failure.
3. Retrieve payment and line items; verify successful one-time payment and allowed product/quantity/merchant/environment. Amount checks must account for configured tax/localized currency rather than blindly comparing every total to 999 cents.
4. Derive customer ID from the verified payment.
5. List this customer's grants scoped to our license entitlement, with bounded pagination.
6. Match the grant to the exact payment and entitlement; require delivered/current, valid license data and no applicable revocation/refund state.
7. Return only this buyer/session's scoped license information and a signed Batch Pass receipt.

Current session API exposes payment ID/status, and current grant API exposes payment association and license delivery fields. Their combination supports this design without an application purchase database. Confirm the configured product's real sandbox payload matches the docs before launch. [Session API](https://docs.dodopayments.com/api-reference/checkout-sessions/get-checkouts), [payment line items](https://docs.dodopayments.com/api-reference/payments/retrieve-line-items), [grants](https://docs.dodopayments.com/api-reference/entitlements/list-grants)

### 11.3 Browser checkout sequence

1. Local preflight/settings complete; selected files remain in BatchProcessor.
2. Dynamically import/initialize overlay once.
3. Create session; open checkout with `manualRedirect: true` and nonessential urgency timer hidden.
4. On a checkout status/close event, begin bounded status verification. Poll with backoff while tab is visible; no continuous background loop.
5. Acknowledge payment-pending and license-delivery-pending distinctly; a license may arrive after payment.
6. Once verified: close overlay, cache receipt/license, display **“Batch Pass active. Process 12 images.”** User clicks Process explicitly.
7. Cancellation/SDK error keeps collection and settings. A modal close is not definitive proof that no payment occurred; verify an existing session before prompting a second purchase.
8. Timeout offers Check payment again and Restore. Never say payment failed just because fulfillment is delayed.

Do not grant access based on an overlay event. Do not require the browser to wait for a webhook stored in RAM; API resolution can check Dodo authoritative state directly.

## 12. Webhook lifecycle without an application database

Verify signed raw payload with the official SDK before parsing business fields. Bound payload size and timeouts. Handle only applicable environment, merchant and product/entitlement. Browser APIs also enforce approved origins, bounded JSON schemas and hosting-platform request throttling; webhook authentication uses its signature instead of browser-origin rules. This needs no customer login or durable application rate-limit database initially. Do not pretend per-instance in-memory throttling is a global limit.

| Event family | Planned handling |
|---|---|
| Successful payment | Reconcile authoritative payment/grant state; automatic license delivery remains Dodo's responsibility |
| License/grant delivered or created | Reconcile and record minimal diagnostic IDs; do not create another key |
| Payment pending/failed/cancelled | No active entitlement from these alone |
| Successful full refund | Confirm cumulative refund/payment state; revoke matching grant through supported API if not already revoked |
| Dispute opened/lost/won | Apply documented product policy; verify current authoritative dispute/grant state before changing access |
| Unknown/unrelated event | Acknowledge safely, no entitlement change |

Use provider state transitions idempotently. Duplicate successful-payment events must not create duplicate keys, send duplicate custom emails, or run image jobs. Out-of-order events trigger a current-state lookup rather than blindly overriding later state. Return a retriable failure on reconciliation errors; acknowledge already-satisfied effects.

**Important limit:** no database means no durable custom event ledger or exactly-once custom side effects. This is acceptable because this design does not perform custom fulfillment/emails; Dodo handles them. If those requirements grow, add a minimal durable event store deliberately rather than claiming in-memory dedupe is durable.

The grant revoke endpoint provides a supported lifecycle primitive. Verify automatic refund behavior in sandbox; do not assume it. [Dodo webhook guide](https://docs.dodopayments.com/developer-resources/webhooks), [revoke grant](https://docs.dodopayments.com/api-reference/entitlements/revoke-grant)

## 13. License restore and cache policy

### 13.1 Restore UX

On each batch page: **Restore Batch Pass** → one license-key field → Restore. No email sign-in, password, dashboard or identity provider.

Server restore:

1. Reject malformed inputs without provider calls.
2. Validate key with Dodo.
3. If new-browser scoped context is needed, activate once with a generic human-readable browser-instance name; do not fingerprint hardware. Activation returns business/product/customer context.
4. Verify our configured merchant/product; obtain current matching grant for that customer/license, delivered and not revoked. A generic `valid: true` is insufficient.
5. Verify relevant purchase state; issue receipt only for Batch Pass v1.
6. Cache/reuse instance ID; routine refresh does not activate another instance. Clean up unintended activation if a foreign product key is rejected where feasible.

No rigid device limit. The server should not return unrelated customer data. Invalid/revoked key errors are concise; transient provider outages do not tell a buyer their valid purchase is invalid.

### 13.2 Cache

Use small localStorage entitlement data initially: product scope, signed receipt, license credential/instance identifiers, timestamp and schema version. Images do not belong in this cache. Private browsing/storage failure means session-only unlock; warn buyers that restoration may be needed later.

A proposed policy is a **seven-day signed verification lease**, refreshed when online approximately daily. A permanent purchase does not expire after seven days; only its cached verification needs refresh. Verify signature/audience/product/version/expiry in browser with an embedded public key. Refresh errors preserve an unexpired receipt. A definitively revoked grant supersedes it. Jobs already started and already-created outputs remain usable.

Browser-local enforcement is bypassable by a determined user who alters the client application. Signed receipts prevent casual cache editing; they do not make offline JavaScript tamper-proof. This product intentionally avoids heavy anti-piracy and image-server enforcement.

Choose browser-supported WebCrypto signing/verification such as P-256, with server private key and browser public key. Do not publish an HMAC secret into JavaScript to verify tokens. Review implementation correctness before selecting a token library.

Raw license credentials are bearer secrets. Do not log them, include them in Mixpanel, or claim localStorage is encrypted. Offer **Forget Batch Pass on this browser** without revoking the customer's purchase globally.

## 14. Soft discovery on existing single-image pages

### Uploader

Add one task-specific secondary link underneath existing upload copy:

- Resize: `Processing multiple images? Batch resize →`
- Compression: `Processing multiple images? Batch compress →`
- Conversion: `Processing multiple images? Batch convert →`

No plural upload promise on a single-file uploader. Do not add `multiple` yet. Avoid links on unrelated passport/crop tasks that imply a matching batch operation.

### Result

After the main Download action, add a small secondary link to the relevant batch page. Use wording that does not promise selected-file or exact-setting transfer in V1: **“Need to resize several images? Open batch resize.”** Existing single-editor “open another” retains replacement semantics.

Navigating to batch is a fresh job. Do not put File/Blob URLs in query parameters or falsely claim files/settings carry across. Later same-island handoff can add that capability after usage proves value.

Checkout and archive scripts should not be imported into these existing single-image pages merely because they contain links. Preserve current one-file bundle/interaction behavior.

## 15. SEO and content requirements

Register three definitions with distinct titles/H1s and practical content:

| Page | Suggested H1 | Content that makes it distinct |
|---|---|---|
| Batch resize | Batch resize images online | Mixed aspect ratios, max bounds vs percentage, no-upscale behavior, expected dimensions, ZIP |
| Batch compress | Batch compress images online | Target KB per file, already-small inputs, dimensional reductions, partial failures and real savings |
| Batch convert | Batch convert images online | Mixed formats, target format, JPEG background, same-format no-change behavior, quality semantics |

All show the same truthful free allowance/privacy/Batch Pass scope. Use current site metadata, breadcrumbs and structured-data conventions. Include routes in the generated sitemap/crawlable relevant links. No generic batch workspace, thin copies, contradictory count text or “unlimited” claims.

The checkout recovery page is noindex and absent from sitemap. Pricing/license details can be a compact section on each batch page plus existing terms/support, without a new pricing-tier directory.

Update privacy/terms only with real data flows: local images; payment/license data with provider/service; any optional redirect checkpoint stored locally. No invented automated deletion or encrypted-local-cache claim.

## 16. Analytics and evaluation

Proposed events extending existing typed Mixpanel contracts:

| Event | Useful properties |
|---|---|
| `batch_entry_clicked` | source single task; upload/result location |
| `batch_files_selected` | task; total/eligible/invalid/no-change counts; count bucket |
| `batch_preflight_completed` | task; supported count; resource-rejection category |
| `batch_free_subset_chosen` | total eligible; selected count |
| `batch_limit_viewed` | task; count bucket; entitlement state |
| `batch_started` / `batch_completed` / `batch_stopped` | task; selected/succeeded/failed/cancelled counts; coarse duration |
| `batch_zip_started` / `batch_zip_completed` / `batch_zip_failed` | task; output count; size bucket; failure category |
| `batch_pass_checkout_opened` / `batch_pass_checkout_closed` | task; selected count bucket; environment |
| `batch_pass_verified` | task; product version; purchase/restore source |
| `batch_pass_restore_completed` / `batch_pass_restore_failed` | sanitized outcome category |

No image contents, filenames, license keys, payment email, receipt/ticket, addresses or raw provider payloads. Do not call client-observed verification an authoritative unique revenue event. Use Dodo as revenue source; repeated refresh/restore must not count as new purchases.

Compare qualified large-job exposure → checkout → verified purchase → completed paid job. Separately track one-image upload-to-download completion after discovery links, free-batch completion and resource failures. Segment mobile/desktop and task. Use actual baseline data before defining numerical conversion targets.

## 17. Phased execution plan

Estimates are **focused engineering days for one developer**, excluding merchant approval, waiting for external access, and a later authorized verification pass. They are planning ranges, not delivery promises. Phases 0–6 together are approximately **12–20 focused days**, with phase 0 outcomes affecting the range. No implementation work has started.

| Phase | Scope / files | Deliverable | Exit condition | Estimate |
|---|---|---|---|---:|
| **0. Prove integration contracts** | Read/config planning; future isolated payment sandbox and resource spikes | Confirm automatic license grant shape, restore scope, manual redirect, static/API deployment, ZIP/device budgets | No unresolved assumption about same-browser fulfillment or packaging; written chosen limits | 1–2 days |
| **1. Shared local core + resize** | `lib/batch/*`, BatchProcessor/upload/list/settings; resize adapter | One isolated batch resize job with sequential processing and item states | 1–5 valid items complete; bad item doesn't erase good items; cancellation truthful | 2–3 days |
| **2. Complete export/results** | BatchResults, filenames/archive, worker/download lifecycle | Individual results + free ZIP + partial-success summary | Names safe; ZIP includes successes; archive failure preserves individual outputs | 1–2 days |
| **3. Compress and convert adapters** | Existing operation libs; extracted converter; focused settings | Three tasks share same engine without UI/controller duplication | Correct target-size/compression/no-change/transparency behavior; one-file converter semantics retained | 2–3 days |
| **4. Paid selection and restore UI** | limits/state, BatchPassDialog, receipt/checkout client | Complete count boundary, explicit free subset, 100 cap, pending/cancel/error UI | No silent file loss; no purchase required to get free ZIP; purchase state separate from job state | 1–2 days |
| **5. Payment service + entitlement** | `payments/*`, main routing config | Dodo test integration, create/status ticket, webhook, scope restore and lease | Authoritative purchase/restore works; duplicate/out-of-order/refund cases handled; no image payloads | 3–5 days |
| **6. Pages, discovery, mobile, analytics** | definitions/ToolPage/SEO; narrowly scoped single-tool link props; analytics | Finished three public pages and product/legal copy | Single pages remain single; mobile action reachable; bundles isolated; terms match product | 2–3 days |

The 12–20 day range is the sum of the phase ranges. Some presentation/content work can overlap, but payment/resource findings can also add work. Treat those findings as schedule risks rather than deleting their work from the estimate.

### Detailed implementation order inside phases

1. Define task/item/result types and count/safety policy.
2. Build local collection/preflight with mixed supported/unsupported entries.
3. Implement queue independently from presentation.
4. Wire resize and useful results; add archives.
5. Wire compression and conversion using normalized outputs.
6. Finish free-subset and paid-count state; use a development entitlement adapter only in local/sandbox environments.
7. Implement provider adapter/service, replace any development entitlement stub, and ensure it cannot be enabled in production by a public URL flag.
8. Add real checkout/restore/recovery UI.
9. Register page definitions and truthful task-specific content.
10. Add subtle links in existing upload/result states.
11. Add sanitized analytics and deployment switches.
12. Perform the later authorized verification and release process.

## 18. Verification specification for a later implementation

**No tests have been added or run in this planning task.** The following is the acceptance specification for a later implementation/verification request.

### Functional acceptance

- One, five, six, 100, and 101 selected files follow the stated policy.
- Invalid entries remain visible; only eligible selected entries count toward processing.
- Free-subset choice preserves the rest; additional free jobs are not artificially blocked.
- Corrupt file among valid files produces useful partial results/ZIP.
- Stop preserves ready outputs and does not claim immediate encoder cancellation.
- Failed-item retry does not repeat successes; settings changes create a new snapshot.
- Duplicate/case-varied/path-like names yield safe distinct archive entries.
- ZIP error/size budget leaves individual outputs accessible.
- Mixed aspect ratios resize accurately without unrequested crop/stretch/padding.
- Compression honestly handles already-under-target, target-impossible, output dimensions and savings.
- Conversion preserves PNG/WebP alpha and uses the requested JPEG background; unsupported encoding cannot masquerade as target MIME.
- Same-format conversion entries do not trigger a purchase for zero actual conversion work.
- Small/mobile jobs stay usable; decoded/output budgets explain rejection before checkout where knowable.

### Payment acceptance

- Client cannot alter product/amount/quantity/return origin.
- Browser success flag and modified plain local cache do not grant a valid signed entitlement.
- Invalid/cross-environment ticket cannot access another checkout session.
- Status responses disclose only scoped purchase/license data.
- Payment succeeded but license pending does not trigger duplicate purchase prompt.
- Overlay manual redirect keeps selected files; bank redirect recovery is deliberate where supported.
- Close/cancel after payment can still recover actual purchase.
- Duplicate webhooks do not create additional licenses; failed signature is rejected.
- Full refund/revoked grant invalidates future verification while preserving already-created image downloads.
- Foreign merchant/product license is rejected even if Dodo returns valid.
- Restore in new browser works without account/fingerprint; refresh doesn't create endless activation instances.
- Provider outage is distinguished from invalid purchase; unexpired cache remains usable.
- No API/debug/analytics payload includes images or license secrets unnecessarily.

### Integration acceptance

- All three routes use one queue/component and operation adapters.
- Existing single-tool upload/edit/export behavior remains intact apart from contextual links.
- No checkout/ZIP SDK added to single-tool initial bundles by link props.
- Static routes/canonicals/sitemap match actual tool definitions; recovery route excluded.
- Payment functions execute at runtime, with server secrets absent from static artifacts.
- API rewrites preserve signed raw webhook bodies and private-response headers.
- Mobile settings/footer/list are usable with long filenames, failures and software keyboard.
- Keyboard focus, file controls, progress announcements and payment modal restoration are accessible.

## 19. Release controls and fallback

Separate switches for batch-page visibility, normal-page discovery, and purchase CTA. The engine's free limit remains five while paid launch is unavailable; do not leave an always-success development entitlement active.

Release order after authorized verification:

1. Preview three tools with free processing and Dodo test mode only.
2. Confirm resource policy and payment/license contracts.
3. Configure live product/webhook; confirm merchant readiness and copy.
4. Make batch pages public, then enable purchase once verified.
5. Add normal-tool links at low visual prominence.
6. Monitor failures and funnel behavior by task/device.

If checkout fails: free subsets still work. If archive generation fails: individual downloads still work. If one task has a defect: hide/disable that adapter's processing clearly without corrupting other tools or purchases; communicate temporary availability instead of silently shrinking a paid license. Existing valid licenses and purchase restore need support even if new purchases are paused.

Lemon Squeezy remains a contingency provider decision, not a second integration to build now. Keep the narrow provider adapter so checkout/status/restore can be replaced later without rewriting image processing. Do not design a universal billing platform for that possibility.

## 20. Explicitly deferred

- Generic `/batch-image-tools` workspace and operation switching inside a job.
- Subscription, monthly quota, credits, annual pricing or simultaneous second offer.
- Customer accounts, social sign-in, profiles, dashboards or team seats.
- AI batch removal/HD entitlements bundled into this purchase.
- Multi-step resize → compress → convert → rename pipeline.
- Per-image crop/mask/watermark overrides and visual catalog editing.
- API service, desktop application, cloud history or upload storage.
- Folder import/preservation and Drive/Dropbox integrations.
- Multiple-file capability inside existing normal tool controllers.
- Heavy device fingerprinting or server-image processing to enforce licensing.

## 21. Decisions required before selling, with current defaults

| Decision | Current planned default | What must be confirmed |
|---|---|---|
| License duration/scope | Non-expiring Batch Pass v1 for three named tools | Product/legal wording and support expectations |
| Tax presentation | USD 9.99 base, transparently configured final checkout | Inclusive/exclusive setting before live product |
| Dodo fulfillment | Automatic generated license entitlement | Sandbox email, grant/payment association and restore behavior |
| API deployment | Separate tiny Vercel function project + same-origin rewrites | Preview runtime/raw-body behavior |
| Offline cache | Seven-day signed verification lease; daily online refresh | Key rotation and clear renewal versus purchase wording |
| Supported input | Static JPEG/PNG/WebP | Animation detection and documented limitations |
| Resource limits | Central conservative spike constants | Real-device validation before advertised promises |
| External payment redirects | Manual overlay; checkpoint/reselection recovery only where needed | Payment methods actually supported and tested |
| Partial refund/dispute | Explicit policy, provider-current state checks | Avoid accidentally revoking a valid license from one partial event |
| Purchase recovery support | Restore via key, provider email delivery, support contact | Buyer can recover without a website account |

These are implementation gates, not reasons to postpone local batch-core planning. No price/model decision is being reopened: the requested launch offer remains $9.99 one-time.

## 22. Sources checked on 2026-10-07

Primary technical sources, used to validate API capabilities rather than copying entire example applications:

- [Dodo overlay checkout](https://docs.dodopayments.com/developer-resources/overlay-checkout): manual redirect, events, default redirect behavior. The page also states Apple Pay is not supported in overlay at the checked date; do not promise all wallets in this launch UI.
- [Dodo checkout integration](https://github.com/dodopayments/skills/blob/main/dodo-payments/checkout-integration/SKILL.md): server-created sessions, allowlisted products, verified fulfillment.
- [Official Dodo TypeScript SDK](https://github.com/dodopayments/dodopayments-typescript): checkout session methods and typed resources.
- [Get checkout session](https://docs.dodopayments.com/api-reference/checkout-sessions/get-checkouts): session payment ID/status.
- [Payment details](https://docs.dodopayments.com/api-reference/payments/get-payments-1) and [line items](https://docs.dodopayments.com/api-reference/payments/retrieve-line-items): authoritative purchase/product resolution.
- [List grants](https://docs.dodopayments.com/api-reference/entitlements/list-grants) and [customer grants](https://docs.dodopayments.com/api-reference/entitlements/list-customer-grants): delivered license, entitlement/customer/payment association and lifecycle.
- [Validate license](https://docs.dodopayments.com/api-reference/licenses/validate-license): public boolean validation response; scope needs additional verification.
- [Activate license](https://docs.dodopayments.com/api-reference/licenses/activate-license): scoped merchant/product/customer context for restoration.
- [Create license key](https://docs.dodopayments.com/api-reference/licenses/create-license-key): imports supplied key; not automatic generation/customer email delivery.
- [Get license key](https://docs.dodopayments.com/api-reference/licenses/get-license-key): deprecated marker; avoid as new integration foundation.
- [Revoke grant](https://docs.dodopayments.com/api-reference/entitlements/revoke-grant): supported lifecycle endpoint.
- [Dodo webhooks](https://docs.dodopayments.com/developer-resources/webhooks): signed raw payload handling and lifecycle reconciliation.
- [Astro endpoints](https://docs.astro.build/en/guides/endpoints/): static endpoints versus runtime server endpoints.
- [Astro Vercel adapter](https://docs.astro.build/en/guides/integrations-guide/vercel/): supported on-demand deployment integration.
- [Vercel functions](https://vercel.com/docs/functions): standalone runtime function packaging.

Provider documentation was checked for this plan; no live merchant account, checkout, license, webhook, or Vercel deployment was created. Advertised provider transaction fees are not part of this implementation estimate and should be confirmed in the actual merchant agreement before launch.

**Full plan path:** `/Users/raghavsharma/Documents/iluvimg/reports/batch-tools-implementation-plan-2026-10-07.md`
