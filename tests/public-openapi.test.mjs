import assert from "node:assert/strict";
import test from "node:test";
import { publicOpenApiDocument } from "../lib/public-openapi.ts";

test("public OpenAPI describes discovery pages and no image API", () => {
  const spec = publicOpenApiDocument("https://safeimagetools.com");
  assert.equal(spec.openapi, "3.1.0");
  assert.equal(spec.info.title, "SafeImageTools public resources");
  const ids = Object.values(spec.paths).map((path) => path.get.operationId);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[A-Za-z][A-Za-z0-9]*$/);
  for (const path of Object.keys(spec.paths)) assert.equal(path.startsWith("/api"), false);
  assert.match(spec.paths["/"].get.description, /text\/markdown/);
  assert.equal(spec.paths["/sitemap.xml"].get.description, "Indexable canonical URLs.");
  assert.match(spec.info.description, /no public file-processing REST API/);
  assert.equal(spec.info.contact.email, "safeimagetools@proton.me");
});
