import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const optimizationFlags = ["-Oz", "--all-features", "--disable-compact-imports"];
export const maxAssetBytes = 25 * 1024 * 1024;
const sourceName = "ort-wasm-simd-threaded.asyncify";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");

// Include the matching ORT glue as well as WASM: mixing runtime builds is unsafe.
export async function describeInputs(root = projectRoot) {
  const ort = join(root, "node_modules/onnxruntime-web");
  const binaryen = join(root, "node_modules/binaryen");
  const [wasm, glue, ortPackage, optimizerPackage, optimizer, script] = await Promise.all([
    readFile(join(ort, "dist", `${sourceName}.wasm`)),
    readFile(join(ort, "dist", `${sourceName}.mjs`)),
    readFile(join(ort, "package.json")),
    readFile(join(binaryen, "package.json")),
    readFile(join(binaryen, "bin/wasm-opt")),
    readFile(fileURLToPath(import.meta.url)),
  ]);
  const inputs = {
    schema: 1,
    wasmSha256: hash(wasm),
    glueSha256: hash(glue),
    ortPackageSha256: hash(ortPackage),
    optimizerVersion: JSON.parse(optimizerPackage).version,
    optimizerSha256: hash(optimizer),
    flags: optimizationFlags,
    scriptSha256: hash(script),
    platform: process.platform,
    arch: process.arch,
    nodeMajor: process.versions.node.split(".")[0],
  };
  return { key: `onnx-wasm-v1-${hash(JSON.stringify(inputs))}`, inputs };
}

function assertWasm(bytes) {
  if (bytes.length < 8 || !bytes.subarray(0, 8).equals(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))) {
    throw new Error("Invalid WebAssembly header.");
  }
  if (bytes.length >= maxAssetBytes) throw new Error(`Optimized WASM is ${bytes.length} bytes, not below the 25 MiB asset limit.`);
  if (!WebAssembly.validate(bytes)) throw new Error("Optimized WebAssembly fails runtime validation; refusing to cache or deploy it.");
}

async function runOptimizer(input, output, root) {
  const command = join(root, "node_modules", ".bin", process.platform === "win32" ? "wasm-opt.cmd" : "wasm-opt");
  await new Promise((resolveRun, reject) => {
    const child = spawn(command, [input, ...optimizationFlags, "-o", output], { stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", code => code === 0 ? resolveRun() : reject(new Error(`wasm-opt exited with code ${code}.`)));
  });
}

export async function optimizeWasm({ root = projectRoot, descriptor, optimize = runOptimizer, log = console.log } = {}) {
  descriptor ??= await describeInputs(root);
  const { key, inputs } = descriptor;
  const directory = join(root, "dist/_astro");
  const files = (await readdir(directory)).filter(name => /^ort-wasm-simd-threaded\.asyncify-.*\.wasm$/.test(name));
  if (files.length !== 1) throw new Error(`Expected one ONNX Runtime asyncify WASM asset, found ${files.length}.`);
  const input = join(directory, files[0]);
  if (hash(await readFile(input)) !== inputs.wasmSha256) {
    throw new Error("Built WASM does not match the installed ONNX Runtime source. Rebuild before optimizing.");
  }
  const cache = join(root, ".cache/onnx-wasm", key);
  const cachedWasm = join(cache, "runtime.wasm");
  const manifestPath = join(cache, "manifest.json");
  const started = performance.now();
  try {
    const [manifest, bytes] = await Promise.all([readFile(manifestPath, "utf8").then(JSON.parse), readFile(cachedWasm)]);
    assertWasm(bytes);
    if (JSON.stringify(manifest.inputs) !== JSON.stringify(inputs) || manifest.outputSha256 !== hash(bytes) || manifest.outputBytes !== bytes.length) {
      throw new Error("Cache manifest/checksum mismatch.");
    }
    await copyFile(cachedWasm, input);
    log(`ONNX WASM cache HIT: ${key}; ${bytes.length} bytes; ${(performance.now() - started).toFixed(0)}ms.`);
    return { hit: true, key, bytes: bytes.length };
  } catch (error) {
    if (error.code !== "ENOENT") log(`ONNX WASM cache rejected: ${error.message} Regenerating; evict the remote entry if this repeats.`);
  }
  log(`ONNX WASM cache MISS: ${key}; running the pinned optimizer.`);
  const output = `${input}.${randomUUID()}.optimized`;
  try {
    await optimize(input, output, root);
    const bytes = await readFile(output);
    assertWasm(bytes);
    await mkdir(cache, { recursive: true });
    // Publish manifest last so an incomplete local cache is never accepted.
    await copyFile(output, cachedWasm);
    const manifestTemp = `${manifestPath}.${randomUUID()}.tmp`;
    await writeFile(manifestTemp, JSON.stringify({ inputs, outputSha256: hash(bytes), outputBytes: bytes.length }));
    await rename(manifestTemp, manifestPath);
    await rename(output, input);
    log(`Optimized ${files[0]} to ${bytes.length} bytes; ${(performance.now() - started).toFixed(0)}ms. Cached for unchanged inputs.`);
    return { hit: false, key, bytes: bytes.length };
  } finally {
    await rm(output, { force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv[2] === "--cache-key") console.log((await describeInputs()).key);
  else if (process.argv.length === 2) await optimizeWasm();
  else throw new Error("Usage: node scripts/optimize-onnx-wasm.mjs [--cache-key]");
}
