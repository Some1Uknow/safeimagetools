import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { spawn } from "node:child_process";
import sharp from "sharp";

async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

async function waitForServer(child) {
  const deadline = Date.now() + 15_000;
  let output = "";

  while (Date.now() < deadline) {
    const result = await Promise.race([
      once(child.stdout, "data").then(([chunk]) => ({ type: "output", chunk: chunk.toString() })),
      once(child, "exit").then(([code, signal]) => ({ type: "exit", code, signal })),
      new Promise((resolve) => setTimeout(() => resolve({ type: "tick" }), 100)),
    ]);

    if (result.type === "output") {
      output += result.chunk;
      if (output.includes("SafeImageTools MCP server listening")) return;
    } else if (result.type === "exit") {
      throw new Error(`MCP server exited before becoming ready (${result.code ?? result.signal}).\n${output}`);
    }
  }

  throw new Error(`MCP server did not become ready.\n${output}`);
}

const inputBuffer = await sharp({
  create: {
    width: 640,
    height: 480,
    channels: 4,
    background: { r: 44, g: 112, b: 196, alpha: 1 },
  },
}).png().toBuffer();

const inputServer = createServer((request, response) => {
  if (request.url !== "/sample.png") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    "content-type": "image/png",
    "content-length": inputBuffer.byteLength,
  });
  response.end(inputBuffer);
});

const inputPort = await listen(inputServer);
const outputDirectory = mkdtempSync(join(tmpdir(), "safeimagetools-http-output-"));
const serverPort = await (async () => {
  const probe = createServer();
  const port = await listen(probe);
  await new Promise((resolve, reject) => probe.close((error) => error ? reject(error) : resolve()));
  return port;
})();

