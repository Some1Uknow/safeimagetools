# Actual yearly payment repair — 12 October 2026

Dodo sandbox payment succeeded at 1999 USD cents, but local checkout remained pending after ten verification checks. The stopped staging worker left four signed events pending. Processing them revealed PostgreSQL error 23505: billing_subscriptions_one_unresolved_user_idx counted an ended cancelled monthly subscription as unresolved and blocked the new yearly subscription.

Migration 007 excludes cancelled historical contracts from the renewable-contract uniqueness index. The checkout guard still blocks cancelled contracts with unexpired paid access and blocks all renewable statuses even when their paid-through date is stale. No history was deleted or status fabricated.

Verification: 16 billing integration checks passed, including cancellation with future paid access blocked, ended cancellation followed by a new yearly paid subscription confirmed, historical records retained, and an active contract with stale paid-through still blocked. Applied migration to staging only. Four signed events processed successfully, no pending/dead inbox events remained. Actual Brave checkout showed “You’re all set. Premium is ready.” after reload. No new payment or production change was performed.

Production release must apply migration 007 before enabling checkout. Staging checkout acceptance cannot be called complete while its billing processor is stopped; the bounded staging worker is not a production operations design.

Actual Brave account verification: Premium yearly, next renewal October 12, 2027, 195/200 images remaining.
