// Build an explicit, tracked-file-only API bundle. Local models and other untracked files are excluded.
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { injectReleaseProvenanceDockerfile, PREMIUM_DOCKERFILE_PATH } from "./release-provenance-dockerfile.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
function git(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr.trim() || `git ${args[0]} failed`);
  return result.stdout;
}

const tracked = git(["ls-files", "-z", "--", "api", "background-service", "lib/premium-pricing.ts", "lib/image-preview-settings.ts", "lib/sponsorship-policy.ts", "lib/sponsorship-contract.ts", "lib/i18n/locales.ts", "scripts/staging-worker.mjs"])
  .split("\0")
  .filter(Boolean)
  .filter(path => ![
    "background-service/Detector.Dockerfile",
    "background-service/detector-package.json",
    "background-service/detector-service.mjs",
    "background-service/detector.railway.json",
  ].includes(path));
for (const required of ["lib/sponsorship-policy.ts", "lib/sponsorship-contract.ts", "lib/i18n/locales.ts"]) {
  if (!tracked.includes(required)) throw new Error(`Tracked API dependency is missing from the release source set: ${required}`);
}

const dirty = git(["status", "--porcelain", "--untracked-files=no", "--", ...tracked]);
if (dirty.trim()) throw new Error("API release source files must be committed before preparing the bundle.");

const sourceCommit = git(["rev-parse", "HEAD"]).trim();
const output = await mkdtemp(join(tmpdir(), "safeimagetools-premium-release-"));
const files = [];
for (const path of tracked.sort()) {
  const source = join(root, path);
  const target = join(output, path);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
  const bytes = await readFile(target);
  files.push({ path, bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") });
}
const dockerfilePath = join(output, PREMIUM_DOCKERFILE_PATH);
const releaseDockerfile = injectReleaseProvenanceDockerfile(await readFile(dockerfilePath, "utf8"));
await writeFile(dockerfilePath, releaseDockerfile);
const sourceTreeSha256 = createHash("sha256")
  .update(files.map(file => `${file.path}\0${file.sha256}\n`).join(""))
  .digest("hex");
const manifest = {
  schemaVersion: 1,
  sourceCommit,
  releaseId: `${sourceCommit.slice(0, 12)}-${sourceTreeSha256.slice(0, 12)}`,
  sourceTreeSha256,
  releaseDockerfileSha256: createHash("sha256").update(releaseDockerfile).digest("hex"),
  builtAt: new Date().toISOString(),
  files,
};
await writeFile(join(output, "release-provenance.json"), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o644 });
process.stdout.write(`${output}\n`);
