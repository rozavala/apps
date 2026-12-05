// @ts-check
// vps/kids-store.js (the sync storage both servers use) and vps/server.js's
// start-up: name checks, the household behaviour kept as it was, and the family
// site refusing to start without its settings. Servers started here bind
// 127.0.0.1 on a free port, use temporary folders, and are stopped by PID.
const { test, expect } = require('@playwright/test');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const kids = require('../../vps/kids-store.js');
const FA = require('../helpers/fake-access.js');

const SERVER = path.join(__dirname, '..', '..', 'vps', 'server.js');
const HAS_EXPRESS = fs.existsSync(path.join(__dirname, '..', '..', 'vps', 'node_modules', 'express'));

test('kid and app names: the ones in use pass, anything that could leave the folder does not', () => {
  for (const ok of ['diego', 'rodrigo_jr.', 'josé', 'maría_josé', '_household', '_diag', 'lm_recital', 'family_tree_12', "d'angelo", 'mary-jane', 'p0123456789ab', 'zoë', 'ñandú', '李']) {
    expect(kids.validName(ok), ok).toBe(true);
  }
  for (const bad of ['', '.', '..', '../x', 'a/b', 'a\\b', 'a\u0000b', '.hidden', 'a..b', 'x'.repeat(101), 'a b', 'a\nb', 'a\tb', '/etc', 'C:', 'a?b', 'a#b', 'a%2fb', null, undefined, 5]) {
    expect(kids.validName(/** @type {any} */ (bad)), String(bad)).toBe(false);
  }
});

