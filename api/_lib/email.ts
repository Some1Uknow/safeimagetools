import { createHash } from "node:crypto";
import { reserveGlobalAuthMail } from "./rate-limits.ts";
import { registerVerificationToken } from "./verification-tokens.ts";

export interface AuthEmailMessage {
  to: string;
  subject: string;
  url: string;
  kind: "verify" | "reset" | "change-email" | "sponsorship";
}

interface EmailSenderConfiguration {
  endpoint: URL;
  apiKey: string;
  from: string;
}

function isTestHarness(): boolean {
  return process.env.NODE_ENV === "test" && process.env.PREMIUM_TEST_MODE === "1";
}

function senderAddressDomain(from: string): string | undefined {
  const address = from.match(/<?([^\s<>]+@[^\s<>]+)>?\s*$/)?.[1];
  return address?.split("@").at(-1)?.toLowerCase();
}

function senderConfiguration(): EmailSenderConfiguration | undefined {
  const endpointValue = process.env.AUTH_EMAIL_SENDER_URL?.trim();
  const apiKey = process.env.AUTH_EMAIL_SENDER_API_KEY?.trim();
  const from = process.env.AUTH_EMAIL_SENDER_FROM?.trim();
  if (!endpointValue || !apiKey || !from) return undefined;

  let endpoint: URL;
  try {
    endpoint = new URL(endpointValue);
  } catch {
    return undefined;
  }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.hash) return undefined;
  if (!isTestHarness() && (endpoint.hostname === "localhost" || endpoint.hostname.endsWith(".invalid"))) return undefined;
  // Accept the current brand and preserve the verified legacy sender domain.
  if (!["safeimagetools.com", "iloveimg.fun"].includes(senderAddressDomain(from) ?? "")) return undefined;
  return { endpoint, apiKey, from };
}

export function isEmailPasswordEnabled(): boolean {
  if (process.env.AUTH_EMAIL_PASSWORD_ENABLED !== "true") return false;
  if (isTestHarness()) return true;
  return process.env.NODE_ENV === "production" && senderConfiguration() !== undefined;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const escaped: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return escaped[character] ?? character;
  });
}

function idempotencyKey(message: AuthEmailMessage): string {
  return createHash("sha256")
    .update(`${message.kind}\0${message.to.toLowerCase()}\0${message.url}`)
    .digest("hex");
}

async function sendWithConfiguredSender(message: AuthEmailMessage): Promise<void> {
  const configuration = senderConfiguration();
  if (!configuration) throw new Error("Authentication email delivery is not configured.");

  const title = message.subject.trim().slice(0, 120);
  const safeUrl = escapeHtml(message.url);
  const body = {
    from: configuration.from,
    to: message.to,
    subject: title,
    text: `${title}\n\n${message.kind === "sponsorship" ? "Visit /advertise to apply. Availability is first-come, first-served after review; no position is reserved and you will not be charged. To unsubscribe: " : "Open this link to continue: "}${message.url}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>${title}</p><p>${message.kind === "sponsorship" ? "Visit /advertise to apply. No position is reserved and you will not be charged." : ""}</p><p><a href="${safeUrl}">${message.kind === "sponsorship" ? "Unsubscribe" : "Continue"}</a></p><p>If you did not request this, you can ignore this email.</p>`,
  };
  const key = idempotencyKey(message);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(configuration.endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${configuration.apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(5_000),
      });
    } catch {
      if (attempt === 0) continue;
      throw new Error("Transactional email delivery is temporarily unavailable.");
    }
    if (response.ok) return;
    if (attempt === 0 && (response.status === 429 || response.status >= 500)) continue;
    throw new Error("Transactional email delivery is temporarily unavailable.");
  }
}

export async function sendAuthEmail(message: AuthEmailMessage): Promise<void> {
  if (!(await reserveGlobalAuthMail())) {
    throw new Error("The daily authentication email limit has been reached.");
  }
  if (message.kind === "verify") await registerVerificationToken(message.url);
  await sendWithConfiguredSender(message);
}
