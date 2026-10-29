const deadline = Date.now() + 180000;
while (Date.now() < deadline) {
  try {
    const response = await fetch('https://premium-worker-staging-staging.up.railway.app/health', { signal: AbortSignal.timeout(10000) });
    if (response.ok && (await response.json()).ok === true) { console.log('Staging backend is healthy.'); process.exit(0); }
  } catch { /* Cold startup can briefly return 502 or time out. */ }
  await new Promise(resolve => setTimeout(resolve, 5000));
}
throw new Error('Staging backend did not become healthy within three minutes');
