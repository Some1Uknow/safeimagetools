import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { enqueueAuthBackgroundTask } from "./auth-background-tasks.ts";
import { getDatabasePool } from "./db.ts";
import { isEmailPasswordEnabled, sendAuthEmail } from "./email.ts";
import { enforceAuthAttemptLimits, trustedRequestIp } from "./rate-limits.ts";
import { consumeVerificationToken } from "./verification-tokens.ts";

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required for the Premium auth runtime.`);
  return value;
}

function validateBaseUrl(value: string): string {
  const url = new URL(value);
  if (!new Set(["http:", "https:"]).has(url.protocol)) {
    throw new Error("BETTER_AUTH_URL must use HTTP or HTTPS.");
  }
  if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    throw new Error("BETTER_AUTH_URL must contain only the site origin.");
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new Error("Production authentication requires HTTPS.");
  }
  return url.origin;
}

const baseURL = validateBaseUrl(required("BETTER_AUTH_URL"));
const secret = required("BETTER_AUTH_SECRET");
if (Buffer.byteLength(secret) < 32) {
  throw new Error("BETTER_AUTH_SECRET must contain at least 32 bytes.");
}

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
  throw new Error("Both Google OAuth credentials must be configured together.");
}

const allowedReturnPaths = new Set([
  "/",
  "/advertise/portal",
  "/advertise/admin",
  "/background-remover",
  "/blur-background",
  "/account",
  "/pricing",
  "/sign-in",
]);

export function isAllowedAuthReturnPath(value: unknown): boolean {
  if (typeof value !== "string" || value.length > 256 || !value.startsWith("/") || value.startsWith("//")) {
    return false;
  }
  if (value.includes("\\") || /%(?:2f|5c|25)/i.test(value)) return false;
  try {
    const url = new URL(value, baseURL);
    return url.origin === baseURL && url.pathname === value && !url.search && !url.hash && allowedReturnPaths.has(url.pathname);
  } catch {
    return false;
  }
}

function returnPathsAreAllowed(body: unknown, path: string, query: unknown): boolean {
  const values = body && typeof body === "object" && !Array.isArray(body)
    ? body as Record<string, unknown>
    : {};
  for (const key of ["callbackURL", "callbackUrl", "redirectTo", "errorCallbackURL", "newUserCallbackURL"]) {
    if (!(key in values) || values[key] === undefined) continue;
    const value = values[key];
    const isResetPage = path === "/request-password-reset" && key === "redirectTo" && value === "/reset-password";
    if (!isResetPage && !isAllowedAuthReturnPath(value)) return false;
  }
  if (path === "/verify-email" || path.startsWith("/reset-password/")) {
    const callbackURL = query && typeof query === "object"
      ? (query as Record<string, unknown>).callbackURL
      : undefined;
    const isResetPage = path.startsWith("/reset-password/") && callbackURL === "/reset-password";
    if (!isResetPage && !isAllowedAuthReturnPath(callbackURL)) return false;
  }
  return true;
}

const emailPasswordPaths = new Set([
  "/sign-up/email",
  "/sign-in/email",
  "/send-verification-email",
  "/request-password-reset",
  "/reset-password",
  "/change-password",
  "/change-email",
  "/verify-email",
]);

function isEmailPasswordPath(path: string): boolean {
  return emailPasswordPaths.has(path) || path.startsWith("/reset-password/");
}

const rateLimitHooks = createAuthMiddleware(async (ctx) => {
  const path = ctx.path;
  const request = ctx.request;
  const browserMutationPaths = new Set([
    "/sign-up/email",
    "/sign-in/email",
    "/sign-in/social",
    "/sign-out",
    "/send-verification-email",
    "/request-password-reset",
    "/reset-password",
    "/change-password",
    "/change-email",
    "/update-user",
    "/link-social",
  ]);

  if (!isEmailPasswordEnabled() && isEmailPasswordPath(path)) {
    throw new APIError("FORBIDDEN", {
      message: "Email and password sign-in is unavailable.",
      code: "EMAIL_PASSWORD_DISABLED",
    });
  }

  if (request && browserMutationPaths.has(path)) {
    const origin = request.headers.get("origin");
    if (!origin || origin !== baseURL) {
      throw new APIError("FORBIDDEN", { message: "This request origin is not allowed." });
    }
  }

  if (!returnPathsAreAllowed(ctx.body, path, ctx.query)) {
    throw new APIError("BAD_REQUEST", { message: "Choose a supported return page." });
  }

  if (path === "/verify-email") {
    const token = ctx.query && typeof ctx.query === "object"
      ? (ctx.query as Record<string, unknown>).token
      : undefined;
    if (typeof token !== "string" || !(await consumeVerificationToken(token))) {
      throw new APIError("BAD_REQUEST", { message: "This verification link is invalid, expired, or already used.", code: "INVALID_TOKEN" });
    }
  }

  const limited = await enforceAuthAttemptLimits({
    path,
    email: (ctx.body as Record<string, unknown> | undefined)?.email,
    newEmail: (ctx.body as Record<string, unknown> | undefined)?.newEmail,
    ip: trustedRequestIp(ctx.headers ?? new Headers()),
  });
  if (!limited.allowed) {
    throw new APIError("TOO_MANY_REQUESTS", { message: "Too many attempts. Wait before trying again." });
  }
});

const auth = betterAuth({
  appName: "SafeImageTools",
  baseURL,
  basePath: "/api/auth",
  secret,
  database: getDatabasePool(),
  trustedOrigins: [baseURL],
  emailAndPassword: {
    enabled: isEmailPasswordEnabled(),
    requireEmailVerification: true,
    minPasswordLength: 12,
    maxPasswordLength: 128,
    autoSignIn: false,
    resetPasswordTokenExpiresIn: 15 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendAuthEmail({ to: user.email, url, kind: "reset", subject: "Reset your password" });
    },
  },
  emailVerification: {
    sendOnSignUp: isEmailPasswordEnabled(),
    sendOnSignIn: false,
    autoSignInAfterVerification: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendAuthEmail({ to: user.email, url, kind: "verify", subject: "Verify your email" });
    },
  },
  user: {
    changeEmail: {
      enabled: isEmailPasswordEnabled(),
      updateEmailWithoutVerification: false,
    },
  },
  account: {
    accountLinking: {
      enabled: true,
      disableImplicitLinking: true,
      allowDifferentEmails: false,
    },
  },
  session: {
    expiresIn: 7 * 24 * 60 * 60,
    updateAge: 24 * 60 * 60,
    cookieCache: { enabled: false },
  },
  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 60,
  },
  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            requireEmailVerification: true,
          },
        }
      : {},
  plugins: [],
  hooks: { before: rateLimitHooks },
  advanced: {
    ...(process.env.RAILWAY_API_ENABLED === "1" ? { ipAddress: { ipAddressHeaders: ["x-premium-client-ip"] } } : {}),
    backgroundTasks: { handler: enqueueAuthBackgroundTask },
    useSecureCookies: baseURL.startsWith("https://"),
    defaultCookieAttributes: {
      httpOnly: true,
      secure: baseURL.startsWith("https://"),
      sameSite: "lax",
      path: "/",
    },
  },
});

export { auth, baseURL };
