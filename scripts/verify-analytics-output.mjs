import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

export async function verifyAnalyticsOutput({ token, directory = resolve("dist/_astro") }) {
  assert.ok(token?.trim(), "PUBLIC_MIXPANEL_TOKEN is required for production analytics.");
  const files = await readdir(directory);
  const scripts = await Promise.all(files.filter(file => file.endsWith(".js")).map(file => readFile(join(directory, file), "utf8")));
  assert.ok(scripts.some(source => source.includes(token.trim()) && source.includes("is_internal") && source.includes(".track(")),
    "Production assets are missing configured Mixpanel event capture. Refusing an analytics-disabled release.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await verifyAnalyticsOutput({ token: process.env.PUBLIC_MIXPANEL_TOKEN });
  console.log("Verified configured Mixpanel event capture in production assets.");
}
