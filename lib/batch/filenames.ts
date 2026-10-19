import type { BatchTask } from "./types.ts";

function baseAndExtension(filename: string) {
  const normalized = filename.normalize("NFC").replace(/\\/g, "/");
  const basename = normalized.split("/").filter(Boolean).at(-1) ?? "image";
  const dot = basename.lastIndexOf(".");
  if (dot <= 0) return { base: basename, extension: "" };
  return { base: basename.slice(0, dot), extension: basename.slice(dot) };
}

export function sanitizeBatchFilename(filename: string): string {
  const { base, extension } = baseAndExtension(filename);
  const safeBase = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .replace(/[. ]+$/g, "") || "image";
  const extensionCandidate = extension
    .replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, "")
    .replace(/[^.a-zA-Z0-9]/g, "")
    .slice(0, 16);
  const safeExtension = /^\.[a-zA-Z0-9]{1,10}$/.test(extensionCandidate) ? extensionCandidate : "";
  return `${safeBase}${safeExtension}`;
}

export function createUniqueBatchFilename(filename: string, usedNames: Set<string>): string {
  const safe = sanitizeBatchFilename(filename);
  const { base, extension } = baseAndExtension(safe);
  const cleanBase = sanitizeBatchFilename(base) || "image";
  let candidate = `${cleanBase}${extension}`;
  let suffix = 2;
  while (usedNames.has(candidate.toLocaleLowerCase("en-US"))) {
    candidate = `${cleanBase}-${suffix}${extension}`;
    suffix += 1;
  }
  usedNames.add(candidate.toLocaleLowerCase("en-US"));
  return candidate;
}

export function getBatchArchiveFilename(task: BatchTask): string {
  return `safeimagetools-batch-${task}.zip`;
}
