# Premium recovery UX audit — 12 October 2026

Scope: checkout return, pricing, account billing, sign-in errors and image-tool errors. Production remains unchanged.

| Finding | Change |
|---|---|
| Reconciliation stopped polling and told customers access was locked | Continue bounded confirmation checks, show “Don’t pay again”, add Check again and Contact us |
| Network, expired session and missing checkout all looked like payment delays | Separate retryable network failures, sign-in recovery, invalid/foreign checkout and completed failure |
| Polling ignored server retry timing | Honor 5–60-second retry hints; reconciliation checks every 30 seconds; preserve five-minute automatic limit and provider verification caps |
| Pricing could keep loading after failed catalog response | Resolve failed/invalid response to unavailable instead of leaving a disabled loading button |
| Provider/internal errors shown directly | Map known checkout codes to plain next steps; unknown messages use a safe generic fallback |
| Cancellation claimed no charge without verifying | Remove unverified charge claim |
| Failed Premium status check disabled HD without recovery | Add Check again beside the existing free preview; do not require another upload |
| Authentication errors leaked service text | Map common credential/verification errors and hide unknown service details |
| Image limits used budget/version language and lengthy wait arithmetic | Plain messages for daily limit, busy processing, monthly allowance and HD limits |

Payment confirmation still requires verified provider evidence. No access grant, provider retry cap or cost limit was relaxed. Manual Check again rechecks the same checkout and does not create another purchase.

Browser evidence covers desktop Chromium and 320px WebKit: delayed confirmation becomes confirmed without payment retry, manual recheck succeeds, failed checkout offers retry, HTTP 401 asks for sign-in missing checkout gives account guidance, and network failure/timeouts offer recheck and support without another payment. Targeted image tests also passed: revoked HD access immediately opens the paywall; failed account checks recover without reuploading and keep the free preview available. Strict candidate build passed.
