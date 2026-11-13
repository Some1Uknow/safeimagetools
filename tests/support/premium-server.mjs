import { createServer } from "node:http";
import { createImageMemoryStorage } from "./image-memory-storage.mjs";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

function installTestEmailCapture(capturedEmails) {
  const originalFetch = globalThis.fetch;
  const captureFetch = async (input, init) => {
    const requestUrl = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    if (requestUrl.origin === "https://mail.test.invalid" && requestUrl.pathname === "/send") {
      const payload = JSON.parse(String(init?.body ?? "{}"));
      const subject = String(payload.subject ?? "");
      const kind = subject.toLowerCase().includes("reset") ? "reset" : "verify";
      const url = String(payload.text ?? "")
        .split("Open this link to continue: ")[1]
        ?.split(/\r?\n/)[0]
        ?.trim();
      const to = payload.to;
      if (typeof to !== "string" || !url) {
        return new Response("Invalid test email payload.", { status: 400 });
      }
      capturedEmails.push({ to, subject, url, kind });
      return new Response(JSON.stringify({ id: `premium-test-email-${capturedEmails.length}` }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return originalFetch(input, init);
  };
  globalThis.fetch = captureFetch;
  return () => {
    if (globalThis.fetch === captureFetch) globalThis.fetch = originalFetch;
  };
}

export function configurePremiumTestEnvironment({origin = `http://127.0.0.1:${process.env.PREMIUM_TEST_PORT ?? 4345}`} = {}) {
  process.env.NODE_ENV = "test";
  process.env.PREMIUM_TEST_MODE = "1";
  process.env.BETTER_AUTH_URL = origin;
  process.env.BETTER_AUTH_SECRET = "premium-test-only-secret-do-not-use-outside-tests-0000000000000000";
  process.env.GOOGLE_CLIENT_ID = "premium-test-google-client";
  process.env.GOOGLE_CLIENT_SECRET = "premium-test-google-secret";
  process.env.AUTH_EMAIL_PASSWORD_ENABLED = "true";
  process.env.AUTH_EMAIL_SENDER_URL = "https://mail.test.invalid/send";
  process.env.AUTH_EMAIL_SENDER_API_KEY = "premium-test-only-mail-key";
  process.env.AUTH_EMAIL_SENDER_FROM = "SafeImageTools Test <auth@iloveimg.fun>";
  process.env.PREMIUM_IMAGE_PROCESSING_ENABLED = "true";
  process.env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST = "*";
  process.env.IMAGE_JOB_RESERVATION_USD_MICRO = "10000";
  process.env.IMAGE_RENDER_RESERVATION_USD_MICRO = "10000";
  process.env.IMAGE_CPU_USD_MICRO_PER_SECOND = "1000";
  process.env.IMAGE_STORAGE_USD_MICRO_PER_MIB = "100";
  process.env.IMAGE_EGRESS_USD_MICRO_PER_MIB = "100";
}

async function staticPath(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
  const requested = decoded === "/" ? "/index.html" : decoded;
  let candidate = resolve(root, `.${requested}`);
  if (!candidate.startsWith(`${root}${sep}`)) return undefined;
  try {
    const info = await stat(candidate);
    if (info.isDirectory()) candidate = resolve(candidate, "index.html");
  } catch {
    if (!extname(candidate)) candidate += ".html";
  }
  if (!candidate.startsWith(`${root}${sep}`)) return undefined;
  return candidate;
}

export async function startPremiumServer({ port = Number(process.env.PREMIUM_TEST_PORT ?? 4345), root = resolve("dist"), imageStorage, imageProcessor, autoProcessImages = false, disableExternalBilling = false } = {}) {
  if (process.env.PREMIUM_TEST_MODE !== "1") {
    throw new Error("The Premium local runtime can only be started by the test process.");
  }
  if (!process.env.TEST_DATABASE_URL) throw new Error("Set TEST_DATABASE_URL before starting the Premium test runtime.");

  const [
    { setImageStorageForTest },
    { default: authRoute },
    { default: setPasswordRoute },
    { default: checkoutRoute },
    { default: checkoutStatusRoute },
    { default: billingPlansRoute },
    { default: billingStatusRoute },
    { default: billingPortalRoute },
    { default: dodoWebhookRoute },
    { default: imageCreateRoute },
    { default: imageSubmitRoute },
    { default: imageStatusRoute },
    { default: imageCancelRoute },
    { default: imageClaimRoute },
    { default: imageRenderRoute },
    { default: imageDownloadRoute },
    { default: batchCreditsRoute },
  ] = await Promise.all([
    import("../../api/_lib/image-storage.ts"),
    import("../../api/_handlers/auth/[...all].ts"),
    import("../../api/_handlers/account/set-password.ts"),
    import("../../api/_handlers/billing/checkout.ts"),
    import("../../api/_handlers/billing/checkout-status.ts"),
    import("../../api/_handlers/billing/plans.ts"),
    import("../../api/_handlers/billing/status.ts"),
    import("../../api/_handlers/billing/portal.ts"),
    import("../../api/dodo-webhook.ts"),
    import("../../api/_handlers/images/create.ts"),
    import("../../api/_handlers/images/submit.ts"),
    import("../../api/_handlers/images/status.ts"),
    import("../../api/_handlers/images/cancel.ts"),
    import("../../api/_handlers/images/claim.ts"),
    import("../../api/_handlers/images/render.ts"),
    import("../../api/_handlers/images/download.ts"),
    import("../../api/_handlers/batch/credits.ts"),
  ]);
  const storage = imageStorage ?? createImageMemoryStorage(`http://127.0.0.1:${port}`);
  setImageStorageForTest(storage);
  const capturedEmails = [];
  const restoreFetch = installTestEmailCapture(capturedEmails);

  return startStaticRuntime({
    authRoute,
    setPasswordRoute,
    checkoutRoute,
    checkoutStatusRoute,
    billingPlansRoute,
    billingStatusRoute,
    billingPortalRoute,
    dodoWebhookRoute,
    batchCreditsRoute,
    imageRoutes: {
      create: imageCreateRoute,
      submit: imageSubmitRoute,
      status: imageStatusRoute,
      cancel: imageCancelRoute,
      claim: imageClaimRoute,
      render: imageRenderRoute,
      download: imageDownloadRoute,
    },
    imageStorage: storage,
    imageProcessor,
    autoProcessImages,
    disableExternalBilling,
    port,
    root,
    capturedEmails,
    restoreFetch,
  });
}

async function startStaticRuntime({
  authRoute,
  setPasswordRoute,
  checkoutRoute,
  checkoutStatusRoute,
  billingPlansRoute,
  billingStatusRoute,
  billingPortalRoute,
  dodoWebhookRoute,
  imageRoutes,
  imageStorage,
  imageProcessor,
  autoProcessImages = false,
  disableExternalBilling = false,
  batchCreditsRoute,
  port,
  root,
  capturedEmails = [],
  restoreFetch = () => {},
}) {
  const absoluteRoot = resolve(root);
  let automaticWorkerRun = null;
  let automaticWorkerError = null;
  let automaticWorkerRequested = false;
  const runAutomaticWorker = () => {
    if (!autoProcessImages || !imageProcessor) return;
    automaticWorkerRequested = true;
    if (automaticWorkerRun) return;
    automaticWorkerRun = (async () => {
      const { claimNextImageWork } = await import("../../api/_lib/image-jobs.ts");
      const { getDatabasePool } = await import("../../api/_lib/db.ts");
      const { processClaimedImageWork } = await import("../../background-service/image-worker.mjs");
      do {
        automaticWorkerRequested = false;
        for (let count = 0; count < 20; count += 1) {
          const work = await claimNextImageWork();
          if (!work) break;
          await processClaimedImageWork({ pool: getDatabasePool(), storage: imageStorage, processor: imageProcessor, work });
        }
      } while (automaticWorkerRequested);
    })().catch((error) => {
      automaticWorkerError = error instanceof Error ? error.message : "test_worker_failed";
    }).finally(() => {
      automaticWorkerRun = null;
      if (automaticWorkerRequested && !automaticWorkerError) runAutomaticWorker();
    });
  };
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      if (process.env.PREMIUM_TEST_MODE === "1" && imageStorage && request.method === "POST" && url.pathname.startsWith("/__test-storage/upload/")) {
        await acceptTestUpload(request, response, imageStorage, url.pathname.split("/").at(-1));
        return;
      }
      if (process.env.PREMIUM_TEST_MODE === "1" && imageStorage && request.method === "GET" && url.pathname.startsWith("/__test-storage/download/")) {
        const token = url.pathname.split("/").at(-1) ?? "";
        const object = imageStorage.readSignedDownload(token);
        if (!object) {
          response.writeHead(403, { "Cache-Control": "private, no-store" }).end();
          return;
        }
        response.writeHead(200, { "Content-Type": object.contentType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" }).end(object.bytes);
        return;
      }
      if (process.env.PREMIUM_TEST_MODE === "1" && imageProcessor && request.method === "POST" && url.pathname === "/__test/image/process") {
        const { claimNextImageWork } = await import("../../api/_lib/image-jobs.ts");
        const { getDatabasePool } = await import("../../api/_lib/db.ts");
        const { processClaimedImageWork } = await import("../../background-service/image-worker.mjs");
        const work = await claimNextImageWork();
        if (!work) {
          response.writeHead(204, { "Cache-Control": "private, no-store" }).end();
          return;
        }
        const result = await processClaimedImageWork({ pool: getDatabasePool(), storage: imageStorage, processor: imageProcessor, work });
        response.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store" }).end(JSON.stringify({ data: result }));
        return;
      }
      if (process.env.PREMIUM_TEST_MODE === "1" && request.method === "GET" && url.pathname === "/__test/image-review.html") {
        const harness = await readFile(resolve("tests/support/image-review.html"));
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(harness);
        return;
      }
      if (url.pathname.startsWith("/api/auth/")) {
        await authRoute(request, response);
        return;
      }
      if (url.pathname === "/api/account/set-password") {
        await setPasswordRoute(request, response);
        return;
      }
      if (url.pathname === "/api/billing/checkout") {
        if (disableExternalBilling) {
          sendLocalBillingDisabled(response);
          return;
        }
        await checkoutRoute(request, response);
        return;
      }
      if (url.pathname === "/api/billing/checkout-status") {
        if (disableExternalBilling) {
          sendLocalBillingDisabled(response);
          return;
        }
        await checkoutStatusRoute(request, response);
        return;
      }
      if (url.pathname === "/api/billing/plans") {
        billingPlansRoute(request, response);
        return;
      }
      if (url.pathname === "/api/billing/status") {
        await billingStatusRoute(request, response);
        return;
      }
      if (url.pathname === "/api/billing/portal") {
        if (disableExternalBilling) {
          sendLocalBillingDisabled(response);
          return;
        }
        await billingPortalRoute(request, response);
        return;
      }
      if (url.pathname === "/api/dodo-webhook") {
        if (disableExternalBilling) {
          sendLocalBillingDisabled(response);
          return;
        }
        await dodoWebhookRoute(request, response);
        return;
      }
      if (url.pathname === "/api/batch/credits" && batchCreditsRoute) {
        await batchCreditsRoute(request, response);
        return;
      }
      const imageRoute = {
        "/api/images/create": imageRoutes?.create,
        "/api/images/submit": imageRoutes?.submit,
        "/api/images/status": imageRoutes?.status,
        "/api/images/cancel": imageRoutes?.cancel,
        "/api/images/claim": imageRoutes?.claim,
        "/api/images/render": imageRoutes?.render,
        "/api/images/download": imageRoutes?.download,
      }[url.pathname];
      if (imageRoute) {
        await imageRoute(request, response);
        if (response.statusCode < 400 && ["/api/images/submit", "/api/images/render"].includes(url.pathname)) runAutomaticWorker();
        return;
      }
      if (url.pathname.startsWith("/api/")) {
        response.writeHead(404, {
          "Cache-Control": "private, no-store",
          "Content-Type": "application/json; charset=utf-8",
        }).end(JSON.stringify({ error: { code: "not_found", message: "Route not found." } }));
        return;
      }

      const filePath = await staticPath(absoluteRoot, url.pathname);
      if (!filePath) {
        response.writeHead(404, { "Cache-Control": "no-store" }).end("Not found");
        return;
      }
      const body = await readFile(filePath);
      response.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": mimeTypes[extname(filePath)] ?? "application/octet-stream",
      }).end(body);
    } catch {
      if (!response.headersSent) {
        response.writeHead(500, { "Cache-Control": "private, no-store" }).end("Local Premium test runtime failed.");
      } else {
        response.destroy();
      }
    }
  });

  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(port, "127.0.0.1", () => {
      server.off("error", rejectListen);
      resolveListen();
    });
  });

  return {
    origin: process.env.BETTER_AUTH_URL ?? `http://127.0.0.1:${port}`,
    emails: () => capturedEmails.map((email) => ({ ...email })),
    clearEmails: () => capturedEmails.splice(0, capturedEmails.length),
    imageStorage,
    automaticWorkerError: () => automaticWorkerError,
    close: async () => {
      try {
        if (typeof server.closeAllConnections === "function") {
          server.closeAllConnections();
        }
        await new Promise((resolveClose, rejectClose) => {
          server.close((error) => error ? rejectClose(error) : resolveClose());
        });
      } finally {
        restoreFetch();
      }
    },
  };
}

