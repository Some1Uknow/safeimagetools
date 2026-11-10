export function applyVercelPreviewDefaults(env: Record<string, string | undefined>): void {
  if (env.VERCEL_ENV !== "preview") return;

  if (!env.PUBLIC_SITE_URL?.trim() && env.VERCEL_URL?.trim()) {
    env.PUBLIC_SITE_URL = `https://${env.VERCEL_URL.trim()}`;
  }
  env.PUBLIC_DEPLOYMENT_ENVIRONMENT = "staging";
  env.PUBLIC_SPONSORSHIP_RELEASE_ENABLED = "false";
}
