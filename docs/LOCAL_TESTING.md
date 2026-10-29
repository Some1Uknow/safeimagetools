# Local UI and API testing

## Canonical origin for each build

Production builds require `PUBLIC_SITE_URL=https://safeimagetools.com` and `PUBLIC_DEPLOYMENT_ENVIRONMENT=production`; the main production checks provide these values. Staging builds require `PUBLIC_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev` and `PUBLIC_DEPLOYMENT_ENVIRONMENT=staging`; the staging workflow provides the same values and points only at the staging Worker and Railway service. A local staging artifact can be built with:

The Railway API process does not apply database migrations automatically. Before deploying backend code that needs a schema change, verify the database backup, apply the reviewed migration explicitly with `pnpm db:migrate` against the named Railway environment, verify its checksum, then deploy the backend. See `specs/premium/RUNBOOK.md` for the backup and release procedure.

```sh
PUBLIC_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev \\
PUBLIC_DEPLOYMENT_ENVIRONMENT=staging \\
PUBLIC_RELEASE_VERSION=local-test \\
pnpm build:ci
```

`pnpm build:fast` also writes to `dist/` and is intended for Lighthouse iteration. It currently defaults those public values to production when they are unset. Set both values explicitly for the environment being measured, and do not run it after a staging build whose `dist/` is still under verification. Format and utility browser tests are build-independent and must run against the artifact already in `dist/`.

## Why a page can work while Proceed fails

`pnpm dev` runs Astro's static site UI. The static preview at `localhost:4346` also serves built files, with a small session stub for browser tests. Neither server runs the image API. In that preview, `POST /api/images/create` returns 404, so an AI image tool cannot start its job. The browser has not uploaded the selected image when this create request fails.

Use the local UX runtime below to test a flow that calls the API. It serves the built site and local API handlers from one origin, runs the image processor on the machine, keeps uploaded test files in memory, and binds only to loopback. It uses a separate disposable PostgreSQL database.

## Start the local UX runtime

Build the site after changing source files. The production build requires a non-local canonical origin; building is local and does not deploy anything:

```sh
PUBLIC_SITE_URL=https://safeimagetools-staging.raghu250407.workers.dev \
PUBLIC_DEPLOYMENT_ENVIRONMENT=staging \
PUBLIC_RELEASE_VERSION=local-test \
pnpm build:ci
```

Create a local database once if it does not exist, using your local PostgreSQL role:

```sh
createdb safeimagetools_local_test
```

Then start the runtime with a loopback-only database URL. Replace `LOCAL_PG_USER` with your local PostgreSQL role:

```sh
PREMIUM_TEST_PORT=4347 \
TEST_DATABASE_URL='postgresql://LOCAL_PG_USER@127.0.0.1:5432/safeimagetools_local_test?application_name=premium-test' \
pnpm dev:ux-review
```

Open the exact loopback origin printed by the server, for example:

```text
http://127.0.0.1:4347/white-background-maker
```

Use the same host and port in the browser. `localhost` and `127.0.0.1` are different cookie origins. Keep the terminal running while testing; press `Ctrl+C` to stop it. The default port is `4347`.

The runner refuses a database URL unless its host is loopback, its database name contains a `test` marker, and it includes `application_name=premium-test`. On startup it applies the checked-in migrations to this local database and clears image-job, image-budget, worker-crash, admission-state and rate-limit test data. Auth and billing records are not globally truncated. The image file store is memory-only and disappears when the process stops. The local ONNX model at `background-service/models/u2netp.onnx` is required.

This runtime is for local image and UI testing. It uses test-only auth credentials; Google OAuth against Google's real authorization service is not configured. Local checkout, checkout-status polling, billing portal and Dodo webhook requests return `503 local_billing_disabled`. The app cannot create a checkout or contact Dodo from this runtime. Use staging only for Google OAuth and billing verification.

## Which tools use an API?

| Feature | API use | What runs locally |
| --- | --- | --- |
| Background remover and background blur | Yes: `/api/images/create`, `submit`, `status`, `cancel`, `claim`, `render` and `download` | The local server runs the ONNX processor. In the deployed app, these tools upload the selected photo for processing. |
| Transparent, white, color and photo background pages | Yes: they reuse background removal through `/api/images/*` | After removal, background selection, color changes and compositing run in the browser. A replacement background photo is not uploaded. |
| Bulk background remover | Yes: it reuses the background-removal API for each eligible image | Queue UI, preview ZIP creation and downloads run in the browser; the local runtime processes each image. |
| Batch resize, compress, convert, crop and watermark | No image-processing API: the image operations and ZIP creation run in the browser. `/api/batch/credits` is used for authenticated per-item credit reservation/settlement when an eligible paid batch operation needs credits. | The actual image processing and ZIP work stays in the browser. |
| Everyday edit tools | No image API for compression, resize, crop, aspect-ratio presets, brightness/contrast, filters, format conversion, metadata tools, redaction and transforms. | The image is read and processed in the browser. |
| Account and session UI | Yes: Better Auth endpoints under `/api/auth/*`; account password setup uses `/api/account/set-password`. | Auth data is isolated in the local test database. Test email links are captured by the test runtime. |
| Pricing/account status | Read-only `/api/billing/plans` and authenticated `/api/billing/status` are served locally. | Local test database only. Checkout and provider-facing billing actions are disabled. |

So the answer is **yes for every feature whose code calls `/api/...`**: it needs an API-capable local runtime or the corresponding test mock. But not every tool sends an API request. Most regular editing tools are intentionally browser-only. A batch tool can be browser-only for image work while still making `/api/batch/credits` calls for credit accounting in eligible paid cases.

To check whether a feature needs the server, search its source for `/api/` inside `fetch` calls or inspect the shared clients `lib/image-client.ts` and `lib/batch/credits-client.ts`. A page opening successfully on the static preview does not prove its API-backed action works.

## Safe local smoke checks

With the runtime running, `GET /api/auth/get-session` should reach the local auth handler and return an unauthenticated session result. `POST /api/images/create` with an unsupported action should return a validation error from the local API, not a 404. `POST /api/billing/checkout` returns `503 local_billing_disabled` without contacting a payment provider. Do not use a real purchase flow for local verification.

The image tool does not upload a photo until the create request succeeds and the upload step begins. On port `4347`, any selected image used for a test is sent only to the local loopback runtime and held in its in-memory store. The static preview on port `4346` remains unchanged.

## Remote staging sessions

The staging backend runs only during temporary testing sessions. See [Temporary staging backend sessions](STAGING_SESSIONS.md) for starting/stopping it, the expiry watchdog, required staging-only credential, and Neon cost verification. Local tests continue using disposable Postgres.
