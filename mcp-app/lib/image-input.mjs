import dns from "node:dns/promises";
import net from "node:net";
import { MAX_INPUT_BYTES } from "./image-contracts.mjs";

const DOWNLOAD_TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 3;

function isProduction() {
  return process.env.NODE_ENV === "production";
}

function isPrivateIpv4(address) {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) return false;
  const [first, second] = octets;
  return first === 0
    || first === 10
    || first === 127
    || (first === 100 && second >= 64 && second <= 127)
    || (first === 169 && second === 254)
    || (first === 172 && second >= 16 && second <= 31)
    || (first === 192 && second === 168)
    || (first === 198 && (second === 18 || second === 19))
    || first >= 224;
}

function isPrivateIp(address) {
  if (net.isIPv4(address)) return isPrivateIpv4(address);
  if (!net.isIPv6(address)) return false;

  const normalized = address.toLowerCase();
  if (normalized === "::1" || normalized === "::" || normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80:")) return true;
  if (normalized.startsWith("::ffff:")) return isPrivateIpv4(normalized.slice("::ffff:".length));
  return false;
}

function isPrivateHostname(hostname) {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  return normalized === "localhost"
    || normalized.endsWith(".localhost")
    || normalized.endsWith(".local")
    || normalized === "metadata.google.internal"
    || normalized === "instance-data.ec2.internal";
}

async function assertSafeInputUrl(rawUrl, { production = isProduction() } = {}) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("The input file URL is invalid.");
  }

  if (!/^https?:$/i.test(parsed.protocol)) {
    throw new Error("The input file URL must use HTTPS or HTTP.");
  }
  if (parsed.username || parsed.password) throw new Error("The input file URL must not contain credentials.");
  if (production && parsed.protocol !== "https:") throw new Error("Production input file URLs must use HTTPS.");

  if (production) {
    if (isPrivateHostname(parsed.hostname)) throw new Error("The input file host is not allowed.");
    try {
      const addresses = await dns.lookup(parsed.hostname, { all: true, verbatim: true });
      if (addresses.some(({ address }) => isPrivateIp(address))) throw new Error("The input file host is not allowed.");
    } catch (error) {
      if (error instanceof Error && error.message === "The input file host is not allowed.") throw error;
      throw new Error("The input file host could not be resolved.");
    }
  }

  return parsed;
}

async function fetchInput(url) {
  let currentUrl = await assertSafeInputUrl(url);
  const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);

  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    const response = await fetch(currentUrl, { redirect: "manual", signal });
    if (response.status < 300 || response.status >= 400) return response;

    if (redirect === MAX_REDIRECTS) throw new Error("The input file URL redirected too many times.");
    const location = response.headers.get("location");
    if (!location) throw new Error("The input file URL returned an invalid redirect.");
    currentUrl = await assertSafeInputUrl(new URL(location, currentUrl).toString());
  }

  throw new Error("The input file URL could not be downloaded.");
}

export async function downloadInputImage(file) {
  const response = await fetchInput(file.download_url);
  if (!response.ok) throw new Error(`ChatGPT input download failed (${response.status}).`);

  const contentLength = Number(response.headers.get("content-length") ?? 0);
  if (contentLength > MAX_INPUT_BYTES) throw new Error("The input image is larger than the 25 MB V1 limit.");

  const inputBuffer = Buffer.from(await response.arrayBuffer());
  if (inputBuffer.byteLength > MAX_INPUT_BYTES) throw new Error("The input image is larger than the 25 MB V1 limit.");
  return inputBuffer;
}
