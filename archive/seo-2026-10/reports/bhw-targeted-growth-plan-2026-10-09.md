# iluvimg: targeted BHW growth plan

Prepared 9 October 2026. Objective: qualified impressions, completed image tasks, and returning users. Monetization is deferred. Strategy sources below are exclusively BlackHatWorld; Search Console and Mixpanel supply first-party measurements, not strategy advice. This is a prepared implementation plan; campaigns, purchases, and production deployment have not occurred.

## Evidence that changes the priorities

Search Console final page rows, 9 September–6 October: 765 summed page impressions and 2 clicks; homepage contributes 711 impressions (92.9%). This is a page-row aggregate, not an independently queried site-level total. Homepage queries predominantly contain iloveimg variants; they do not establish demand for a distinct new brand.

Current URL inspections: /compress-image, /compress-image-to-50kb, /resize-image, and /crop-image-3x4 report Crawled—currently not indexed. These four allow indexing and crawling, fetch successfully, and have matching declared/selected canonicals. /webp-to-jpg is unknown to the index. This does not establish why indexing failed or imply a permanent state.

Mixpanel, 2–8 October, one-hour ordered funnel, unique recorded identities:

| Tool | Viewed | Loaded image | Exported | Downloaded | View→download |
|---|---:|---:|---:|---:|---:|
| Compression | 26 | 21 | 18 | 18 | 69.2% |
| Resize | 23 | 20 | 13 | 11 | 47.8% |
| Editor | 22 | 15 | 10 | 8 | 36.4% |
| 50KB compression | 8 | 5 | 4 | 4 | 50.0% |
| 3:4 crop | 11 | 8 | 5 | 5 | 45.5% |
| Generic crop | 11 | 9 | 2 | 2 | 18.2% |

Overall 130→104→66→60. Desktop 44/74 completes versus mobile 16/56. This is a diagnostic gap, not proof of a mobile defect. chatgpt.com-tagged identities account for 60 starts and 26 completions; tagging alone does not verify genuine AI referrals. Raw download events total 233, so event counts must not substitute for unique completions.

Every queried download lacks hostname, environment, staff/QA marker and schema version. Recent downloads also lack session/task/export identifiers. Production's fetched analytics asset lacks the new schema fields already present locally; persistence is enabled. Counts can include testing and cannot yet establish acquisition economics. Absence of export_failed among available events is not evidence that exports never fail.

Live feature boundary: promote current free single-image tools. Compression accepts JPG/PNG/WebP input and exports JPEG/WebP. Do not advertise target-size PNG output, guaranteed exact bytes, unlimited batch, lossless compression, or unreleased paid/AI capabilities.

## The bet

Allocate production effort 50% to compression, 30% to resize/form tasks, 20% to format conversion experiments. Avoid a large new-page rollout until existing useful tool pages show indexation and independently attributable usage. Distribution should acquire users immediately while contextual links and stronger pages test the authority/indexation hypothesis.

Five landing targets: /compress-image; /compress-image-to-50kb; /resize-image; /guides/how-to-resize-photo-for-a-form; /webp-to-jpg. The guide route is verified in the local registry; check production response before publishing. Crop is a retention/UX investigation rather than the first acquisition expansion.

## Days 1–3: make the measurement usable

1. Review and release the existing analytics changes independently from unrelated dirty-tree work. Validate staging and production: hostname, environment, explicit staff flag, schema version, persistent anonymous identity, session_id, task_attempt_id, export_id, landing path, first/session source and campaign. Never record uploaded files or image contents. Count one export_id once; count successful task sessions separately from clicks.
2. Exclude explicitly marked staff, QA and nonproduction traffic. Do not classify missing historical staff flags as clean users. Preserve the old baseline with that limitation, then collect seven complete days of clean data.
3. Give distribution links source/medium/campaign/content tags, e.g. medium/article/bhw_growth_202610/50kb_01. Record external placement URL, publication date, landing page and unique creative ID. Contextual SEO links can use clean canonical URLs; distinguish their referral results using referrer/placement reporting where possible.
4. Reproduce the mobile upload→edit→export path on compression, resize and crop. Capture failure reason and step duration. Fix a demonstrated failure; do not assume the desktop/mobile difference alone proves a code bug.

## Days 4–10: make five pages worth linking to

For compression and 50KB, create three original, reproducible examples from owned/public-domain fixtures. Record original bytes, dimensions, output bytes, format, settings and observed quality tradeoff. Explain what happens if the size target requires smaller dimensions; label measured examples as examples, not guarantees. Include an actual usable tool above the explanatory content.

