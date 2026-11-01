import { readdir, rename, rm, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const wasmDirectory = join(root, "..", "dist", "_astro");
const maxAssetBytes = 25 * 1024 * 1024;
const files = (await readdir(wasmDirectory)).filter(name => /^ort-wasm-simd-threaded\.asyncify-.*\.wasm$/.test(name));

if (files.length !== 1) {
  throw new Error(`Expected one ONNX Runtime asyncify WASM asset, found ${files.length}.`);
}

const input = join(wasmDirectory, files[0]);
const output = `${input}.optimized`;

await new Promise((resolve, reject) => {
  const command = join(root, "..", "node_modules", ".bin", process.platform === "win32" ? "wasm-opt.cmd" : "wasm-opt");
  const child = spawn(command, [input, "-Oz", "--all-features", "-o", output], { stdio: "inherit" });
  child.once("error", reject);
  child.once("exit", code => {
    if (code === 0) resolve();
    else reject(new Error(`wasm-opt exited with code ${code}.`));
  });
});

try {
  const optimizedBytes = (await stat(output)).size;
  if (optimizedBytes >= maxAssetBytes) {
    throw new Error(`Optimized ONNX Runtime asyncify WASM is ${optimizedBytes} bytes, still above the 25 MiB asset limit.`);
  }
  await rename(output, input);
  console.log(`Optimized ${files[0]} to ${optimizedBytes} bytes.`);
} catch (error) {
  await rm(output, { force: true });
  throw error;
}