function sendLocalBillingDisabled(response) {
  response.writeHead(503, {
    "Cache-Control": "private, no-store",
    "Content-Type": "application/json; charset=utf-8",
  }).end(JSON.stringify({ error: { code: "local_billing_disabled", message: "Checkout and payment actions are disabled in the local UX runtime." } }));
}

async function acceptTestUpload(request, response, storage, token) {
  const type = request.headers["content-type"] ?? "";
  const boundary = /^multipart\/form-data\s*;\s*boundary=(?:"([^"]+)"|([^;]+))/i.exec(type);
  if (!boundary || !token) {
    response.writeHead(400, { "Cache-Control": "private, no-store" }).end();
    return;
  }
  const separator = Buffer.from(`--${boundary[1] ?? boundary[2]}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > 10 * 1024 * 1024 + 64 * 1024) {
      response.writeHead(413, { "Cache-Control": "private, no-store" }).end();
      return;
    }
    chunks.push(bytes);
  }
  const body = Buffer.concat(chunks, size);
  const fields = {};
  let file;
  let contentType;
  let cursor = 0;
  while (true) {
    const start = body.indexOf(separator, cursor);
    if (start < 0) break;
    const headerStart = start + separator.byteLength + 2;
    if (body.subarray(start + separator.byteLength, start + separator.byteLength + 2).toString() === "--") break;
    const headerEnd = body.indexOf(Buffer.from("\r\n\r\n"), headerStart);
    if (headerEnd < 0) break;
    const next = body.indexOf(separator, headerEnd + 4);
    if (next < 0) break;
    let value = body.subarray(headerEnd + 4, next);
    if (value.subarray(-2).toString() === "\r\n") value = value.subarray(0, -2);
    const headers = body.subarray(headerStart, headerEnd).toString("utf8");
    const name = /name="([^"]+)"/i.exec(headers)?.[1];
    if (name === "file") {
      file = Buffer.from(value);
      contentType = /(?:^|\r\n)Content-Type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim();
    } else if (name) {
      fields[name] = value.toString("utf8");
    }
    cursor = next;
  }
  const accepted = file && await storage.acceptUpload(token, { fields, contentType, bytes: file });
  response.writeHead(accepted ? 204 : 403, { "Cache-Control": "private, no-store" }).end();
}

export async function startLocalPremiumServer({ port = Number(process.env.PREMIUM_TEST_PORT ?? 4345), root = resolve("dist") } = {}) {
  if (process.env.PREMIUM_DEV_MODE !== "1") {
    throw new Error("Set PREMIUM_DEV_MODE=1 to start the local Premium development runtime.");
  }
  for (const name of ["DATABASE_URL", "BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) {
    if (!process.env[name]?.trim()) throw new Error(`Set ${name} before starting the local Premium development runtime.`);
  }
  process.env.BETTER_AUTH_URL ??= `http://127.0.0.1:${port}`;
  const [
    { default: authRoute },
    { default: setPasswordRoute },
    { default: checkoutRoute },
    { default: checkoutStatusRoute },
    { default: billingStatusRoute },
    { default: billingPortalRoute },
    { default: dodoWebhookRoute },
    { default: imageCreateRoute },
    { default: imageSubmitRoute },
    { default: imageStatusRoute },
    { default: imageCancelRoute },
    { default: imageClaimRoute },
    { default: imageRenderRoute },
    { default: imageDownloadRoute },
    { default: batchCreditsRoute },
  ] = await Promise.all([
    import("../../api/_handlers/auth/[...all].ts"),
    import("../../api/_handlers/account/set-password.ts"),
    import("../../api/_handlers/billing/checkout.ts"),
    import("../../api/_handlers/billing/checkout-status.ts"),
    import("../../api/_handlers/billing/status.ts"),
    import("../../api/_handlers/billing/portal.ts"),
    import("../../api/dodo-webhook.ts"),
    import("../../api/_handlers/images/create.ts"),
    import("../../api/_handlers/images/submit.ts"),
    import("../../api/_handlers/images/status.ts"),
    import("../../api/_handlers/images/cancel.ts"),
    import("../../api/_handlers/images/claim.ts"),
    import("../../api/_handlers/images/render.ts"),
    import("../../api/_handlers/images/download.ts"),
    import("../../api/_handlers/batch/credits.ts"),
  ]);
  return startStaticRuntime({
    authRoute,
    setPasswordRoute,
    checkoutRoute,
    checkoutStatusRoute,
    billingStatusRoute,
    billingPortalRoute,
    dodoWebhookRoute,
    batchCreditsRoute,
    imageRoutes: { create: imageCreateRoute, submit: imageSubmitRoute, status: imageStatusRoute, cancel: imageCancelRoute, claim: imageClaimRoute, render: imageRenderRoute, download: imageDownloadRoute },
    port,
    root,
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  configurePremiumTestEnvironment();
  const runtime = await startPremiumServer();
  process.stdout.write(`Premium test runtime listening at ${runtime.origin}\n`);
  const close = async () => {
    await runtime.close();
    const database = await import("../../api/_lib/db.ts");
    await database.closeDatabasePool();
  };
  process.once("SIGINT", () => void close().finally(() => process.exit(0)));
  process.once("SIGTERM", () => void close().finally(() => process.exit(0)));
}
