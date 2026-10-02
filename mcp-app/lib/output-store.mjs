import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const OUTPUT_ROUTE = "/outputs";

const DEFAULT_OUTPUT_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_STAGED_OUTPUTS = 100;
const OUTPUT_ID_PATTERN = /^[0-9a-f-]{36}$/i;

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function createOutputStore({
  ttlMs = positiveInteger(process.env.OUTPUT_TTL_MS, DEFAULT_OUTPUT_TTL_MS),
  maxItems = positiveInteger(process.env.OUTPUT_MAX_ITEMS, DEFAULT_MAX_STAGED_OUTPUTS),
  directory = process.env.OUTPUT_DIRECTORY?.trim() || new URL("../.data/outputs", import.meta.url),
} = {}) {
  const outputDirectory = directory instanceof URL ? directory : pathToFileURL(`${directory.replace(/\/$/, "")}/`);
  mkdirSync(outputDirectory, { recursive: true });

  function pathsFor(id) {
    return {
      data: new URL(`${id}.bin`, outputDirectory),
      metadata: new URL(`${id}.json`, outputDirectory),
    };
  }

  function remove(id) {
    const paths = pathsFor(id);
    for (const path of [paths.data, paths.metadata]) {
      try { unlinkSync(path); } catch (error) {
        if (error?.code !== "ENOENT") throw error;
      }
    }
  }

  function listIds() {
    return readdirSync(outputDirectory)
      .filter((name) => name.endsWith(".json"))
      .map((name) => name.slice(0, -5))
      .filter((id) => OUTPUT_ID_PATTERN.test(id));
  }

  function cleanup(now = Date.now()) {
    for (const id of listIds()) {
      const output = readMetadata(id);
      if (!output || output.expiresAt <= now) remove(id);
    }
  }

  function readMetadata(id) {
    try {
      return JSON.parse(readFileSync(pathsFor(id).metadata, "utf8"));
    } catch (error) {
      if (error?.code === "ENOENT" || error instanceof SyntaxError) return null;
      throw error;
    }
  }

  function stage(buffer, mimeType, fileName) {
    cleanup();

    const existing = listIds()
      .map((id) => ({ id, metadata: readMetadata(id) }))
      .filter((item) => item.metadata)
      .sort((a, b) => a.metadata.createdAt - b.metadata.createdAt);
    while (existing.length >= maxItems) {
      remove(existing.shift().id);
    }

    const id = randomUUID();
    const createdAt = Date.now();
    const expiresAt = Date.now() + ttlMs;
    const paths = pathsFor(id);
    writeFileSync(paths.data, buffer, { flag: "wx" });
    writeFileSync(paths.metadata, JSON.stringify({ mimeType, fileName, createdAt, expiresAt }), { flag: "wx" });
    return { id, expiresAt };
  }

  function readById(id) {
    if (typeof id !== "string" || !OUTPUT_ID_PATTERN.test(id)) return null;
    const output = readMetadata(id);
    if (!output || output.expiresAt <= Date.now()) {
      if (output) remove(id);
      return null;
    }
    try {
      return { ...output, buffer: readFileSync(pathsFor(id).data) };
    } catch (error) {
      if (error?.code === "ENOENT") {
        remove(id);
        return null;
      }
      throw error;
    }
  }

  function readByUri(uri) {
    if (typeof uri !== "string") return null;

    try {
      const parsed = new URL(uri);
      const prefix = `${OUTPUT_ROUTE}/`;
      if (!parsed.pathname.startsWith(prefix)) return null;
      const path = parsed.pathname.slice(prefix.length);
      const outputId = path.endsWith("/download") ? path.slice(0, -"/download".length) : path;
      return readById(outputId);
    } catch {
      return null;
    }
  }

  const cleanupTimer = setInterval(cleanup, 60_000);
  cleanupTimer.unref?.();

  return Object.freeze({
    ttlMs,
    outputDirectory: outputDirectory.pathname,
    stage,
    readById,
    readByUri,
  });
}
