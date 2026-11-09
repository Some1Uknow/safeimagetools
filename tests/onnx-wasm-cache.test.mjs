import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { describeInputs, optimizeWasm, maxAssetBytes } from "../scripts/optimize-onnx-wasm.mjs";

const wasm = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);
const original = Buffer.concat([wasm, Buffer.from([0, 2, 1, 97])]);
const sourceName = "ort-wasm-simd-threaded.asyncify";
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "onnx-cache-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const dir of ["dist/_astro", "node_modules/onnxruntime-web/dist", "node_modules/binaryen/bin"]) await mkdir(join(root, dir), { recursive: true });
  await writeFile(join(root, "node_modules/onnxruntime-web/dist", `${sourceName}.wasm`), original);
  await writeFile(join(root, "node_modules/onnxruntime-web/dist", `${sourceName}.mjs`), "matching glue");
  await writeFile(join(root, "node_modules/onnxruntime-web/package.json"), '{"version":"1.30.0"}');
  await writeFile(join(root, "node_modules/binaryen/package.json"), '{"version":"132.0.0"}');
  await writeFile(join(root, "node_modules/binaryen/bin/wasm-opt"), "pinned optimizer");
  const input = join(root, "dist/_astro", `${sourceName}-vitehash.wasm`);
  await writeFile(input, original);
  const descriptor = await describeInputs(root);
  return { root, input, descriptor, log: () => {} };
}

test("cold optimization is reused on a fresh build without starting the optimizer", async t => {
  const f = await fixture(t);
  let calls = 0;
  const optimize = async (_input, output) => { calls++; await writeFile(output, wasm); };
  assert.equal((await optimizeWasm({ ...f, optimize })).hit, false);
  assert.deepEqual(await readFile(f.input), wasm);
  await writeFile(f.input, original); // Astro emits the original on every new build.
  assert.equal((await optimizeWasm({ ...f, optimize })).hit, true);
  assert.equal(calls, 1);
  assert.deepEqual(await readFile(f.input), wasm);
});

test("source, matching glue and optimizer updates each invalidate the key", async t => {
  const f = await fixture(t);
  for (const path of [
    `node_modules/onnxruntime-web/dist/${sourceName}.wasm`,
    `node_modules/onnxruntime-web/dist/${sourceName}.mjs`,
    "node_modules/binaryen/bin/wasm-opt",
    "node_modules/binaryen/package.json",
    "node_modules/onnxruntime-web/package.json",
  ]) {
    const target = join(f.root, path), before = await readFile(target);
    await writeFile(target, path.endsWith("package.json") ? '{"version":"next"}' : Buffer.concat([before, Buffer.from([0])]));
    assert.notEqual((await describeInputs(f.root)).key, f.descriptor.key, path);
    await writeFile(target, before);
  }
});

test("corrupt cache checksum is rejected and regenerated", async t => {
  const f = await fixture(t);
  const optimize = async (_input, output) => writeFile(output, wasm);
  await optimizeWasm({ ...f, optimize });
  const cache = join(f.root, ".cache/onnx-wasm", f.descriptor.key);
  await writeFile(join(cache, "runtime.wasm"), original);
  await writeFile(f.input, original);
  assert.equal((await optimizeWasm({ ...f, optimize })).hit, false);
  assert.deepEqual(await readFile(f.input), wasm);
});

test("mismatched source is rejected before cache or optimizer use", async t => {
  const f = await fixture(t);
  await writeFile(f.input, wasm);
  await assert.rejects(optimizeWasm(f), /does not match/);
});

test("invalid or oversized optimization cannot replace the asset or populate cache", async t => {
  const f = await fixture(t);
  for (const bytes of [Buffer.from("not wasm"), Buffer.concat([wasm, Buffer.alloc(maxAssetBytes - wasm.length)])]) {
    await assert.rejects(optimizeWasm({ ...f, optimize: async (_input, output) => writeFile(output, bytes) }), /WebAssembly|25 MiB/);
    assert.deepEqual(await readFile(f.input), original);
    await assert.rejects(readFile(join(f.root, ".cache/onnx-wasm", f.descriptor.key, "manifest.json")), { code: "ENOENT" });
  }
});

test("cache manifest must match current inputs, not merely the output hash", async t => {
  const f = await fixture(t);
  const directory = join(f.root, ".cache/onnx-wasm", f.descriptor.key);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "runtime.wasm"), wasm);
  await writeFile(join(directory, "manifest.json"), JSON.stringify({ inputs: {}, outputSha256: hash(wasm), outputBytes: wasm.length }));
  assert.equal((await optimizeWasm({ ...f, optimize: async (_input, output) => writeFile(output, wasm) })).hit, false);
});

test("optimizer failure leaves original output intact and no reusable cache", async t => {
  const f = await fixture(t);
  await assert.rejects(optimizeWasm({ ...f, optimize: async () => { throw new Error("optimizer failed"); } }), /optimizer failed/);
  assert.deepEqual(await readFile(f.input), original);
  await assert.rejects(readFile(join(f.root, ".cache/onnx-wasm", f.descriptor.key, "manifest.json")), { code: "ENOENT" });
});

test("ambiguous build output is rejected instead of selecting the wrong asset", async t => {
  const f = await fixture(t);
  await writeFile(join(f.root, "dist/_astro", `${sourceName}-another.wasm`), original);
  await assert.rejects(optimizeWasm(f), /found 2/);
});

test("a valid header is insufficient: malformed WASM sections are rejected", async t => {
  const f = await fixture(t);
  await assert.rejects(optimizeWasm({ ...f, optimize: async (_input, output) => writeFile(output, Buffer.concat([wasm, Buffer.from([2, 1, 127])])) }), /runtime validation/);
  assert.deepEqual(await readFile(f.input), original);
});
