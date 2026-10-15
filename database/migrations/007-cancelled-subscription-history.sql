-- Cancelled subscriptions are historical contracts, not renewable subscriptions.
-- Checkout still blocks a cancelled contract with an unexpired paid period.
DROP INDEX billing_subscriptions_one_unresolved_user_idx;
CREATE UNIQUE INDEX billing_subscriptions_one_unresolved_user_idx
  ON billing_subscriptions (user_id)
  WHERE provider_status IN ('pending', 'active', 'past_due', 'on_hold', 'paused');
