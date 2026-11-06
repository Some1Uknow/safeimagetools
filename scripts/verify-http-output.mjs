import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, host, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not determine the preview port."));
        return;
      }
      server.close((error) => (error ? reject(error) : resolve(address.port)));
    });
  });
}

const port = await getFreePort();
const previewCommand = process.platform === "win32" ? "pnpm.cmd" : "pnpm";
const previewStart = spawnSync(
  previewCommand,
  ["exec", "astro", "preview", "--background", "--host", host, "--port", String(port)],
  { env: process.env, encoding: "utf8" },
);
const previewOutput = `${previewStart.stdout ?? ""}${previewStart.stderr ?? ""}`;
const previewUrl = previewOutput.match(/Preview server (?:already )?running at (https?:\/\/[^\s)]+)/)?.[1];
const ownsPreview = /Preview server running at /.test(previewOutput);

try {
  assert.equal(previewStart.status, 0, `could not start Astro preview:\n${previewOutput}`);
  assert.ok(previewUrl, `Astro preview did not report a URL:\n${previewOutput}`);

  const baseUrl = previewUrl;
  const deadline = Date.now() + 10000;
  let previewReady = false;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/`);
      if (response.status === 200) {
        previewReady = true;
        break;
      }
    } catch {
      // The preview server may not be listening yet.
    }
    await delay(100);
  }

  assert.ok(previewReady, `preview server did not become reachable:\n${previewOutput}`);
  const homepage = await fetch(`${baseUrl}/`);
  assert.equal(homepage.status, 200, `preview did not become ready:\n${previewOutput}`);

  const [sitemapXml, sitemapTxt] = await Promise.all([
    fetch(`${baseUrl}/sitemap.xml`),
    fetch(`${baseUrl}/sitemap.txt`),
  ]);
  const [sitemapXmlBody, sitemapTxtBody] = await Promise.all([
    sitemapXml.text(),
    sitemapTxt.text(),
  ]);
  assert.equal(sitemapXml.status, 200, "/sitemap.xml must return HTTP 200");
  assert.match(
    sitemapXml.headers.get("content-type") ?? "",
    /^(?:application|text)\/xml(?:;|$)/i,
    "/sitemap.xml must be served with an XML media type",
  );
  assert.match(sitemapXmlBody, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.equal(sitemapTxt.status, 200, "/sitemap.txt must return HTTP 200");
  assert.match(
    sitemapTxt.headers.get("content-type") ?? "",
    /^text\/plain(?:\s*;\s*charset=utf-8)?$/i,
    "/sitemap.txt must be served as plain text",
  );
  assert.ok(sitemapTxtBody.endsWith("\n"), "/sitemap.txt must end with a newline");
  const sitemapXmlUrls = [...sitemapXmlBody.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
  const sitemapTxtUrls = sitemapTxtBody.slice(0, -1).split("\n");
  assert.deepEqual(sitemapTxtUrls, sitemapXmlUrls, "XML and TXT endpoints must expose the same URL inventory");

  for (const [route, heading] of [
    ["/crop-image-4x5", "Crop an image to 4:5"],
    ["/crop-image-3x4", "Crop an image to 3:4"],
    ["/crop-image-4x3", "Crop an image to 4:3"],
    ["/compress-image-to-50kb", "Compress an image to 50KB or less"],
    ["/square-image", "Make an Image Square"],
    ["/square-image-cropper", "Square Image Cropper"],
    ["/passport-size-photo", "Crop a passport photo to 600 × 600 pixels"],
    ["/passport-photo-maker", "Make a passport photo print sheet"],
    ["/guides", "Guides"],
    ["/guides/image-aspect-ratios", "Image aspect ratios explained"],
    ["/guides/crop-vs-resize", "Cropping vs resizing an image"],
    ["/guides/how-to-make-passport-size-photo", "How to make a passport-size photo"],
    ["/guides/how-to-resize-photo-for-a-form", "How to resize a photo for an online form"],
  ]) {
    const response = await fetch(`${baseUrl}${route}`);
    const body = await response.text();
    assert.equal(response.status, 200, `${route} must return HTTP 200`);
    assert.match(response.headers.get("content-type") ?? "", /text\/html/i, `${route} must return HTML`);
    assert.match(body, new RegExp(`<h1\\b[^>]*>${heading}<\\/h1>`), `${route} must render its page heading`);
  }

  const unknownPath = "/some-path-that-does-not-exist";
  const notFound = await fetch(`${baseUrl}${unknownPath}`);
  const notFoundBody = await notFound.text();

  assert.equal(notFound.status, 404, "an unknown route must return HTTP 404");
  assert.doesNotMatch(
    notFoundBody,
    /<title>Free Online Image Editor Without Watermark \| SafeImageTools<\/title>/,
    "an unknown route must not return the homepage shell",
  );
  assert.doesNotMatch(notFoundBody, /<nav\b/i, "the 404 page should not render the primary navigation shell");
  assert.doesNotMatch(notFoundBody, /<footer\b/i, "the 404 page should not render the site footer shell");
  for (const href of ["/", "/sitemap.xml", "/llms.txt"]) {
    assert.match(
      notFoundBody,
      new RegExp(`href="${href.replace(".", "\\.")}"`),
      `the 404 page is missing recovery link: ${href}`,
    );
  }

  console.log("Verified unknown routes return 404 without the homepage shell.");
} finally {
  if (ownsPreview) {
    spawnSync(previewCommand, ["exec", "astro", "preview", "stop"], {
      env: process.env,
      encoding: "utf8",
    });
  }
}
