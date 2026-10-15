import DodoPayments from "dodopayments";

export class DodoClientConfigError extends Error {
  readonly code = "dodo_not_configured";

  constructor() {
    super("Dodo Payments is not configured.");
    this.name = "DodoClientConfigError";
  }
}

/** Explicitly selects the subscription provider environment. */
export function createDodoClient(
  env: Record<string, string | undefined> = process.env,
  { requireWebhookKey = false }: { requireWebhookKey?: boolean } = {},
): DodoPayments {
  const environment = env.DODO_PAYMENTS_ENVIRONMENT;
  const apiKey = env.DODO_PAYMENTS_API_KEY?.trim();
  const webhookKey = env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  if (
    !apiKey ||
    (environment !== "test_mode" && environment !== "live_mode") ||
    (requireWebhookKey && !webhookKey)
  ) {
    throw new DodoClientConfigError();
  }

  const baseURL = env.DODO_PAYMENTS_BASE_URL?.trim();
  const productionDeployment = env.PREMIUM_DEPLOYMENT_ENVIRONMENT === "production" || env.VERCEL_ENV === "production";
  if (productionDeployment && environment !== "live_mode") throw new DodoClientConfigError();
  if (baseURL && env.NODE_ENV !== "test") throw new DodoClientConfigError();
  return new DodoPayments({
    bearerToken: apiKey,
    webhookKey,
    ...(baseURL ? { baseURL } : { environment: environment, baseURL: null }),
    timeout: 10_000,
    // Subscription creation is a financial side effect. Retry only after a
    // provider idempotency contract has been verified for the configured account.
    maxRetries: 0,
  });
}
