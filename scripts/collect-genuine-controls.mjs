#!/usr/bin/env node
/**
 * Collects a licence-verified genuine-image control set from Wikimedia Commons.
 *
 * Selection is by category membership, file-level licence, an explicit
 * generative-model marker filter and per-creator diversity caps. Detector
 * output is never consulted, so the set cannot be cherry-picked by score.
 * Images are written outside the repository; only metadata is reproducible
 * from this script.
 *
 * Usage:
 *   node scripts/collect-genuine-controls.mjs --output <directory> --manifest <file.json>
 */
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import process from "node:process";
import sharp from "sharp";

const API = "https://commons.wikimedia.org/w/api.php";
const USER_AGENT =
  "SafeImageTools-Benchmark/0.1 (https://github.com/Some1Uknow/iluvimg; local evaluation)";
const THUMB_WIDTH = 1600;
const REQUEST_TIMEOUT_MS = 30_000;
const MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024;

const CATEGORIES = [
  {
    id: "camera-photographs",
    target: 25,
    minSide: 800,
    maxPerCreator: 3,
    sources: ["Category:Featured pictures of people", "Category:Featured pictures of nature"],
  },
  {
    id: "illustrations-paintings",
    target: 25,
    minSide: 600,
    sources: [
      "Category:Featured pictures of paintings",
      "Category:Illustrations",
    ],
  },
  {
    id: "logos-icons",
    target: 25,
    minSide: 180,
    maxPerCreator: 3,
    sources: ["Category:Nuvola icons", "Category:PD textlogo"],
  },
  {
    id: "ui-screenshots-graphic-design",
    target: 25,
    minSide: 600,
    maxPerCreator: 3,
    sources: [
      "Category:Screenshots of free software",
      "Category:Screenshots of free software by name",
      "Category:Screenshots of free software by operating system",
    ],
  },
  {
    id: "digital-artwork-renders",
    target: 25,
    minSide: 600,
    maxPerCreator: 2,
    sourceLimit: 220,
    sources: [
      "Category:Digital art",
      "Category:Computer-generated images",
      "Category:Fractal art",
    ],
  },
];

const ALLOWED_LICENCE = [
  /^cc0/i,
  /^public domain/i,
  /^pd/i,
  /^cc by(?!-nc|-nd)/i,
  /^cc by-sa/i,
  /^gpl/i,
  /^lgpl/i,
  /^mit$/i,
  /^apache/i,
  /^bsd/i,
];
const BLOCKED_LICENCE = /(-nc\b|-nd\b|non-?commercial|no-?deriv|fair use|non-?free)/i;

/**
 * Commons requires free licences but does not guarantee that a file uploaded
 * to a "digital art" category was made without a generative model. Anything
 * whose title, description or creator mentions a known image model is
 * excluded, because a mislabelled AI image would corrupt the false-positive
 * rate it is supposed to measure.
 */
const AI_GENERATION_MARKERS =
  /\b(stable\s*diffusion|sdxl|midjourney|dall[-\s·]?e\s*\d?|generative\s+(ai|artificial)|ai[-\s](generated|created|art|image)|ki[-\s](generiert|erstellt)|künstliche\s+intelligenz|machine[-\s]generated|text[-\s]to[-\s]image|img2img|novelai|flux\.?\s?1|firefly|imagen\s*\d|gpt[-\s]?image)\b/i;

function mentionsAiGeneration(...values) {
  return values.some(value => value && AI_GENERATION_MARKERS.test(value));
}

/**
 * Crude creator identity for diversity caps: lowercase letters only, then the
 * first eight characters. That is enough to merge obvious name variants
 * ("mariagata1959" / "mariagat włodek głażewski") without pretending to be a
 * real author-disambiguation system. Returns null when no creator is known, in
 * which case no cap is applied.
 */
function creatorKey(artist, credit) {
  const compact = `${artist} ${credit}`.toLowerCase().replace(/[^a-z]+/g, "");
  return compact.length >= 5 ? compact.slice(0, 8) : null;
}

