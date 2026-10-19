import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { submitIndexNow } from "../../scripts/seo/submit-indexnow.mjs";

const site = "https://safeimagetools.com";
const key = "9bc736b82c684cb5ad9fbe872c079f07";
const sitemap = `<?xml version="1.0"?><urlset><url><loc>${site}/</loc></url><url><loc>${site}/resize-image</loc></url></urlset>`;

test("submits only live canonical URLs with the published key", async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (url.endsWith(`${key}.txt`)) return new Response(key);
    if (url.endsWith("sitemap.xml")) return new Response(sitemap);
    return new Response("", { status: 200 });
  };
  const result = await submitIndexNow({ urls: [`${site}/resize-image`], fetchImpl });
  assert.deepEqual(result, { status: 200, count: 1 });
  assert.equal(calls[2].url, "https://www.bing.com/indexnow");
  assert.deepEqual(JSON.parse(calls[2].options.body), {
    host: "safeimagetools.com",
    key,
    keyLocation: `${site}/${key}.txt`,
    urlList: [`${site}/resize-image`],
  });
});

test("rejects a URL absent from the live sitemap before notifying Bing", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return new Response(url.endsWith("sitemap.xml") ? sitemap : key);
  };
  await assert.rejects(
    submitIndexNow({ urls: [`${site}/missing`], fetchImpl }),
    /live canonical sitemap/,
  );
  assert.equal(calls.length, 2);
});


test("the configured key matches its public root verification file", async () => {
  assert.equal((await readFile(new URL(`../../public/${key}.txt`, import.meta.url), "utf8")).trim(), key);
});

test("dry run validates the key and live sitemap without submitting", async () => {
  const methods = [];
  const fetchImpl = async (url, options) => {
    methods.push(options?.method ?? "GET");
    return new Response(url.endsWith("sitemap.xml") ? sitemap : key);
  };
  assert.deepEqual(await submitIndexNow({ urls: [], dryRun: true, fetchImpl }), { status: "dry-run", count: 2 });
  assert.deepEqual(methods, ["GET", "GET"]);
});

test("a missing or mismatched live key prevents submission", async () => {
  let posts = 0;
  await assert.rejects(submitIndexNow({ urls: [], fetchImpl: async (url, options) => {
    if (options?.method === "POST") posts++;
    return new Response(url.endsWith("sitemap.xml") ? sitemap : "different-key");
  } }), /key file is unavailable or does not match/);
  assert.equal(posts, 0);
});