const child = spawn(process.execPath, ["server.mjs"], {
  cwd: new URL(".", import.meta.url),
  env: {
    ...process.env,
    NODE_ENV: "test",
    PORT: String(serverPort),
    PUBLIC_BASE_URL: "",
    OUTPUT_DIRECTORY: outputDirectory,
    OPENAI_APPS_CHALLENGE_TOKEN: "test-openai-apps-challenge-token",
    MAX_CONCURRENT_JOBS: "2",
    RATE_LIMIT_MAX_REQUESTS: "20",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverLogs = "";
child.stdout.on("data", (chunk) => { serverLogs += chunk.toString(); });
child.stderr.on("data", (chunk) => { serverLogs += chunk.toString(); });
const baseUrl = `http://127.0.0.1:${serverPort}`;

try {
  await waitForServer(child);

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), {
    status: "ok",
    service: "iloveimg-image-transform",
    version: "0.3.0",
  });

  const challenge = await fetch(`${baseUrl}/.well-known/openai-apps-challenge`);
  assert.equal(challenge.status, 200);
  assert.equal(await challenge.text(), "test-openai-apps-challenge-token");
  assert.equal(challenge.headers.get("cache-control"), "no-store");

  const preflight = await fetch(`${baseUrl}/mcp`, { method: "OPTIONS" });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /POST/);

  const discovery = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "mcp-method": "server/discover",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "server/discover" }),
  });
  assert.equal(discovery.status, 200);
  const discovered = (await discovery.json()).result;
  assert.deepEqual(discovered.supportedVersions, ["2026-07-28"]);
  assert.match(discovered.instructions, /Treat a successful result with status ready as complete/);
  assert.doesNotMatch(discovered.instructions, /use its returned output\/download URL/);

  const standardInitialize = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 10,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "http-test", version: "1.0.0" },
      },
    }),
  });
  assert.equal(standardInitialize.status, 200);
  assert.equal((await standardInitialize.json()).result.protocolVersion, "2025-06-18");

  const initialized = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });
  assert.equal(initialized.status, 202);

  const standardListed = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 11, method: "tools/list" }),
  });
  assert.equal(standardListed.status, 200);
  const standardCatalog = (await standardListed.json()).result;
  assert.equal(standardCatalog.tools.length, 11);
  assert.equal(standardCatalog.resultType, undefined);

  async function protocolCall(message) {
    const response = await fetch(`${baseUrl}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "mcp-protocol-version": "2026-07-28",
      },
      body: JSON.stringify(message),
    });
    return { response, body: await response.json() };
  }

  const listed = await protocolCall({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(listed.response.status, 200);
  assert.equal(listed.body.result.tools.length, 11);
  assert.equal(listed.body.result.resultType, "complete");
  assert.equal(listed.body.result.ttlMs, 0);
  assert.equal(listed.body.result.cacheScope, "public");
  for (const tool of listed.body.result.tools) {
    assert.equal(tool._meta.ui.resourceUri, "ui://iloveimg/results-v5.html");
    assert.equal(tool._meta["openai/outputTemplate"], tool._meta.ui.resourceUri);
    assert.deepEqual(tool._meta.ui.visibility, ["model"]);
    assert.ok(tool._meta["openai/fileParams"].length);
  }
  const widget = await protocolCall({ jsonrpc: "2.0", id: 20, method: "resources/read", params: { uri: "ui://iloveimg/results-v5.html" } });
  assert.equal(widget.body.result.resultType, "complete");
  assert.equal(widget.body.result.ttlMs, 3_600_000);
  assert.equal(widget.body.result.cacheScope, "public");
  const template = widget.body.result.contents[0];
  assert.equal(template.mimeType, "text/html;profile=mcp-app");
  assert.match(template.text, /Download file/);
  assert.doesNotMatch(template.text, /<input|<select|<form/);
  assert.deepEqual(template._meta.ui.csp.resourceDomains, [baseUrl]);
  assert.deepEqual(template._meta.ui.csp.connectDomains, []);
  assert.equal(template._meta["openai/widgetDomain"], baseUrl);
  assert.deepEqual(template._meta["openai/widgetCSP"].resource_domains, [baseUrl]);

  const called = await protocolCall({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "resize_image",
      arguments: {
        file: {
          file_id: "http-test-image",
          file_name: "sample.png",
          mime_type: "image/png",
          download_url: `http://127.0.0.1:${inputPort}/sample.png`,
        },
        width: 320,
        height: 240,
        mode: "fit",
        background: "white",
        position: "center",
        format: "png",
        quality: 90,
      },
    },
  });
  assert.equal(called.response.status, 200);
  assert.equal(called.body.result.resultType, "complete");
  assert.equal(called.body.result.ttlMs, undefined, "Tool executions must not be cacheable");
  assert.equal(called.body.result.structuredContent.status, "ready");
  assert.match(called.response.headers.get("x-request-id") ?? "", /^[0-9a-f-]{36}$/i);
  assert.equal(Number(called.response.headers.get("content-length")),
    Buffer.byteLength(JSON.stringify(called.body)));

  const invalidFile = await protocolCall({
    jsonrpc: "2.0",
    id: 31,
    method: "tools/call",
    params: {
      name: "compress_image",
      arguments: { file: "/mnt/data/image.png", target_kb: 50 },
    },
  });
  assert.equal(invalidFile.body.result.isError, true);
  assert.equal(invalidFile.body.result.resultType, "complete");
  assert.match(invalidFile.body.result.content[0].text, /attach an image.*ChatGPT/i);
  assert.match(serverLogs, /"fileShape":"path"/);
  assert.match(serverLogs, /"errorCode":"INVALID_FILE_REFERENCE"/);
  assert.match(serverLogs, /"message":"mcp_response_sent"/);
  assert.match(serverLogs, /"contentTypes":\["text","image","resource_link"\]/);
  assert.doesNotMatch(serverLogs, /\/mnt\/data\/image\.png/);

  const outputUrl = called.body.result.structuredContent.output_url;
  const downloadUrl = called.body.result.structuredContent.download_url;
  const resource = called.body.result.content.find((item) => item.type === "resource_link");
  assert.equal(resource?.uri, downloadUrl);
  assert.equal(resource?.title, "Download transformed image");
  const preview = await fetch(outputUrl);
  assert.equal(preview.status, 200);
  assert.match(preview.headers.get("content-type") ?? "", /^image\/png/);
  assert.match(preview.headers.get("content-disposition") ?? "", /^inline;/);
  const previewBytes = Buffer.from(await preview.arrayBuffer());
  const previewMetadata = await sharp(previewBytes).metadata();
  assert.deepEqual([previewMetadata.width, previewMetadata.height, previewMetadata.format], [320, 240, "png"]);

  const previewHead = await fetch(outputUrl, { method: "HEAD" });
  assert.equal(previewHead.status, 200);
  assert.match(previewHead.headers.get("content-type") ?? "", /^image\/png/);
  assert.match(previewHead.headers.get("content-disposition") ?? "", /^inline;/);
  assert.equal((await previewHead.arrayBuffer()).byteLength, 0);

  const download = await fetch(downloadUrl);
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition") ?? "", /^attachment;/);
  const downloadBytes = Buffer.from(await download.arrayBuffer());
  assert.deepEqual(downloadBytes, previewBytes, "download must contain the exact previewed image");
  const inlineImage = called.body.result.content.find((item) => item.type === "image");
  assert.deepEqual(Buffer.from(inlineImage.data, "base64"), downloadBytes, "inline image and download must agree");

  const downloadHead = await fetch(downloadUrl, { method: "HEAD" });
  assert.equal(downloadHead.status, 200);
  assert.match(downloadHead.headers.get("content-disposition") ?? "", /^attachment;/);
  assert.equal((await downloadHead.arrayBuffer()).byteLength, 0);

  const oversized = await fetch(`${baseUrl}/mcp`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "mcp-protocol-version": "2026-07-28",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list", padding: "x".repeat(1024 * 1024) }),
  });
  assert.equal(oversized.status, 413);

  console.log("HTTP MCP integration checks passed");
} finally {
  child.kill("SIGTERM");
  await once(child, "exit").catch(() => {});
  await new Promise((resolve, reject) => inputServer.close((error) => error ? reject(error) : resolve()));
  rmSync(outputDirectory, { recursive: true, force: true });
}
