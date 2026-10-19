# Production checkout availability correction

19 October 2026.

The live Premium pricing page displayed "Premium isn’t available yet" and disabled Subscribe for an ordinary verified account. Production had `PREMIUM_CHECKOUT_ENABLED=true` but its checkout account allowlist did not include general verified customers. This was a deployment configuration regression from the earlier public rollout.

Corrected only `PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST` to `*` in Railway project `de0f4398-baa6-4d1a-8d8c-9a36b41fafff`, production environment `f96d7dbe-6b7f-49ae-8249-fe747561357f`, service `1077bf9c-9ed4-417f-b635-a355e0ad8616`. Deployment `cefb4a74-aa37-4fd7-b902-b9440b038298` completed SUCCESS. Verified-email requirements, payment verification, prices and subscription entitlements remain enforced.

Evidence:

- The actual application availability helper failed for an ordinary verified customer with the previous production configuration and passed with the corrected configuration. Secret values were not printed.
- Both live subscription products passed the application's product validator.
- The active Dodo webhook points to `https://safeimagetools.com/api/dodo-webhook` and is enabled.
- In the existing signed-in Brave session, the disabled Subscribe button became enabled and the unavailable message disappeared.
- The yearly Subscribe action opened a real hosted Dodo checkout at the configured $19.99 annual base price. No payment information was entered or payment submitted. Checkout was cancelled and returned to the pricing page with Subscribe enabled.
- Added a regression case to `tests/premium/runtime-config.test.ts` covering ordinary verified customers, anonymous/unverified customers, disabled checkout and canary-only configuration. All five tests in that file passed.

This verifies checkout initiation and cancellation. It does not claim a new paid transaction or bank settlement.
