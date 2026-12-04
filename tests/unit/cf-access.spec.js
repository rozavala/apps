// @ts-check
// vps/cf-access.js: the Cloudflare Access login check behind apps.rozavala.com.
// A key made in the test, its JWKS served on 127.0.0.1; nothing reaches Cloudflare.
const { test, expect } = require('@playwright/test');
const access = require('../../vps/cf-access.js');
const FA = require('../helpers/fake-access.js');

/** @type {any} */ let jwks;
const k1 = FA.makeKey('key-one');
const k2 = FA.makeKey('key-two');
const other = FA.makeKey('key-one');   // same kid, different key: a forged signature

test.beforeAll(async () => { jwks = await FA.jwksServer([k1]); });
test.afterAll(async () => { await new Promise(r => jwks.server.close(r)); });
test.beforeEach(() => { jwks.keys = [k1]; jwks.hits = 0; });

function verifier(o = {}) {
  return access.createVerifier(Object.assign({ team: FA.TEAM, aud: FA.AUD, certsUrl: jwks.url }, o));
}
async function reason(v, token) {
  try { await v.verify(token); return 'accepted'; } catch (e) { return e.message; }
}

test('a good token is accepted, from the header or the cookie, and gives the email', async () => {
  const v = verifier();
  const r = await v.verify(FA.sign(k1, { email: 'Abuela@Example.com' }));
  expect(r.email).toBe('abuela@example.com');
  const h = await v.verifyRequest({ headers: { 'cf-access-jwt-assertion': FA.sign(k1, { email: 'tio@example.com' }) } });
  expect(h.email).toBe('tio@example.com');
  const c = await v.verifyRequest({ headers: { cookie: 'a=b; CF_Authorization=' + FA.sign(k1, { email: 'prima@example.com' }) + '; z=1' } });
  expect(c.email).toBe('prima@example.com');
  // aud may be a plain string too
  expect((await v.verify(FA.sign(k1, { aud: FA.AUD }))).email).toBe('abuela@example.com');
  // the keys were fetched once
  expect(jwks.hits).toBe(1);
});

test('a token for another application or issuer is refused', async () => {
  const v = verifier();
  expect(await reason(v, FA.sign(k1, { aud: ['some-other-app'] }))).toBe('aud');
  expect(await reason(v, FA.sign(k1, { aud: undefined }))).toBe('aud');
  expect(await reason(v, FA.sign(k1, { iss: 'https://otherteam.cloudflareaccess.com' }))).toBe('iss');
  expect(await reason(v, FA.sign(k1, { iss: FA.ISS + '/' }))).toBe('iss');
});

test('an expired token, or one not valid yet, is refused (a minute of skew is allowed)', async () => {
  const v = verifier();
  const now = Math.floor(Date.now() / 1000);
  expect(await reason(v, FA.sign(k1, { exp: now - 120 }))).toBe('expired');
  expect(await reason(v, FA.sign(k1, { exp: undefined }))).toBe('expired');
  expect(await reason(v, FA.sign(k1, { exp: now - 30 }))).toBe('accepted');
  expect(await reason(v, FA.sign(k1, { nbf: now + 600 }))).toBe('not yet valid');
  expect(await reason(v, FA.sign(k1, { nbf: now + 30 }))).toBe('accepted');
});

test('a bad signature, another algorithm or a mangled token is refused', async () => {
  const v = verifier();
  expect(await reason(v, FA.sign(other, {}))).toBe('signature');
  const good = FA.sign(k1, {});
  const [h, p] = good.split('.');
  const forged = Buffer.from(JSON.stringify({ aud: [FA.AUD], email: 'intruso@example.com', iss: FA.ISS, exp: Math.floor(Date.now() / 1000) + 600 })).toString('base64url');
  expect(await reason(v, h + '.' + forged + '.' + good.split('.')[2])).toBe('signature');
  expect(await reason(v, FA.sign(k1, {}, { alg: 'HS256' }))).toBe('alg');
  expect(await reason(v, FA.sign(k1, {}, { alg: 'none' }))).toBe('alg');
  expect(await reason(v, h + '.' + p + '.')).toBe('malformed');
  expect(await reason(v, h + '.' + p)).toBe('malformed');
  expect(await reason(v, '')).toBe('no token');
  expect(await reason(v, 'x'.repeat(9000))).toBe('no token');
  expect(await reason(v, FA.sign(k1, {}, { kid: undefined }))).toBe('kid');
});

test('a token without an email is refused', async () => {
  const v = verifier();
  expect(await reason(v, FA.sign(k1, { email: undefined }))).toBe('email');
  expect(await reason(v, FA.sign(k1, { email: '' }))).toBe('email');
  expect(await reason(v, FA.sign(k1, { email: 'not an email' }))).toBe('email');
  expect(await reason(v, FA.sign(k1, { email: 42 }))).toBe('email');
});

test('a request without a token is refused, and an email header alone counts for nothing', async () => {
  const v = verifier();
  await expect(v.verifyRequest({ headers: { 'cf-access-authenticated-user-email': 'abuela@example.com' } })).rejects.toThrow('no token');
});

test('an unknown key is fetched once (Cloudflare rotated its keys), at most every 30 s', async () => {
  let t = Date.now();
  const v = verifier({ now: () => t });
  // tokens made at the test's own clock
  const at = (k) => { const n = Math.floor(t / 1000); return FA.sign(k, { iat: n, nbf: n, exp: n + 3600 }); };
  expect(await reason(v, at(k1))).toBe('accepted');
  expect(jwks.hits).toBe(1);
  // the new key appears; a token signed with it arrives within 30 s of the last fetch
  jwks.keys = [k1, k2];
  t += 5000;
  expect(await reason(v, at(k2))).toBe('unknown key');
  expect(jwks.hits).toBe(1);
  // later: fetched once more, and then known
  t += 30000;
  expect(await reason(v, at(k2))).toBe('accepted');
  expect(jwks.hits).toBe(2);
  expect(await reason(v, at(k2))).toBe('accepted');
  expect(await reason(v, at(k1))).toBe('accepted');
  expect(jwks.hits).toBe(2);
  // after an hour the keys are fetched again; a key that left stops working
  jwks.keys = [k2];
  t += 61 * 60 * 1000;
  expect(await reason(v, at(k2))).toBe('accepted');
  expect(jwks.hits).toBe(3);
  t += 31000;
  expect(await reason(v, at(k1))).toBe('unknown key');
});

test('when the keys cannot be fetched, nothing is accepted', async () => {
  const v = verifier({ certsUrl: jwks.url.replace('/cdn-cgi/access/certs', '/nothing-here'), log: () => {} });
  expect(await reason(v, FA.sign(k1, {}))).toBe('unknown key');
});

test('the team name is read in its usual forms, and the settings are required', () => {
  expect(access.teamName('myteam')).toBe('myteam');
  expect(access.teamName('MyTeam.cloudflareaccess.com')).toBe('myteam');
  expect(access.teamName('https://my-team.cloudflareaccess.com/')).toBe('my-team');
  expect(access.teamName('evil.com/x')).toBe('');
  expect(access.teamName('')).toBe('');
  expect(() => access.createVerifier({ team: '', aud: 'x' })).toThrow(/TEAM/);
  expect(() => access.createVerifier({ team: 'x', aud: '' })).toThrow(/AUD/);
  const v = access.createVerifier({ team: 'myteam', aud: 'x' });
  expect(v.issuer).toBe('https://myteam.cloudflareaccess.com');
  expect(v.certsUrl).toBe('https://myteam.cloudflareaccess.com/cdn-cgi/access/certs');
});
