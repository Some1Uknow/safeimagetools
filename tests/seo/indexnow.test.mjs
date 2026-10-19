import assert from "node:assert/strict";
import test from "node:test";
import { submitIndexNow } from "../../scripts/seo/submit-indexnow.mjs";

const site = "https://safeimagetools.com";
const key = "6eac109f5bc542948fd7b789f361deef";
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
