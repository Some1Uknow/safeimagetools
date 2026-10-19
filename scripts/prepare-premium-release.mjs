// Build an explicit worker/API-only source bundle; never upload the dirty repository.
import { cp, mkdir, mkdtemp, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = await mkdtemp(join(tmpdir(), "safeimagetools-premium-release-"));
for (const path of ["api", "background-service", "middleware.ts", "lib/premium-pricing.ts", "lib/image-preview-settings.ts", "scripts/staging-worker.mjs"]) {
  await mkdir(dirname(join(output, path)), { recursive: true });
  await cp(join(root, path), join(output, path), { recursive: true, filter: source => !source.split(/[\\/]/).some(part => ["node_modules", ".data", ".secrets"].includes(part) || part.startsWith(".env")) });
}
await copyFile(join(root, "background-service/Dockerfile"), join(output, "Dockerfile"));
console.log(output);