For resize/form tasks, show width×height and file-size constraints as separate steps: resize→compress→download. Cite an actual form requirement only if independently checked; otherwise present a generic worked example. For WebP conversion, demonstrate a real output and explain transparency behavior verified in the app.

Apply BHW's reverse-silo idea: relevant guide→tool, tool→related problem guide, and guide→next useful tool. Do not add every possible tool link to every page. Strengthen existing navigation into these pages and keep one canonical destination per intent. Publish original explanations, not paraphrased competitor copy.

Sources: [BHW on-page example](https://www.blackhatworld.com/seo/guide-full-example-of-how-to-do-on-page-seo.1251425/), [reverse squared silos](https://www.blackhatworld.com/seo/guide-reverse-squared-virtual-silos-new-technique.1514798/), [indexation recovery discussion](https://www.blackhatworld.com/seo/anyone-recovered-from-crawled-currently-not-indexed.1819670/). These support the tactics as forum recommendations, not proof that these changes cause indexation.

## Days 8–30: 24 useful distribution pieces

Produce 8 Medium articles, 6 LinkedIn articles/posts, 4 demonstration videos, and 6 substantive community contributions where promotion is permitted. Use real product/founder profiles. Each piece solves a different task and links to its matching tool, rather than rewriting the same review 24 times. Queue is provided separately; community replies require an actual relevant discussion, not invented questions or accounts.

Lead angles: rejected 50KB upload; reducing screenshot size; resize and compress for a form; transparent PNG versus JPEG tradeoff; WebP file a legacy editor cannot open. Open with the problem, show the workflow and measured example, then link the exact tool. No homepage-only CTA. Reuse the demonstration fixture, but write platform-appropriate content.

BHW GEO source: [reported 800+ citation journey](https://www.blackhatworld.com/seo/guide-how-i-grew-my-apps-ai-visibility-from-zero-to-800-citations-in-under-4-months.1822557/) and [later follow-up](https://www.blackhatworld.com/seo/guide-how-i-grew-my-apps-ai-visibility-from-zero-to-800-citations-in-under-4-months.1822557/page-2). The author describes distributed articles, listicles and repeated product mentions; the figures are self-reported and not an iluvimg forecast. Their later Reddit deletion complaints make community dependence unattractive.

Publish comparisons only after testing the named products, with fair limits and dated screenshots/results. Consistent name, domain and current features help external passages describe the same entity. Build a 24-question monitoring set: 8 compression, 8 resize/forms, 8 conversion. Three independent runs per question per week on available answer engines, fixed locale/model where possible. Log recommendation, citation URL, position and date. Separate citation visibility, tracked AI referrals and completed tasks; they are different outcomes. No AI-engine measurements have yet been performed in this work.

## Days 10–45: buy small amounts of relevant authority, if allocated

First wave: obtain inventory and quotes for 4–6 contextual placements, split across compression and resize/form content. Hold WebP unchanged initially as a rough comparison, recognizing different intents prevent a clean causal test. Use one clear placement date per page; do not simultaneously add PBN links, redirects and tiers to that page.

Inspect the exact referring URL before deciding: topical fit, live indexed article, independent evidence of visitors, stable publishing history, natural in-content link, competing outbound links, tenure/removal terms, and total cost. DR screenshots and claimed traffic are not enough. For niche edits, prefer maintained articles whose new paragraph actually improves the workflow. For guest posts, require an original useful tutorial and indexable final URL.

Marketplace leads, not endorsements: WhiteDigitals, linkforge and Cool12 appeared in [BHW SaaS guest-post request](https://www.blackhatworld.com/seo/wtb-saas-guest-post-sites-dr30-5k-traffic.1822481/). No inventories, current prices, ownership claims or outcomes have been verified. Prepared inquiry appears in the drafts file; none has been sent.

Source: [guest posts versus niche edits](https://www.blackhatworld.com/seo/guest-posts-vs-niche-edits-which-gives-you-better-long-term-seo-value.1847354/). Paid placements may lose value, disappear, or damage search performance; evaluate them as experiments rather than guaranteed assets.

## Aggressive experiments, in order

| Experiment | Concrete execution | What could pay off | Exposure and stopping rule |
|---|---|---|---|
| Parasite/tutorial placement | 2–3 unique task tutorials on established publishers; deep-link to the matching live tool | Existing audience and discoverability can deliver usage before our own tool indexes | Stop buying the same audience after two placements produce no attributable completed tasks in 30 days; evaluate indexing separately |
| Small PBN trial | 2–3 contextual rented links to one selected existing tool; record dates and removal control | Concentrated link authority might improve discovery/ranking | Use a page with a frozen content baseline; pause expansion if it remains unindexed after 28 days or visibility deteriorates. Harm can affect the domain, not only the page |
| Expired-domain trial | At most one topically relevant domain after history/backlink review; restore useful old pages and map genuinely equivalent URLs | Existing relevant links might transfer discovery/authority | No purchase on DR alone; no blanket redirect of unrelated URLs; record a separate intervention window. No value transfer is guaranteed |
| Tiered-link trial | One bounded batch to a selected external tutorial, not core tool URLs | Might strengthen an external placement's visibility | Defer until tier-one placement has measurable value; do not scale on link-count reports |
| CTR manipulation | Defer while target pages lack stable indexation and real query impressions | BHW reports conflicting anecdotal ranking responses | No present evidence of a suitable target; polluting acquisition metrics would impair this plan |

Sources: [parasite discussion](https://www.blackhatworld.com/seo/is-parasite-seo-still-alive-in-2026-or-too-risky-now.1804871/), [PBN improvements](https://www.blackhatworld.com/seo/advanced-pbn-improvements-that-are-actually-working-in-2026.1807949/), [expired-domain mappings](https://www.blackhatworld.com/seo/best-way-to-handle-expired-domain-301s-for-new-sites-in-late-2026.1837473/), [tiered automation discussion](https://www.blackhatworld.com/seo/how-do-you-scale-tiered-link-building-using-automated-tools-like-gsa-or-scrapebox-without-penalties.1704497/), [CTR positive anecdote](https://www.blackhatworld.com/seo/how-long-for-real-ctr-manipulation-to-kick-in-and-how-many-clicks-do-you-need-a-case-study.1543810/), [CTR no improvement anecdote](https://www.blackhatworld.com/seo/despite-ctr-manipulation-the-ranking-doesnt-get-any-better.1643500/).

## Weeks 5–12: scale evidence, not volume

Weekly dashboard: clean successful task sessions by landing/tool/source/device; source→load→export conversion; repeat use within 7/28 days; final GSC nonbrand tool impressions and clicks; inspected target URLs; AI citations and tracked referrals; hours/cost per acquired successful session. A click or citation without tool use is an intermediate result.

Day 30 goal, not forecast: 50 new externally attributable successful task sessions, clean measurement, at least two of five targets indexed, and one distribution angle worth repeating. Day 60 goal: triple the first clean week's successful sessions and identify two repeatable acquisition channels. Day 90 goal: sustained growth in successful sessions and returning users; only then expand proven intent clusters/locales. Lack of indexation after 28 days triggers a fresh page-specific diagnostic, not automatically more links.

Use 50 task starts per channel as a screening threshold and 20 per creative where available; these are operational thresholds, not statistical significance. Tiny samples may reveal obvious failures but cannot rank close-performing channels reliably. For links, allow 6–8 weeks for a portfolio review if no acute deterioration; low immediate referral volume does not prove zero SEO effect.

The mobile gap suggests a useful conditional calculation: if 56 mobile starts matched desktop's observed 59.5% completion, they would produce about 33 completions versus 16. The difference of roughly 17 is a scenario, not a forecast or evidence that a fix can recover it.

Spend is unallocated. The free distribution track can begin with editorial time. A possible first paid test envelope is $300–600 across verified placements, but neither this figure nor full autonomy constitutes an executed purchase. Obtain real quotes before assigning costs. Do not use paid clicks or bots to satisfy usage goals.

## Prepared assets and limitations

- baseline.json: saved query results and URL inspections, with source timestamps/windows.
- campaign-queue.csv: 24 planned creative briefs and tagged destinations.
- distribution-drafts.md: article/video/inventory request drafts; publish only after replacing measured-result placeholders.
- GOOGLE-API-REPORT-iloveimg.fun.md: first-party search summary.

Computer Use initialization failed with `Sky Computer Use native pipe startup failed`; no live UI test is claimed. Mixpanel and connected Search Console worked. The local SEO CLI credential configuration was absent, but the authenticated connector supplied search data. Existing source changes were left untouched. No outreach, external posts, link purchases or production deployments were made. BHW content informs hypotheses; it does not establish guaranteed returns.
