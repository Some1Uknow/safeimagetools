import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
const root = new URL("../plugins/iloveimg-chatgpt/", import.meta.url);
const plugin = JSON.parse(await readFile(new URL("plugin.json", root), "utf8"));
const mcp = JSON.parse(await readFile(new URL("mcp.json", root), "utf8"));
assert.equal(plugin.name, "iloveimg-chatgpt");
assert.deepEqual(Object.keys(mcp.mcpServers), ["iloveimg"]);
assert.equal(mcp.mcpServers.iloveimg.url, "https://mcp.iloveimg.fun/mcp");
const config = plugin.extensions["com.openai"];
assert.equal(config.interface.displayName, "SafeImageTools");
for (const key of ["websiteURL", "supportURL", "privacyPolicyURL", "termsOfServiceURL"]) assert.equal(new URL(config.interface[key]).origin, "https://safeimagetools.com");
assert.equal(config.review.test_cases.positive.length, 5);
assert.equal(config.review.test_cases.negative.length, 3);
for (const key of ["logo", "composerIcon"]) {
  const image = await sharp(await readFile(new URL(config.interface[key], root))).metadata();
  assert.equal(image.width, 512); assert.equal(image.height, 512); assert.equal(image.format, "png");
}
console.log("Plugin update preserves package/connection/endpoint identities and validates branding, icons and review cases.");
