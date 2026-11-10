const expectedSourceCommit = process.argv[2] ?? null;
if (expectedSourceCommit && !/^[a-f0-9]{40}$/i.test(expectedSourceCommit)) throw new Error('Expected API source SHA must be a full Git commit ID');
const deadline = Date.now() + 12 * 60_000;
while (Date.now() < deadline) {
  try {
    const response = await fetch('https://premium-worker-staging-staging.up.railway.app/health', { signal: AbortSignal.timeout(10000) });
    if (response.ok) {
      const body = await response.json();
      if (body.ok === true && (!expectedSourceCommit || body.release?.sourceCommit === expectedSourceCommit)) {
        console.log(`Staging backend is healthy; API source=${body.release?.sourceCommit ?? 'unavailable'} release=${body.release?.releaseId ?? 'unavailable'}.`);
        process.exit(0);
      }
    }
  } catch { /* Cold startup can briefly return 502 or time out. */ }
  await new Promise(resolve => setTimeout(resolve, 5000));
}
throw new Error(expectedSourceCommit
  ? 'Staging backend did not become healthy on the expected API source commit within twelve minutes'
  : 'Staging backend did not become healthy within twelve minutes');
