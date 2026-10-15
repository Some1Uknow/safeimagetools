import { createHmac } from "node:crypto";
import type { PoolClient } from "pg";
import { runInTransaction } from "./db.ts";

export interface RateLimitRule {
  scope: string;
  identity: string;
  limit: number;
  windowSeconds: number;
}

let lastCleanupAt = 0;

function keyHash(scope: string, identity: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 bytes.");
  }
  return createHmac("sha256", secret)
    .update(`${scope}\0${identity}`)
    .digest("hex");
}

function alignedWindow(nowMs: number, seconds: number): Date {
  return new Date(Math.floor(nowMs / (seconds * 1_000)) * seconds * 1_000);
}

async function pruneExpired(client: PoolClient, nowMs: number): Promise<void> {
  if (nowMs - lastCleanupAt < 60_000) return;
  lastCleanupAt = nowMs;
  await client.query(
    `DELETE FROM application_rate_limit
     WHERE id IN (
       SELECT id FROM application_rate_limit
       WHERE expires_at <= to_timestamp($1 / 1000.0)
       ORDER BY expires_at
       LIMIT 100
     )`,
    [nowMs],
  );
}

export async function consumeRateLimits(
  rules: readonly RateLimitRule[],
  nowMs = Date.now(),
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  if (rules.length === 0) return { allowed: true, retryAfterSeconds: 0 };
  return runInTransaction(async (client) => {
    await pruneExpired(client, nowMs);
    let retryAfterSeconds = 0;
    for (const rule of rules) {
      const start = alignedWindow(nowMs, rule.windowSeconds);
      const hash = keyHash(rule.scope, rule.identity);
      const result = await client.query<{ count: number }>(
        `INSERT INTO application_rate_limit
           (scope, subject_hash, window_started_at, request_count, expires_at)
         VALUES ($1, $2, $3::timestamptz, 1, $3::timestamptz + interval '48 hours')
         ON CONFLICT (scope, subject_hash, window_started_at)
         DO UPDATE SET request_count = application_rate_limit.request_count + 1
         WHERE application_rate_limit.request_count < $4
         RETURNING request_count AS count`,
        [rule.scope, hash, start, rule.limit],
      );
      if (result.rowCount === 0) {
        const secondsIntoWindow = Math.floor((nowMs - start.getTime()) / 1_000);
        retryAfterSeconds = Math.max(
          retryAfterSeconds,
          rule.windowSeconds - secondsIntoWindow,
        );
      }
    }
    return { allowed: retryAfterSeconds === 0, retryAfterSeconds };
  });
}

export function normalizeEmail(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return undefined;
  }
  return email;
}

export function trustedRequestIp(headers: Headers): string | undefined {
  const value = headers.get("x-premium-client-ip");
  if (!value || value.length > 64 || value.includes(",")) return undefined;
  return value;
}

export async function enforceAuthAttemptLimits(input: {
  path: string;
  email?: unknown;
  newEmail?: unknown;
  ip?: string;
}): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const email = normalizeEmail(input.email);
  const ip = input.ip;
  const rules: RateLimitRule[] = [];

  if (input.path === "/sign-up/email") {
    if (ip) rules.push({ scope: "auth-signup-ip", identity: ip, limit: 5, windowSeconds: 3_600 });
    if (email) {
      rules.push({ scope: "auth-mail-address", identity: email, limit: 3, windowSeconds: 3_600 });
      if (ip) rules.push({ scope: "auth-mail-ip", identity: ip, limit: 10, windowSeconds: 3_600 });
    }
  }

  if (input.path === "/sign-in/email") {
    if (ip) rules.push({ scope: "auth-signin-ip", identity: ip, limit: 10, windowSeconds: 60 });
    if (email) rules.push({ scope: "auth-signin-address", identity: email, limit: 5, windowSeconds: 60 });
  }

  if (input.path === "/send-verification-email" || input.path === "/request-password-reset" || input.path === "/change-email") {
    const address = input.path === "/change-email" ? normalizeEmail(input.newEmail) : email;
    if (address) rules.push({ scope: "auth-mail-address", identity: address, limit: 3, windowSeconds: 3_600 });
    if (ip) rules.push({ scope: "auth-mail-ip", identity: ip, limit: 10, windowSeconds: 3_600 });
  }

  return consumeRateLimits(rules);
}

export async function reserveGlobalAuthMail(nowMs = Date.now()): Promise<boolean> {
  const result = await consumeRateLimits(
    [{ scope: "auth-mail-global", identity: "all-mail", limit: 100, windowSeconds: 86_400 }],
    nowMs,
  );
  return result.allowed;
}
