// Show useful next steps without exposing provider or implementation errors.
export function checkoutErrorMessage(body?: unknown): string {
  const code = (body as { error?: { code?: string } } | undefined)?.error?.code;
  if (code === "already_subscribed") return "You already have Premium. Manage your plan in your account.";
  if (code === "checkout_already_open") return "A checkout is already open. Finish it or check your account before starting again.";
  if (code === "email_not_verified") return "Verify your email before continuing.";
  if (code === "checkout_disabled" || code === "checkout_account_not_approved") return "Premium isn’t available for this account yet.";
  if (code === "invalid_plan") return "Choose monthly or yearly to continue.";
  if (code && ["customer_reconciliation_required", "checkout_reconciliation_required", "customer_setup_unknown", "checkout_outcome_unknown", "checkout_not_reusable"].includes(code)) return "We need to check your earlier checkout. Don’t pay again. Contact us for help.";
  return "We can’t open checkout right now. Try again shortly.";
}