test('storage works as before: read, write, the newer copy kept, routines merged', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kids-store-'));
  try {
    expect(kids.list(dir)).toEqual([]);
    expect(kids.readKid(dir, 'diego')).toEqual({});
    expect(kids.readItem(dir, 'diego', 'chess')).toBeNull();
    const w = kids.writeItem(dir, 'diego', 'chess', { stars: 3 });
    expect(w.status).toBe(200);
    expect(w.body.status).toBe('saved');
    expect(kids.readItem(dir, 'diego', 'chess')).toMatchObject({ stars: 3, _syncedAt: w.body.syncedAt });
    expect(kids.readKid(dir, 'diego')).toEqual({ chess: expect.objectContaining({ stars: 3 }) });
    // a stored copy stamped in the future wins
    fs.writeFileSync(path.join(dir, 'diego', 'chess.json'), JSON.stringify({ stars: 9, _syncedAt: '2999-01-01T00:00:00Z' }));
    expect(kids.writeItem(dir, 'diego', 'chess', { stars: 1 }).body.status).toBe('skipped');
    // routines: the last edited checklist wins on the server
    kids.writeItem(dir, 'diego', 'routines', { templates: { evening: [{ id: 'new', label: 'new' }] }, templatesTs: 2000 });
    kids.writeItem(dir, 'diego', 'routines', { templates: { evening: [{ id: 'old', label: 'old' }] }, templatesTs: 1000 });
    expect(kids.readItem(dir, 'diego', 'routines').templates.evening[0].id).toBe('new');
    fs.mkdirSync(path.join(dir, '.history'));
    fs.mkdirSync(path.join(dir, 'odd name'));
    expect(kids.list(dir).sort()).toEqual(['.history', 'diego', 'odd name']);   // the household listing is unchanged
    expect(kids.list(dir, true)).toEqual(['diego']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

function freePort() {
  return new Promise((resolve) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = /** @type {any} */ (s.address()).port; s.close(() => resolve(p)); }); });
}
// Start vps/server.js; resolves { code, out } when it exits, or { child, out } once `ready` shows in its output.
function start(env, ready) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [SERVER], { env: Object.assign({ PATH: process.env.PATH }, env), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const timer = setTimeout(() => { child.kill('SIGKILL'); resolve({ code: 'timeout', out }); }, 10000);
    const onData = (d) => { out += d; if (ready && out.indexOf(ready) !== -1) { clearTimeout(timer); resolve({ child, out }); } };
    child.stdout.on('data', onData); child.stderr.on('data', onData);
    child.on('exit', (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}
function stop(child) { return new Promise((r) => { child.on('exit', r); child.kill('SIGTERM'); }); }

test.describe('vps/server.js start-up', () => {
  let tmp = '';
  test.beforeAll(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'zs-start-')); });
  test.afterAll(() => { fs.rmSync(tmp, { recursive: true, force: true }); });

  test('the family site refuses to start without its settings (fails closed)', async () => {
    const good = { ZS_SITE: 'family', CLOUDFLARE_ACCESS_TEAM: FA.TEAM, CLOUDFLARE_ACCESS_AUD: FA.AUD, DATA_DIR: path.join(tmp, 'fam'), PORT: '3999' };
    const cases = [
      [{ ZS_SITE: 'famliy' }, /Unknown ZS_SITE/],
      [{ ...good, CLOUDFLARE_ACCESS_TEAM: '' }, /CLOUDFLARE_ACCESS_TEAM and CLOUDFLARE_ACCESS_AUD/],
      [{ ...good, CLOUDFLARE_ACCESS_AUD: '' }, /CLOUDFLARE_ACCESS_TEAM and CLOUDFLARE_ACCESS_AUD/],
      [{ ...good, CLOUDFLARE_ACCESS_TEAM: 'not a team/' }, /not a Cloudflare Access team name/],
      [{ ...good, DATA_DIR: '' }, /needs DATA_DIR/],
      [{ ...good, DATA_DIR: '../data' }, /household data folder/],
      [{ ...good, PORT: '' }, /PORT 3333/],
      [{ ...good, PORT: 'eighty' }, /PORT must be a port number/],
    ];
    for (const [env, msg] of cases) {
      const r = /** @type {any} */ (await start(env));
      expect(r.code, JSON.stringify(env)).toBe(1);
      expect(r.out).toMatch(msg);
      expect(r.out).toContain('Refusing to start');
    }
    expect(fs.existsSync(path.join(tmp, 'fam'))).toBe(false);
  });

  test('with its settings it starts on 127.0.0.1 and wants a login for everything', async () => {
    const key = FA.makeKey('k1');
    const jwks = await FA.jwksServer([key]);
    const port = await freePort();
    const r = /** @type {any} */ (await start({ ZS_SITE: 'family', CLOUDFLARE_ACCESS_TEAM: FA.TEAM, CLOUDFLARE_ACCESS_AUD: FA.AUD, CLOUDFLARE_ACCESS_CERTS_URL: jwks.url,
      DATA_DIR: path.join(tmp, 'fam2'), PORT: String(port), FAMILY_ADMINS: 'abuela@example.com' }, 'running on 127.0.0.1:' + port));
    try {
      expect(r.child, r.out).toBeTruthy();
      const b = 'http://127.0.0.1:' + port;
      expect((await fetch(b + '/')).status).toBe(403);
      expect((await fetch(b + '/api/ping')).status).toBe(403);
      const ok = await fetch(b + '/api/me', { headers: { 'cf-access-jwt-assertion': FA.sign(key, { email: 'abuela@example.com' }) } });
      expect(ok.status).toBe(200);
      expect((await ok.json()).isAdmin).toBe(true);
      expect((await fetch(b + '/', { headers: { 'cf-access-jwt-assertion': FA.sign(key, { email: 'abuela@example.com' }) } })).status).toBe(200);
    } finally {
      if (r.child) await stop(r.child);
      await new Promise(res => jwks.server.close(res));
    }
  });

  test('the household server starts as before, and refuses names that leave its folder', async () => {
    test.skip(!HAS_EXPRESS, 'needs `npm ci` in vps/');
    const port = await freePort();
    const data = path.join(tmp, 'household');
    const r = /** @type {any} */ (await start({ PORT: String(port), DATA_DIR: data }, 'Zavala Sync running on port ' + port));
    try {
      expect(r.child, r.out).toBeTruthy();
      const b = 'http://127.0.0.1:' + port;
      expect((await (await fetch(b + '/api/ping')).json()).status).toBe('ok');
      const put = await fetch(b + '/api/kids/rodrigo_jr./chess', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars: 2 }) });
      expect((await put.json()).status).toBe('saved');
      expect(await (await fetch(b + '/api/kids/rodrigo_jr.')).json()).toMatchObject({ chess: { stars: 2 } });
      expect(await (await fetch(b + '/api/kids/rodrigo_jr./chess')).json()).toMatchObject({ stars: 2 });
      expect(await (await fetch(b + '/api/kids/nobody/chess')).json()).toBeNull();
      expect((await (await fetch(b + '/api/kids')).json()).kids).toContain('rodrigo_jr.');
      // the family site's people and names are not here: no /api/me on the household server
      expect((await fetch(b + '/api/me')).status).toBe(404);
      expect((await fetch(b + '/api/me', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"name":"x"}' })).status).toBe(404);
      // no login needed on the household server (the tailnet is its access control), and CORS as before
      expect((await fetch(b + '/api/profiles')).headers.get('access-control-allow-origin')).toBe('*');
      for (const p of ['/api/kids/..%2F..%2Ftmp', '/api/kids/a%5Cb/x', '/api/kids/x/..%2F..%2Fy', '/api/kids/.hidden/x']) {
        expect((await fetch(b + p)).status, p).toBe(400);
      }
      expect((await fetch(b + '/api/kids/..%2Fescape/x', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' })).status).toBe(400);
      expect(fs.existsSync(path.join(tmp, 'escape'))).toBe(false);
    } finally { if (r.child) await stop(r.child); }
  });
});
