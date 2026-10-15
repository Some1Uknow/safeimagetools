# Specification 4 — completion evidence

Updated: 2026-10-10.

## Verdicts

- **Local: PASS.** Premium image flows, downloadable previews, responsive browser coverage, the 100-image batch path, and the existing batch/mode regressions pass in local test environments.
- **Release: OPEN.** The browser runs use a disposable database, deterministic object storage, and a local worker. They do not validate production storage policies, deployment behavior, or provider capacity.

## Local implementation and evidence

The blur preview now falls back to a three-pass CPU box blur when a browser canvas does not support CSS `filter`; browsers that support canvas filtering continue to use that path. `tests/image-preview.test.ts` covers constant-color preservation, blur spread, alpha preservation, strength handling, and invalid inputs. The WebKit fallback allowed the required desktop, mobile, and 320-pixel preview journeys to complete.

| Command or browser flow | Result |
|---|---|
| `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/premium_test_spec04_20261010?application_name=premium-test pnpm test:premium:04` | PASS — 3 integration checks for plan configuration, the 100-file subscription/legacy batch limit, and disabled legacy checkout |
| `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/premium_test_spec04_20261010?application_name=premium-test pnpm test:e2e:premium:04` | PASS — Chromium Premium HD and 100-file batch journey; Firefox and WebKit desktop; Chromium and WebKit mobile; Chromium and WebKit at 320 pixels; no uncaught page errors |
| Visible Brave remover flow on the test-only local runtime | PASS — downloaded and decoded a 682 × 1,024 transparent PNG |
| Visible Brave blur flow on the test-only local runtime | PASS — downloaded and decoded a 900 × 675 PNG; blur preview was ready and exposed the local strength slider |
| `pnpm exec playwright test tests/e2e/background-mode.spec.ts tests/e2e/batch.spec.ts` | PASS — 146 passed and 16 skipped across the configured desktop, mobile, small-screen, and landscape projects |
| `PUBLIC_SITE_URL=https://www.iloveimg.fun pnpm build` | PASS — 170 checked files, no lint/check issues, logic/SEO suites, 70 generated routes, and static/content/tool/resize output validation |

The visible Brave flows used the test-only `dev:premium:brave-smoke` server and public local fixtures. Both downloads were verified as PNGs outside the repository. The server refreshes only the disposable test worker heartbeat during an interactive smoke; it does not change production readiness rules.

Saved browser evidence:

- [Chromium background-remover preview](04-remover-preview-chromium.png)
- [Chromium Premium blur HD result](04-blur-hd-chromium.png)
- [WebKit 320-pixel remover](04-320-webkit-background-remover.png)
- [WebKit 320-pixel blur](04-320-webkit-blur-background.png)

Premium batch testing accepted exactly 100 small images. The ordinary browser batch regression suite passed with its configured project skips. This is local functional evidence; it does not represent a production concurrency or capacity claim.

No deployment, paid resource, or live charge occurred. Changes remain uncommitted.