function argument(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

function requireArgument(name) {
  const value = argument(name);
  if (!value) throw new Error(`Missing ${name}.`);
  return value;
}

function stripHtml(value) {
  return String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isAllowedLicence(name) {
  const value = stripHtml(name);
  if (!value || BLOCKED_LICENCE.test(value)) return false;
  return ALLOWED_LICENCE.some(pattern => pattern.test(value));
}

function slug(value, limit = 60) {
  return value
    .replace(/^File:/i, "")
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, limit) || "image";
}

async function sleep(milliseconds) {
  await new Promise(resolveDelay => setTimeout(resolveDelay, milliseconds));
}

/** Retry-After is either seconds or an HTTP date. */
function retryAfterMs(response) {
  const header = response.headers.get("retry-after");
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/**
 * Wikimedia rate-limits clients aggressively, especially thumbnail
 * generation on upload.wikimedia.org. Retry 429/5xx with backoff that honours
 * Retry-After, and bound every attempt with a hard timeout so a stalled
 * socket cannot hang the whole collection.
 */
async function requestWithRetry(url, attempts = 6) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (attempt === attempts - 1) throw error;
      await sleep(1000 * 2 ** attempt + Math.random() * 500);
      continue;
    }
    if (response.ok) return response;
    if (response.status !== 429 && response.status < 500) {
      throw new Error(`HTTP ${response.status} for ${url}`);
    }
    if (attempt === attempts - 1) {
      throw new Error(`HTTP ${response.status} after retries for ${url}`);
    }
    const hinted = retryAfterMs(response);
    await sleep(Math.max(hinted ?? 0, 1000 * 2 ** attempt) + Math.random() * 500);
  }
  throw new Error(`Request failed: ${url}`);
}

async function api(params) {
  const url = new URL(API);
  for (const [key, value] of Object.entries({ format: "json", formatversion: "2", ...params })) {
    url.searchParams.set(key, String(value));
  }
  const response = await requestWithRetry(url, 7);
  await sleep(250);
  return response.json();
}

async function categoryFiles(category, limit) {
  const files = [];
  let continuation;
  do {
    const payload = await api({
      action: "query",
      generator: "categorymembers",
      gcmtitle: category,
      gcmtype: "file",
      gcmlimit: Math.min(50, limit - files.length),
      prop: "imageinfo",
      iiprop: "url|extmetadata|sha1|size|mime",
      iiurlwidth: THUMB_WIDTH,
      ...(continuation ? { gcmcontinue: continuation } : {}),
    });
    const pages = payload.query?.pages ?? [];
    for (const page of pages) {
      const info = page.imageinfo?.[0];
      if (info) files.push({ page, info });
    }
    continuation = payload.continue?.gcmcontinue;
  } while (continuation && files.length < limit);
  return files;
}

async function subcategories(category, limit) {
  const payload = await api({
    action: "query",
    list: "categorymembers",
    cmtitle: category,
    cmtype: "subcat",
    cmlimit: limit,
  });
  return (payload.query?.categorymembers ?? []).map(member => member.title);
}

/**
 * Files directly in a category, then files from up to twenty immediate
 * subcategories. Wikimedia "featured picture" and screenshot categories are
 * mostly containers, so direct membership alone is not enough. A failing
 * subcategory is logged and skipped rather than aborting the run.
 */
async function sourceFiles(source, limit) {
  const files = [];
  const seen = new Set();
  const collect = async category => {
    for (const file of await categoryFiles(category, limit - files.length)) {
      if (seen.has(file.page.pageid)) continue;
      seen.add(file.page.pageid);
      files.push(file);
    }
  };
  try {
    await collect(source);
  } catch (error) {
    console.warn(`${source}: direct files unavailable (${error.message})`);
  }
  if (files.length >= limit) return files;
  let subcategoryList = [];
  try {
    subcategoryList = await subcategories(source, 12);
  } catch (error) {
    console.warn(`${source}: subcategories unavailable (${error.message})`);
  }
  for (const subcategory of subcategoryList) {
    if (files.length >= limit) break;
    try {
      await collect(subcategory);
    } catch (error) {
      console.warn(`${subcategory}: skipped (${error.message})`);
    }
  }
  return files;
}

