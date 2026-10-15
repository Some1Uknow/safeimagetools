# Premium cost decision — 2026-10-10

## Verdict

**Local model: complete. Release decision: HOLD; checkout and image processing stay off.** The measured image path is inexpensive at the observed fixture sizes, but the actual Railway, database, backup, and Dodo bills are not available in this workspace. The public cost limits are reservations and admission controls, not invoice ceilings. The 200-success allowance must not be sold broadly until the image-byte reservations, the 1,000-job retention ceiling, and the provider invoice are reconciled against a real launch cohort.

No paid infrastructure, provider plan, live payment, or deployment was created for this decision.

## Evidence and unit rates

The local benchmark used U2NetP ONNX revision `Heliosoph/u2net-onnx@7fc34de` (Apache-2.0). It measured 30 warm samples across ten public fixtures: 271 ms p50 / 394 ms p95, with 0.294 / 0.440 process CPU-seconds p50 / p95. The 8 MP stress input measured 1.071 seconds, 1.096 CPU-seconds, 8,219,224 retained artifact bytes, and 971.1 MiB peak model-process RSS. The separate parent-plus-child idle sample measured 633.9 MiB. The 1,605 MiB idle-plus-stress figure is a conservative sum across different runs, not a simultaneous container measurement.

Current Railway public rates are $0.00000772 per vCPU-second, $0.00000386 per GB-second, $0.05 per GB of service egress, and $0.015 per GB-month in object storage. Bucket API operations and direct bucket egress are free, but service uploads to a bucket count as service egress. Pro has a $20 monthly minimum with $20 of usage credits; Hobby has a $5 minimum/credit and is presented for hobbyist projects. [Railway pricing](https://railway.com/pricing) · [Bucket billing](https://docs.railway.com/storage-buckets/billing)

The one-worker idle sample implies about $6.20/month of RAM at Railway's current rate, before CPU, database, logs, and any other services. This is an estimate from local RSS, not a Railway meter reading. The configured 2 vCPU / 2 GiB ceiling is capacity headroom, not a fixed charge. Keep one replica.

For one conservative measured-size preview job, assume the worker writes every measured artifact except the 480,149-byte browser upload back to the bucket. That gives 7,739,075 service-egress bytes. Apply 1.096 measured CPU-seconds and 24-hour retention to all 8,219,224 bytes:

| Component | Calculation | Cost per 8 MP preview job |
|---|---:|---:|
| CPU | 1.096 s × $0.00000772 | $0.00000846 |
| Service egress | 7,739,075 B ÷ 1,000,000,000 × $0.05 | $0.00038695 |
| Bucket retention | 8,219,224 B ÷ 1,000,000,000 × $0.015 ÷ 30 | $0.00000411 |
| **Measured-size estimate** | Sum above | **$0.00039952** |

This estimate deliberately uses the largest measured fixture for every job. It excludes HD renders, retry/failure CPU, API/database usage, service startup, and any tax on infrastructure bills. HD render output size was not benchmarked at the 8 MP ceiling. Direct user downloads use the bucket's free egress; each worker write still incurs service egress.

At that measured-size rate, preview work is about $7.99 for 20,000 jobs (100 accounts × 200 successes) and $39.95 for 100,000 jobs (500 × 200). The current $30/month all-image budget therefore does not cover the 500-account scenario even before HD variants and retries. The 100-account arithmetic leaves about $22 for those omitted items, but it is not a launch approval: maximum-resolution HD bytes and the actual worker bill still need measurement.

The global 1,000 retained-job limit with 24-hour result retention is another throughput constraint. A smooth 100-account/full-allowance month averages about 667 jobs/day before retries and free work; 500 accounts averages about 3,333/day. The latter exceeds the current retained-job ceiling even if the dollar budget were raised. The 20-job pending queue and one serial model child also require a controlled load test before a cohort size can be promised.

## Provider and sales-cost scenarios

The Vercel dashboard handoff identifies the current production site team as Hobby. Vercel's current policy restricts Hobby to personal, non-commercial use; Pro currently starts at $20/month and includes $20 in usage credit. A commercial Premium release therefore needs an eligible plan on the existing `some1uknows-projects/fast-edit-fully-client-side-image-editor` project. Do not create a duplicate project. The actual incremental Vercel charge depends on the existing account's seats and usage. [Vercel Hobby policy](https://vercel.com/docs/plans/hobby) · [Vercel pricing](https://vercel.com/pricing)

If a separate Vercel Pro subscription and Railway Pro workspace were both required, the current plan minimums total $40/month before usage exceeding included credits, database, backups, taxes, or other services. This is a planning floor, not the actual monthly total: Railway workspace status and shared-service usage were not inventoried, and the Vercel billing account must confirm its seat/credit details.

Dodo's public pricing page lists US card processing at 4% + $0.40, an international surcharge of 1.5%, subscription pricing that shows both `+0.5%` and `0.7% per transaction`, a 0.5% Tax Management line, a $1 refund fee, a $30 dispute fee, a possible $5 payout fee below $1,000, standard FX on non-USD settlements, and $25 USD SWIFT payouts for non-US businesses. The public page does not make the subscription/tax fee layers or the exact tax-inclusive fee base clear enough to treat as the merchant's final quote. Use the higher sensitivity band below, and verify it against the Dodo account/invoice before launch. [Dodo Payments pricing](https://dodopayments.com/id/pricing)

For planning, use the gross customer charge `G` including any tax collected at checkout. The domestic card sensitivity range is `4.5%–5.7% × G + $0.40`; the international range is `6.0%–7.2% × G + $0.40`. The lower edge includes card plus the stated 0.5% subscription surcharge. The upper edge also treats the separately displayed 0.7% transaction and 0.5% tax-management lines as additive. These are sensitivity bounds, not a claim about Dodo's actual invoice. The examples below use the listed price as `G`; if checkout adds tax, replace it with the tax-inclusive amount.

| Scenario | Gross collected | Domestic fee range | International fee range | Monthly gross equivalent |
|---|---:|---:|---:|---:|
| 100 monthly accounts | $699.00 / month | $71.46–$79.84 / month | $81.94–$90.33 / month | $699.00 |
| 500 monthly accounts | $3,495.00 / month | $357.28–$399.23 / month | $409.70–$451.64 / month | $3,495.00 |
| 100 annual accounts | $4,900.00 / year | $260.50–$319.30 / year | $334.00–$392.80 / year | $408.33 |
| 500 annual accounts | $24,500.00 / year | $1,302.50–$1,596.50 / year | $1,670.00–$1,964.00 / year | $2,041.67 |

The fee range is before refunds, disputes, payout/FX, and taxes. Annual figures are spread over 12 months for comparison; the actual $49 charge and its fees occur upfront. No recovery/dunning campaign is enabled in this forecast; successful-recovery services carry additional fees on recovered revenue.

## Launch controls selected

1. Keep `PREMIUM_CHECKOUT_ENABLED=false` and `PREMIUM_IMAGE_PROCESSING_ENABLED=false` in production until live configuration and invoice checks pass. Current public defaults `$5/month` free and `$30/month` all-image remain development/controlled-launch budgets, not evidence of 100 or 500 accounts of capacity.
2. When a controlled sandbox/authorized pilot is approved later, require a server-side list of exact verified account IDs. Do not treat a public checkout flag alone as a canary gate. An explicit `*` allowlist is reserved for general checkout after launch acceptance.
3. Before selling the 200-job allowance, measure 8 MP HD and three distinct blur outputs, write/download bytes and retries in a provider-sized 2 vCPU / 2 GiB service, then set reservation rates high enough to cover the admitted paths. Measure the actual Railway meter and 24-hour bucket occupancy. Keep the global 1,000 retained-job ceiling in the same capacity calculation.
4. Do not advertise a supported 100- or 500-account cohort under current limits. At 500 accounts, the measured-size estimate alone is about $39.95/month and average full-allowance throughput is above the retained-job ceiling. At 100, measured-size previews are about $7.99/month, but the omitted HD, retry and fixed-service costs remain release blockers.
5. No 80–85% margin claim is made. Revenue in the scenario table is gross; the fee and variable-cost estimates are not a reconciled merchant statement.

## Inventory still required for release

Record owners, current plan, monthly fixed cost, included credits, actual increment, hard-cap scope, and recovery details for the existing Vercel team/project, Railway workspace/services/MCP/database/bucket, PostgreSQL provider/pooler/backups, logs, Dodo payout/FX/tax, and any paid support or email service. The current Vercel Hobby plan is a known commercial-use blocker. Railway and database account states were not accessible for a cost inventory. Do not set a workspace hard cap until all shared services affected by it are identified.

No actual production bucket, managed database, Dodo sandbox product, payment or transaction, or platform cap was created or changed during this decision.


## Follow-up decision — 2026-10-11

The owner authorized backend cost optimization and ads for free users beginning after the first settled live paying customer. Sandbox purchases do not count. This is a follow-up milestone, not a reason to relax existing admission caps or assume future ad income. Premium stays ad-free. Measure actual provider bills, payment fees, paid/free usage and completion rates; recalculate margins before activating the proposed $2/month or $20/year pricing. Current product prices and allowances are unchanged. See [CONTRACTS.md](../CONTRACTS.md#cost-follow-up-after-first-paying-customer).

## Approved price revision — 2026-10-12

The owner approved **$1.99 monthly and $19.99 yearly**. The yearly UI shows **$1.67 per month, billed annually at $19.99**, saving 16.3% against twelve monthly payments. The shared contract is 199/1999 USD cents. No introductory discount is enabled. Both existing sandbox catalog products have been updated; old subscription/payment evidence retains its original prices. Product edits do not automatically reprice existing subscriptions.

Earlier $6.99/$49 revenue and margin scenarios in this document are historical and superseded for the launch decision. Keep the 200-success monthly allowance unless separately approved. Verify the merchant's actual fee schedule before live launch. For sensitivity only, a $0.40 fixed fee alone uses 20.1% of a $1.99 payment; even before the percentage fee or hosting, that rules out an 80–85% monthly contribution margin under that fee structure. Annual billing spreads the fixed fee across twelve months. Production fixed costs, HD writes, retries and free usage still need a funded capacity decision.

Reference: [Dodo public pricing](https://dodopayments.com/id/pricing). This is not a reconciled merchant statement or an infrastructure invoice cap. Backend optimization and ads start after the first settled live customer, and unmeasured ad income is not counted now.
