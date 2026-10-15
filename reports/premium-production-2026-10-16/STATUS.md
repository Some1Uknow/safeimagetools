# Premium production rollout — 16 October 2026

Production deployment is authorized by the owner. Public checkout remains disabled during verification; no live charge has been made.

## Verified complete

- Dodo Live dashboard: product, personal and bank verification approved; Live payments active. Supplied dedicated production key authenticated.
- Live products: monthly pdt_0NpoLbvINZxc7lS4PrBvN ($1.99), yearly pdt_0NpoLbx5OfAvS12SNPj1g ($19.99). USD, tax-exclusive, no trial/PPP/discount, monthly/yearly frequency, ten-year total term. Application live-product validator passed.
- Signed Dodo webhook ep_3Kk9Clmi9j7M3vTm67o0xZ0VJm7 registered for https://www.iloveimg.fun/api/dodo-webhook. Endpoint delivery verification follows website deployment.
- Railway workspace $10 hard cap explicitly approved and applied; current cycle started October 13. Shared MCP and other projects can stop at the cap. No plan upgrade.
- Separate production database iluvimg_premium_prod, restricted runtime role (no create-role/create-database/superuser, connection limit 20), verified TLS. Existing Neon Free compute/project is shared with staging; database, credentials and rows are separate. Server reports max_connections 112.
- Migrations 001–007 applied. Private PostgreSQL 18 dump 78,502 bytes restored to premium_restore_test_20261016; 29 public tables and all seven migration names/checksums match. No production users yet at verification. Scratch restore DB retained for inspection. Backup is ignored and local, not an automatic ongoing backup guarantee.
- Private production Railway bucket ee74fa0e-562b-438d-b894-af737c61624b, Singapore. CORS only https://www.iloveimg.fun. Signed read 200, anonymous read 403, smoke object deleted. Separate from staging/MCP storage.
- Dedicated production worker 1077bf9c-9ed4-417f-b635-a355e0ad8616 in project de0f4398-baa6-4d1a-8d8c-9a36b41fafff / production environment f96d7dbe-6b7f-49ae-8249-fe747561357f. Deployment 2b3b1de4-6652-4bc6-9b87-66a55590a773 SUCCESS. One replica, one CPU, 2,000,000,000-byte memory limit, Singapore, three failure restarts, continuous normal command. Database heartbeat fresh and model ready. MCP untouched.
- Production-only auth/database/storage/live-Dodo runtime settings installed in Vercel and worker; email/password disabled. Checkout and image admission disabled pending canary.
- Candidate rebuilt on current main 22422753cb9a5366b37ea4bcfb10b27892f574b2, preserving localization and shipped compression correction. Legacy Batch Pass runtime/receiver excluded; no MCP/batch feature paths in staged release. Credential comparison scan found no saved credentials in release files. Root checkout/index preserved.
- Complete candidate build passed. Fresh database Premium checks: 50 passed. Shared cache checks passed Chromium desktop, Firefox 390px and WebKit 320px. Billing recovery UX passed Chromium/WebKit. Image preview regression passed all 27 cases, including 8 MP and zero stored paid previews.

## Remaining launch steps

1. Separate production Google OAuth client created by owner; JSON saved privately, exact canonical callback verified and credentials installed. Confirm project consent audience/publishing status.
2. Install Google client values; deploy reviewed website with checkout off; verify canonical HTTPS Google success/cancel/logout and cookies.
3. Verify live signed webhook delivery and continuous inbox consumption. Enable checkout only for owned verified tester IDs; run owner-authorized live purchase, automatic entitlement, HD downloads in both tools, portal/cancellation/refund policy. Owner performs final live payment action.
4. Verify outage/queue/cleanup behavior on the hosted runtime, then open general sales after critical smoke tests pass. Record actual live results without substituting local grants.

Backend optimization, ads and extended margin studies remain deferred until the first settled paying customer by owner decision. The $10 platform hard cap is emergency containment, not a funded promise of all customer allowances or an 80–85% margin.
