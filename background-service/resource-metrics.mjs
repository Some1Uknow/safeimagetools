import { monitorEventLoopDelay } from "node:perf_hooks";

// Parent-process samples complement Railway's whole-container measurements.
// They intentionally contain no request bodies, headers, identities or tokens.
export function startResourceMetrics() {
  if (process.env.PREMIUM_RESOURCE_METRICS !== "1") return () => undefined;
  const lag = monitorEventLoopDelay({ resolution: 20 }); lag.enable();
  let cpu = process.cpuUsage(); let started = performance.now();
  const timer = setInterval(() => {
    const now = performance.now(); const elapsed = now - started;
    const consumed = process.cpuUsage(cpu); cpu = process.cpuUsage(); started = now;
    const memory = process.memoryUsage();
    console.log(JSON.stringify({ event: "parent_resources", apiEnabled: process.env.RAILWAY_API_ENABLED === "1", rssBytes: memory.rss, heapUsedBytes: memory.heapUsed, cpuMs: (consumed.user + consumed.system) / 1000, elapsedMs: Math.round(elapsed), eventLoopP99Ms: Number((lag.percentile(99) / 1e6).toFixed(2)) }));
    lag.reset();
  }, 10000);
  timer.unref();
  return () => { clearInterval(timer); lag.disable(); };
}
