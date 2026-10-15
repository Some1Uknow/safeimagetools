import { createHmac } from "node:crypto";
import { query } from "./db.ts";

function tokenHash(token: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 bytes.");
  }
  return createHmac("sha256", secret).update(token).digest("hex");
}

export async function registerVerificationToken(urlValue: string): Promise<void> {
  let url: URL;
  try {
    url = new URL(urlValue);
  } catch {
    throw new Error("The verification link could not be created.");
  }
  const token = url.searchParams.get("token");
  if (url.pathname !== "/api/auth/verify-email" || !token || token.length > 2_048) {
    throw new Error("The verification link could not be created.");
  }
  const expiresAt = new Date(Date.now() + 60 * 60 * 1_000);
  await query(
    `INSERT INTO auth_verification_token (token_hash, expires_at)
     VALUES ($1, $2)
     ON CONFLICT (token_hash) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
    [tokenHash(token), expiresAt],
  );
  await query(
    `DELETE FROM auth_verification_token
     WHERE token_hash IN (
       SELECT token_hash FROM auth_verification_token
       WHERE expires_at <= now()
       ORDER BY expires_at
       LIMIT 100
     )`,
  );
}

export async function consumeVerificationToken(token: string): Promise<boolean> {
  if (!token || token.length > 2_048) return false;
  const hashed = tokenHash(token);
  const result = await query(
    `DELETE FROM auth_verification_token
     WHERE token_hash = $1 AND expires_at > now()
     RETURNING token_hash`,
    [hashed],
  );
  if (result.rowCount === 0) {
    await query("DELETE FROM auth_verification_token WHERE token_hash = $1", [hashed]);
    return false;
  }
  return true;
}
