import { test, expect } from "./helpers";
import sharp from "sharp";
import type { Page } from "@playwright/test";

const route = "/ai-image-detector";
const modelUrl = "/models/detectra-v3-vits16-384-d8709d3c39aa69ab862748badce0d4a06e90bf4c.onnx";

async function open(page: Page) {
  await page.goto(route);
  await page.locator('astro-island[component-url*="AIImageDetector"]:not([ssr])').waitFor();
}

test("keeps the detector runtime off the homepage until the tool is opened", async ({ page }) => {
  await page.goto("/");
  const homepageResources = await page.evaluate(() => performance.getEntriesByType("resource").map(entry => entry.name));
  expect(homepageResources.some(name => /ai-detector\.worker|ort-wasm/i.test(name))).toBe(false);
  await open(page);
  await expect(page.getByRole("heading", { name: "Choose an image to analyze" })).toBeVisible();
  const detectorResources = await page.evaluate(() => performance.getEntriesByType("resource").map(entry => entry.name));
  expect(detectorResources.some(name => /ai-detector\.worker|ort-wasm/i.test(name))).toBe(false);
});

test("rejects unsupported, corrupt and oversized files without downloading the model", async ({ page }) => {
  const requests: Array<{ method: string; url: string; body: string }> = [];
  page.on("request", request => requests.push({ method: request.method(), url: request.url(), body: request.postData() ?? "" }));
  await open(page);
  for (const [name, buffer, message] of [
    ["fake.jpg", Buffer.from("not an image"), /not supported|empty|damaged/],
    ["fake.png", Buffer.from("<svg></svg>"), /not supported|empty|damaged/],
  ] as const) {
    await page.getByLabel("Choose an image").setInputFiles({ name, mimeType: name.endsWith(".jpg") ? "image/jpeg" : "image/png", buffer });
    await expect(page.getByRole("alert")).toContainText(message);
    await expect(page.getByRole("heading", { name: "Choose an image to analyze" })).toBeVisible();
  }
  await page.getByLabel("Choose an image").setInputFiles({
    name: "oversized.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
  });
  await expect(page.getByRole("alert")).toContainText("25 MB");
  expect(requests.some(request => request.url === modelUrl)).toBe(false);
  expect(requests.some(request => request.method !== "GET" && request.body.length > 0)).toBe(false);
});

test("shows a cancellable local processing state and preserves privacy-safe requests", async ({ page }) => {
  await page.addInitScript(() => {
    class MockWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: ((event: ErrorEvent) => void) | null = null;

      postMessage() {}

      terminate() {}
    }

    window.Worker = MockWorker as unknown as typeof Worker;
  });
  const requests: Array<{ method: string; url: string; body: string }> = [];
  page.on("request", request => requests.push({ method: request.method(), url: request.url(), body: request.postData() ?? "" }));
  await open(page);
  const source = await sharp({ create: { width: 96, height: 64, channels: 3, background: "#527a9c" } }).png().toBuffer();
  await page.getByLabel("Choose an image").setInputFiles({ name: "private-photo.png", mimeType: "image/png", buffer: source });
  await expect(page.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).evaluate(button => (button as HTMLButtonElement).click());
  await expect(page.getByRole("button", { name: "Select image", exact: true })).toBeVisible();
  expect(requests.some(request => request.method !== "GET" && request.body.length > 0)).toBe(false);
  expect(JSON.stringify(requests)).not.toContain("private-photo");
});

test("keeps the worker alive across progress renders", async ({ page }) => {
  await page.addInitScript(() => {
    class MockWorker {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror: ((event: ErrorEvent) => void) | null = null;
      terminated = false;

      postMessage(message: { type: string; requestId: string }) {
        if (message.type !== "analyze") return;
        setTimeout(() => {
          if (this.terminated) return;
          this.onmessage?.({ data: { type: "progress", requestId: message.requestId, phase: "model", progress: 10 } } as MessageEvent);
        }, 0);
        setTimeout(() => {
          if (this.terminated) return;
          this.onmessage?.({
            data: {
              type: "result",
              requestId: message.requestId,
              result: {
                probabilityAi: 0.42,
                  rawLogit: 0,
                  probabilityRaw: 0.5,
                  probabilityCalibrated: 0.42,
                assessment: "inconclusive",
                provider: "wasm",
                inferenceMs: 12,
                width: 96,
                height: 64,
                format: "png",
              },
            },
          } as MessageEvent);
        }, 20);
      }

      terminate() {
        this.terminated = true;
      }
    }

    window.Worker = MockWorker as unknown as typeof Worker;
  });
  await open(page);
  const source = await sharp({ create: { width: 96, height: 64, channels: 3, background: "#527a9c" } }).png().toBuffer();
  await page.getByLabel("Choose an image").setInputFiles({ name: "progress-photo.png", mimeType: "image/png", buffer: source });
  await expect(page.getByRole("heading", { name: "Inconclusive signal" })).toBeVisible();
  await expect(page.getByText("42%")).toBeVisible();
});
