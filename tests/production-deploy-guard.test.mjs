import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const workflow = readFileSync(new URL('../.github/workflows/production-checks.yml', import.meta.url), 'utf8');
const classifier = workflow.split('# BEGIN tested release classifier\n')[1]?.split('# END tested release classifier')[0];
assert.ok(classifier, 'exercise the actual workflow classifier');

function classify(paths, missingBase = false) {
  const cwd = mkdtempSync(join(tmpdir(), 'sit-deploy-scope-'));
  function run(command, args, env = {}) {
    const result = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  }
  try {
    run('git', ['init', '--quiet']);
    run('git', ['config', 'user.name', 'Scope test']);
    run('git', ['config', 'user.email', 'scope@example.invalid']);
    run('git', ['commit', '--quiet', '--allow-empty', '-m', 'base']);
    const base = run('git', ['rev-parse', 'HEAD']);
    for (const path of paths) {
      mkdirSync(dirname(join(cwd, path)), { recursive: true });
      writeFileSync(join(cwd, path), 'fixture\n');
    }
    run('git', ['add', '.']);
    run('git', ['commit', '--quiet', '-m', 'scenario']);
    const output = join(cwd, 'outputs');
    run('bash', ['-e', '-o', 'pipefail', '-c', classifier], {
      BASE_SHA: missingBase ? '' : base,
      HEAD_SHA: run('git', ['rev-parse', 'HEAD']),
      GITHUB_OUTPUT: output,
    });
    return Object.fromEntries(readFileSync(output, 'utf8').trim().split('\n').map(line => line.split('=')));
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

for (const [name, paths, expected] of [
  ['API only', ['api/_lib/sponsorship/billing.ts'], false],
  ['tests only', ['tests/premium/signed-webhook.test.mjs'], false],
  ['workflow guard only', ['.github/workflows/production-checks.yml'], false],
  ['this complete billing release', ['api/_lib/sponsorship/billing.ts', 'tests/sponsorship/integration.test.mjs', 'tests/premium/signed-webhook.test.mjs', '.github/workflows/production-checks.yml', 'tests/production-deploy-guard.test.mjs'], false],
  ['website only', ['src/pages/index.astro'], true],
  ['mixed API and website', ['api/dodo-webhook.ts', 'components/Header.astro'], true],
  ['Cloudflare Worker', ['cloudflare/worker.ts'], true],
  ['shared dependency', ['lib/premium-pricing.ts'], true],
  ['dependency lock', ['pnpm-lock.yaml'], true],
  ['build configuration', ['astro.config.ts'], true],
  ['build script', ['scripts/optimize-onnx-wasm.mjs'], true],
  ['unknown input', ['new-build-config.json'], true],
]) {
  test(`${name}: preserves checks; website deployment=${expected}`, () => {
    assert.deepEqual(classify(paths), { site: 'true', mcp: 'false', deploy_site: String(expected) });
  });
}
test('MCP-only changes preserve their own checks without a website deployment', () => {
  assert.deepEqual(classify(['mcp-app/server.mjs']), { site: 'false', mcp: 'true', deploy_site: 'false' });
});
test('missing baseline conservatively requires all release checks and website deployment', () => {
  assert.deepEqual(classify(['api/dodo-webhook.ts'], true), { site: 'true', mcp: 'true', deploy_site: 'true' });
});
test('workflow separates unchanged build gates from deployment eligibility', () => {
  const build = workflow.split('  site:\n')[1].split('  cloudflare-deploy:')[0];
  assert.match(build, /needs\.changes\.outputs\.site == 'true'/);
  assert.doesNotMatch(build, /needs\.changes\.outputs\.deploy_site/);
  const deploy = workflow.split('  cloudflare-deploy:')[1];
  assert.match(deploy, /needs\.changes\.outputs\.deploy_site == 'true'/);
  assert.match(deploy, /needs\.site\.result == 'success'/);
  assert.match(workflow, /Cloudflare deployment required: \$deploy_site/);
});
