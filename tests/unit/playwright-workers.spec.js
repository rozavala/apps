// @ts-check
// Pins the local Playwright worker cap (#680). Playwright's default is half
// the logical cores; with several agents testing at once on the DEV box that
// ran the machine out of memory. Keep local runs at 2 unless asked otherwise.
const { test, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..', '..');

function workersWith(env) {
  const clean = { ...process.env };
  delete clean.CI;
  delete clean.PW_WORKERS;
  const out = execFileSync(process.execPath, ['-e',
    'process.stdout.write(String(require(process.argv[1]).workers))',
    path.join(root, 'playwright.config.js')], { env: { ...clean, ...env } });
  return out.toString();
}

test.describe('Playwright worker cap (#680)', () => {
  test('a local run uses 2 workers by default', () => {
    expect(workersWith({})).toBe('2');
  });

  test('PW_WORKERS overrides it on purpose', () => {
    expect(workersWith({ PW_WORKERS: '4' })).toBe('4');
  });

  test('CI keeps 1 worker', () => {
    expect(workersWith({ CI: 'true' })).toBe('1');
  });

  test('the DEV box config keeps the cap and binds loopback', () => {
    const clean = { ...process.env };
    delete clean.CI;
    delete clean.PW_WORKERS;
    const out = execFileSync(process.execPath, ['-e',
      'const c = require(process.argv[1]); process.stdout.write(JSON.stringify({ w: c.workers, cmd: c.webServer.command }))',
      path.join(root, 'tools', 'pw-local.config.js')], { env: { ...clean, PW_PORT: '8155' } });
    const c = JSON.parse(out.toString());
    expect(c.w).toBe(2);
    expect(c.cmd).toContain('-a 127.0.0.1 -p 8155');
  });
});
