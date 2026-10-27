import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const env = {
  ...process.env,
  PUBLIC_SITE_URL: process.env.PUBLIC_SITE_URL ?? "https://safeimagetools.com",
};
delete env.PUBLIC_DEPLOYMENT_ENVIRONMENT;

function runNode(script, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: root,
      env,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${path.relative(root, script)} failed (${signal ?? code}).`));
    });
  });
}

await runNode(path.join(root, "node_modules/astro/bin/astro.mjs"), ["build"]);
await runNode(path.join(root, "scripts/generate-markdown.mjs"));