async function download(url) {
  const response = await requestWithRetry(url, 6);
  const type = response.headers.get("content-type") ?? "";
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Download too large (${declared} bytes) for ${url}`);
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > MAX_DOWNLOAD_BYTES) {
    throw new Error(`Download exceeded size cap (${bytes.byteLength} bytes) for ${url}`);
  }
  await sleep(400);
  return { bytes, type };
}

function extensionFor(type, fallbackUrl) {
  if (type.includes("png")) return ".png";
  if (type.includes("webp")) return ".webp";
  if (type.includes("jpeg") || type.includes("jpg")) return ".jpg";
  const extension = extname(new URL(fallbackUrl).pathname).toLowerCase();
  return [".png", ".jpg", ".jpeg", ".webp"].includes(extension) ? extension : ".jpg";
}

/**
 * Returns the bytes of a previously downloaded file only when they still
 * decode as an image. Reruns are then cheap without trusting a file that a
 * killed run may have left truncated.
 */
async function readIfUsable(path) {
  try {
    const bytes = await readFile(path);
    if (bytes.byteLength < 4096 || bytes.byteLength > MAX_DOWNLOAD_BYTES) return null;
    await sharp(bytes).metadata();
    return bytes;
  } catch {
    return null;
  }
}

async function main() {
  const outputDir = resolve(requireArgument("--output"));
  const manifestPath = resolve(requireArgument("--manifest"));
  await mkdir(outputDir, { recursive: true });

  const seenSha1 = new Set();
  const seenSha256 = new Set();
  const entries = [];
  const rejected = [];

  for (const category of CATEGORIES) {
    await mkdir(join(outputDir, category.id), { recursive: true });
    // Index files from earlier runs by Commons page id so a rerun can reuse
    // them instead of re-downloading through a rate-limited CDN.
    const existingFiles = new Map();
    for (const name of await readdir(join(outputDir, category.id))) {
      const match = /^(\d+)-/.exec(name);
      if (match) existingFiles.set(match[1], join(outputDir, category.id, name));
    }
    let accepted = 0;
    const creatorCounts = new Map();
    for (const source of category.sources) {
      if (accepted >= category.target) break;
      console.log(`${category.id}: scanning ${source}`);
      const files = await sourceFiles(source, category.sourceLimit ?? 120);
      for (const { page, info } of files) {
        if (accepted >= category.target) break;
        const meta = info.extmetadata ?? {};
        const licence = stripHtml(meta.LicenseShortName?.value ?? meta.License?.value);
        const artist = stripHtml(meta.Artist?.value);
        const credit = stripHtml(meta.Credit?.value);
        const description = stripHtml(meta.ImageDescription?.value).slice(0, 240);
        const date = stripHtml(meta.DateTimeOriginal?.value);
        const sha1 = info.sha1;
        if (!sha1 || seenSha1.has(sha1)) continue;
        if (!isAllowedLicence(licence)) {
          rejected.push({ title: page.title, licence, reason: "licence" });
          continue;
        }
        if (mentionsAiGeneration(page.title, description, artist, credit)) {
          rejected.push({ title: page.title, licence, reason: "ai-generation-marker" });
          continue;
        }
        if (Math.min(info.width ?? 0, info.height ?? 0) < category.minSide) {
          rejected.push({ title: page.title, licence, reason: "dimensions" });
          continue;
        }
        const creator = category.maxPerCreator ? creatorKey(artist, credit) : null;
        if (
          creator &&
          (creatorCounts.get(creator) ?? 0) >= category.maxPerCreator
        ) {
          rejected.push({ title: page.title, licence, reason: `creator-limit: ${creator}` });
          continue;
        }
        const url = info.thumburl ?? info.url;
        if (!url) continue;
        const reusablePath = existingFiles.get(String(page.pageid));
        let usedReuse = false;
        let bytes = null;
        let saveType = "";
        if (reusablePath) {
          bytes = await readIfUsable(reusablePath);
          usedReuse = bytes !== null;
        }
        if (!bytes) {
          let downloaded;
          try {
            downloaded = await download(url);
          } catch (error) {
            rejected.push({ title: page.title, licence, reason: `download: ${error.message}` });
            continue;
          }
          bytes = downloaded.bytes;
          saveType = downloaded.type;
        }
        if (bytes.byteLength < 4096) {
          rejected.push({ title: page.title, licence, reason: "too-small-file" });
          continue;
        }
        let decoded;
        try {
          decoded = await sharp(bytes).metadata();
        } catch {
          rejected.push({ title: page.title, licence, reason: "undecodable" });
          continue;
        }
        const sha256 = createHash("sha256").update(bytes).digest("hex");
        if (seenSha256.has(sha256)) {
          rejected.push({ title: page.title, licence, reason: "duplicate-content" });
          continue;
        }
        seenSha256.add(sha256);
        const filename = usedReuse
          ? reusablePath
          : join(outputDir, category.id, `${page.pageid}-${slug(page.title)}${extensionFor(saveType, url)}`);
        if (!usedReuse) await writeFile(filename, bytes);
        existingFiles.set(String(page.pageid), filename);
        seenSha1.add(sha1);
        if (creator) creatorCounts.set(creator, (creatorCounts.get(creator) ?? 0) + 1);
        accepted += 1;
        entries.push({
          filename,
          category: category.id,
          source: `https://commons.wikimedia.org/?curid=${page.pageid}`,
          provenance: [
            artist && `artist: ${artist}`,
            credit && credit !== artist && `credit: ${credit}`,
            date && `date: ${date}`,
            description && `description: ${description}`,
          ]
            .filter(Boolean)
            .join("; ") || "Wikimedia Commons file page; creator metadata absent",
          license: licence,
          originalImageGroup: `commons:${sha1}`,
          label: "real",
          generator: "human-authored/unknown",
          creatorKey: creator,
          sourceCategory: source.replace(/^Category:/, ""),
          originalUrl: info.url,
          retrievalUrl: url,
          originalSha1: sha1,
          sha256,
          bytes: bytes.byteLength,
          width: decoded.width,
          height: decoded.height,
          retrievedAt: new Date().toISOString(),
        });
        if (accepted % 5 === 0) console.log(`${category.id}: ${accepted}/${category.target}`);
      }
    }
    if (accepted < category.target) {
      console.warn(`${category.id}: only ${accepted} accepted (target ${category.target})`);
    }
  }

  const manifest = {
    schemaVersion: 1,
    dataset: "genuine-expanded-2026-11-02",
    note: "Genuine-image controls selected by Commons category, file licence and creator-diversity caps only; detector scores were not consulted. Images are stored outside Git.",
    imageCount: entries.length,
    categories: Object.fromEntries(CATEGORIES.map(category => [category.id, entries.filter(entry => entry.category === category.id).length])),
    images: entries,
  };
  await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  // Keep the image directory exactly equal to the manifest so a stale file
  // from an earlier run can never be mistaken for part of the dataset.
  const kept = new Set(entries.map(entry => entry.filename));
  let removed = 0;
  for (const category of CATEGORIES) {
    for (const name of await readdir(join(outputDir, category.id))) {
      const filename = join(outputDir, category.id, name);
      if (kept.has(filename)) continue;
      await unlink(filename);
      removed += 1;
    }
  }

  const rejectedReasons = rejected.reduce((counts, item) => {
    const reason = item.reason.split(":")[0];
    counts[reason] = (counts[reason] ?? 0) + 1;
    return counts;
  }, {});
  console.log(JSON.stringify({ manifest: manifestPath, outputDir, imageCount: entries.length, categories: manifest.categories, removedStale: removed, rejected: rejected.length, rejectedReasons }, null, 2));
}

main().catch(error => {
  console.error(error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
