# Specification 3 — completion evidence

Updated: 2026-10-10.

## Verdicts

- **Local: PASS.** Server-side removal and blur processing, bounded uploads/outputs, reservations, worker fencing/retries, local preview assets, HD rendering, and allowance behavior pass the disposable PostgreSQL integration suite and Chromium fixture harness.
- **Release: OPEN.** Private provider bucket policy/CORS, deployed worker limits, provider cost rates, and production-scale costs still require verification. The measured costs below are local estimates, not a guaranteed invoice cap.

## Implementation and local evidence

The API/worker pipeline now validates and snapshots uploaded images, runs the pinned U2Net ONNX model in one supervised native child, generates preview masks/assets and paid HD output, and applies attempt, timeout, artifact, and retention limits. Blur slider changes composite locally from the preview assets; paid HD render variants are authorized and bounded. Usage reservations are shared between removal and blur. Cleanup uses known object manifests rather than listing or purging the bucket.

The Chromium harness decoded all 11 local outputs: 10 background-removal fixtures and one blur fixture. Evidence and decoded output files are in [the fixture report](03-fixtures/results.json) and `03-fixtures/`. The model is `Heliosoph/u2net-onnx@7fc34de`, SHA-256 `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`; the input edge is 320 px. A separate browser quality session and resource benchmarks are recorded in `reports/background-quality-2026-10-10/` and the benchmark artifacts referenced by [the cost decision](05-cost-decision.md).

Quality review is mixed. Portrait, dog, product, bicycle, glass, group, and cat fixtures produced decodable outputs; some edges/subject retention need further tuning. The busy-scene fixture retained only 1.08% visible pixels, so this model is not reliable for every image and the tool should keep its review/retry affordances. Passing image dimensions alone is not a general quality claim.

| Command | Result |
|---|---|
| `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/premium_test_spec04_20261010?application_name=premium-test pnpm test:premium:03` | PASS — 16 integration checks, including concurrent reservations, render caps, failure recovery and cleanup behavior |
| `TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/premium_test_spec04_20261010?application_name=premium-test pnpm test:e2e:premium:03` | PASS — 11 decoded outputs in Chromium; local worker and deterministic storage harness |
| `pnpm check` | PASS — 169 files, no errors, warnings or hints at the then-current implementation checkpoint |
| `pnpm test:premium:05` | PASS — 3 test cases for fail-closed image budgets and account checkout allowlisting |

## Cost and constraints

At the measured 8 MP preview upper case, estimated variable cost is about **$0.00040 per job** from CPU, service egress and 24-hour output storage. This excludes model downloads/restarts, API/database activity, HD renders, failed retries, and provider fees; see [the cost decision](05-cost-decision.md) for assumptions and scenarios. Keep the free and paid admission budgets bounded, do not advertise 100/500-user capacity, and do not assert an 80–85% margin from this estimate.

The test harness uses deterministic local storage/provider doubles. It does not establish Railway resource behavior, real S3-compatible bucket enforcement, or production unit economics. Release remains held until those checks and Spec 5's remaining live acceptance gates pass.

Changes remain uncommitted; no paid resources or deployment were created.
