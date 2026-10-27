import { appendFile, mkdir, readFile, readdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import net from "node:net";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const reportsDirectory = path.join(root, "reports/lighthouse");
const require = createRequire(import.meta.url);
const playwrightPackage = require.resolve("@playwright/test/package.json");
const playwrightRequire = createRequire(playwrightPackage);
const chromePath = process.env.CHROME_PATH ?? playwrightRequire("playwright").chromium.executablePath();
const astroPackage = require.resolve("astro/package.json");
const astroCli = path.join(path.dirname(astroPackage), "bin/astro.mjs");
const lighthouseVersion = require("lighthouse/package.json").version;
const sourceRevision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const workingTreeDirty = Boolean(
  execFileSync("git", ["status", "--short"], { cwd: root, encoding: "utf8" }).trim(),
);

const strategy = process.argv[2];
const routeArg = process.argv.slice(3).find((arg) => arg.startsWith("--route="));
const requestedRoute = routeArg?.slice("--route=".length) ?? "/";

if (!new Set(["mobile", "desktop", "check"]).has(strategy)) {
  throw new Error("Usage: node scripts/perf/run-lighthouse.mjs <mobile|desktop|check> [--route=/path]");
}

try {
  await stat(path.join(root, "dist/index.html"));
} catch {
  throw new Error("No production build found in dist/. Run pnpm build:fast first.");
}

try {
  await stat(chromePath);
} catch {
  throw new Error(`Chromium was not found at ${chromePath}. Run pnpm exec playwright install chromium.`);
}

await mkdir(reportsDirectory, { recursive: true });

async function loadPreviousRuns() {
  const runs = [];
  const knownReports = new Set();
  try {
    for (const line of (await readFile(path.join(reportsDirectory, "runs.jsonl"), "utf8")).split("\n")) {
      if (!line.trim()) continue;
      const run = JSON.parse(line);
      runs.push(run);
      knownReports.add(run.reportPath);
    }
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  for (const file of await readdir(reportsDirectory)) {
    if (!file.endsWith(".report.json")) continue;
    const reportPath = path.join(reportsDirectory, file);
    const relativeReportPath = path.relative(root, reportPath);
    if (knownReports.has(relativeReportPath)) continue;
    const report = JSON.parse(await readFile(reportPath, "utf8"));
    const audit = report.audits;
    runs.push({
      id: file.replace(/\.report\.json$/, ""),
      route: new URL(report.finalUrl ?? report.requestedUrl).pathname,
      strategy: report.configSettings?.formFactor,
      scores: {
        performance: Math.round((report.categories.performance.score ?? 0) * 100),
      },
      metrics: {
        fcpSeconds: Number((audit["first-contentful-paint"].numericValue / 1000).toFixed(3)),
        lcpSeconds: Number((audit["largest-contentful-paint"].numericValue / 1000).toFixed(3)),
        cls: audit["cumulative-layout-shift"].numericValue,
        tbtMs: audit["total-blocking-time"].numericValue,
      },
      reportPath: relativeReportPath,
    });
  }
  return runs;
}

const previousRuns = await loadPreviousRuns();

function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not reserve a local preview port."));
        return;
      }
      server.close((error) => error ? reject(error) : resolve(address.port));
    });
  });
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function startPreview() {
  const port = await getFreePort();
  const child = spawn(process.execPath, [astroCli, "preview", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: root,
    env: { ...process.env, ASTRO_PREVIEW_BACKGROUND: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let previewOutput = "";
  const captureOutput = (chunk) => {
    previewOutput = `${previewOutput}${chunk}`.slice(-4000);
  };
  child.stdout.on("data", captureOutput);
  child.stderr.on("data", captureOutput);
  const childExit = new Promise((resolve) => {
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });

  for (let attempt = 0; attempt < 100; attempt += 1) {
    const exited = await Promise.race([childExit, wait(100).then(() => null)]);
    if (exited) {
      throw new Error(`Astro preview exited (${exited.signal ?? exited.code}) before becoming ready.\n${previewOutput}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/`);
      if (response.ok) {
        return {
          origin: `http://127.0.0.1:${port}`,
          stop: async () => {
            if (child.exitCode !== null || child.signalCode !== null) return;
            child.kill("SIGTERM");
            const stopped = await Promise.race([childExit.then(() => true), wait(3000).then(() => false)]);
            if (!stopped) child.kill("SIGKILL");
          },
        };
      }
    } catch {
      // The preview server is still starting.
    }
    await wait(100);
  }

  child.kill("SIGTERM");
  throw new Error(`Astro preview did not become ready on 127.0.0.1:${port}.\n${previewOutput}`);
}

function runCommand(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, env, stdio: "inherit" });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(command)} failed (${signal ?? code}).`));
    });
  });
}

function safeSlug(route) {
  return route === "/" ? "home" : route.replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9]+/g, "-");
}

function timestamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function seconds(value) {
  return Number.isFinite(value) ? Number((value / 1000).toFixed(3)) : null;
}

async function runAudit(preview, target, runNumber) {
  const url = new URL(target.route, preview.origin).toString();
  const id = `${target.strategy}-${safeSlug(target.route)}-${timestamp()}-${runNumber}`;
  const outputPrefix = path.join(reportsDirectory, id);
  const lighthouseArgs = [
    url,
    "--quiet",
    "--save-assets",
    "--output=json",
    "--output=html",
    `--output-path=${outputPrefix}`,
    ...(target.strategy === "mobile" ? ["--form-factor=mobile"] : ["--preset=desktop"]),
  ];

  console.log(`Running Lighthouse ${target.strategy} on ${target.route} (${runNumber}).`);
  await runCommand(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    ["exec", "lighthouse", ...lighthouseArgs],
    { ...process.env, CHROME_PATH: chromePath, HEADLESS: "1" },
  );

  const reportPath = `${outputPrefix}.report.json`;
  const report = JSON.parse(await readFile(reportPath, "utf8"));
  const audit = report.audits;
  const summary = {
    id,
    url,
    route: target.route,
    strategy: target.strategy,
    lighthouseVersion,
    sourceRevision,
    workingTreeDirty,
    timestamp: new Date().toISOString(),
    scores: {
      performance: Math.round((report.categories.performance.score ?? 0) * 100),
      accessibility: Math.round((report.categories.accessibility.score ?? 0) * 100),
      bestPractices: Math.round((report.categories["best-practices"].score ?? 0) * 100),
      seo: Math.round((report.categories.seo.score ?? 0) * 100),
    },
    metrics: {
      fcpSeconds: seconds(audit["first-contentful-paint"]?.numericValue),
      lcpSeconds: seconds(audit["largest-contentful-paint"]?.numericValue),
      cls: audit["cumulative-layout-shift"]?.numericValue ?? null,
      tbtMs: audit["total-blocking-time"]?.numericValue ?? null,
    },
    lcpElement: audit["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node ?? null,
    layoutShiftCulprits: audit["layout-shift-elements"]?.details?.items ?? [],
    reportPath: path.relative(root, reportPath),
    htmlPath: path.relative(root, `${outputPrefix}.report.html`),
    tracePath: path.relative(root, `${outputPrefix}-0.trace.json`),
    devtoolsLogPath: path.relative(root, `${outputPrefix}-0.devtoolslog.json`),
  };

  await appendFile(path.join(reportsDirectory, "runs.jsonl"), `${JSON.stringify(summary)}\n`);
  console.log(
    `${target.strategy} ${target.route}: Performance ${summary.scores.performance}, ` +
    `A11y ${summary.scores.accessibility}, Best Practices ${summary.scores.bestPractices}, SEO ${summary.scores.seo}; ` +
    `FCP ${summary.metrics.fcpSeconds}s, LCP ${summary.metrics.lcpSeconds}s, ` +
    `CLS ${summary.metrics.cls}, TBT ${summary.metrics.tbtMs}ms.`,
  );
  console.log(`Report: ${summary.reportPath}; trace: ${summary.tracePath}`);
  return summary;
}

const targets = strategy === "check"
  ? [
      ...Array.from({ length: 3 }, () => ({ strategy: "mobile", route: "/" })),
      ...Array.from({ length: 3 }, () => ({ strategy: "desktop", route: "/" })),
      { strategy: "mobile", route: "/resize-image" },
      { strategy: "desktop", route: "/resize-image" },
      { strategy: "mobile", route: "/background-remover" },
      { strategy: "desktop", route: "/background-remover" },
    ]
  : [{ strategy, route: requestedRoute }];

const preview = await startPreview();
const results = [];
try {
  for (let index = 0; index < targets.length; index += 1) {
    results.push(await runAudit(preview, targets[index], index + 1));
  }
} finally {
  await preview.stop();
}

if (strategy === "check") {
  const failures = [];
  for (const result of results) {
    if (result.scores.performance !== 100) failures.push(`${result.strategy} ${result.route}: Performance ${result.scores.performance}`);
    if (result.metrics.cls === null || result.metrics.cls > 0.02) failures.push(`${result.strategy} ${result.route}: CLS ${result.metrics.cls}`);
    for (const [name, score] of Object.entries({
      Accessibility: result.scores.accessibility,
      "Best Practices": result.scores.bestPractices,
      SEO: result.scores.seo,
    })) {
      if (score !== 100) failures.push(`${result.strategy} ${result.route}: ${name} ${score}`);
    }
  }

  const roots = results.filter((result) => result.route === "/");
  for (const device of ["mobile", "desktop"]) {
    const deviceRuns = roots.filter((result) => result.strategy === device);
    if (deviceRuns.length !== 3) failures.push(`${device}: expected 3 homepage runs, got ${deviceRuns.length}`);

    const prior = previousRuns.filter((result) => result.route === "/" && result.strategy === device).slice(-3);
    if (deviceRuns.length === 3 && prior.length > 0) {
      const median = (values) => values.sort((left, right) => left - right)[Math.floor(values.length / 2)];
      const previous = {
        performance: median(prior.map((result) => result.scores.performance)),
        fcpSeconds: median(prior.map((result) => result.metrics.fcpSeconds)),
        lcpSeconds: median(prior.map((result) => result.metrics.lcpSeconds)),
        cls: median(prior.map((result) => result.metrics.cls)),
        tbtMs: median(prior.map((result) => result.metrics.tbtMs)),
      };
      const current = {
        performance: median(deviceRuns.map((result) => result.scores.performance)),
        fcpSeconds: median(deviceRuns.map((result) => result.metrics.fcpSeconds)),
        lcpSeconds: median(deviceRuns.map((result) => result.metrics.lcpSeconds)),
        cls: median(deviceRuns.map((result) => result.metrics.cls)),
        tbtMs: median(deviceRuns.map((result) => result.metrics.tbtMs)),
      };
      console.log(
        `${device} median vs prior: Performance ${current.performance} vs ${previous.performance}; ` +
        `FCP ${current.fcpSeconds}s vs ${previous.fcpSeconds}s; LCP ${current.lcpSeconds}s vs ${previous.lcpSeconds}s; ` +
        `CLS ${current.cls} vs ${previous.cls}; TBT ${current.tbtMs}ms vs ${previous.tbtMs}ms.`,
      );
      if (current.performance < previous.performance - 1) failures.push(`${device}: median Performance regressed from ${previous.performance} to ${current.performance}`);
      if (current.fcpSeconds > previous.fcpSeconds + Math.max(0.2, previous.fcpSeconds * 0.15)) failures.push(`${device}: median FCP regressed from ${previous.fcpSeconds}s to ${current.fcpSeconds}s`);
      if (current.lcpSeconds > previous.lcpSeconds + Math.max(0.3, previous.lcpSeconds * 0.15)) failures.push(`${device}: median LCP regressed from ${previous.lcpSeconds}s to ${current.lcpSeconds}s`);
      if (current.cls > Math.max(0.02, previous.cls + 0.005)) failures.push(`${device}: median CLS regressed from ${previous.cls} to ${current.cls}`);
      if (current.tbtMs > previous.tbtMs + Math.max(100, previous.tbtMs * 0.15)) failures.push(`${device}: median TBT regressed from ${previous.tbtMs}ms to ${current.tbtMs}ms`);
    } else if (prior.length === 0) {
      console.log(`${device}: no previous homepage run found; score targets were checked without a regression comparison.`);
    }
  }

  if (failures.length) {
    console.error("Performance check did not meet its score targets:");
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
  } else {
    console.log("All six homepage runs and four representative tool-page runs met the Lighthouse targets.");
  }
}
