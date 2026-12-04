// @ts-check
// A stand-in for Cloudflare Access in tests: an RSA key made in the test, its
// public half served as a JWKS on 127.0.0.1 (a random port), and tokens signed
// with it. Nothing here reaches Cloudflare. Emails are invented (example.com).
const crypto = require('crypto');
const http = require('http');

const TEAM = 'testfamily';
const AUD = 'aud-0123456789abcdef';
const ISS = 'https://' + TEAM + '.cloudflareaccess.com';

function makeKey(kid) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = /** @type {any} */ (publicKey.export({ format: 'jwk' }));
  return { kid, privateKey, jwk: { kid, kty: 'RSA', alg: 'RS256', use: 'sig', n: jwk.n, e: jwk.e } };
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

/**
 * @param {{kid:string, privateKey:crypto.KeyObject}} key
 * @param {Record<string, any>} [claims] overrides; set a claim to undefined to leave it out
 * @param {Record<string, any>} [header] overrides
 */
function sign(key, claims, header) {
  const now = Math.floor(Date.now() / 1000);
  const c = Object.assign({ aud: [AUD], email: 'abuela@example.com', iss: ISS, iat: now, nbf: now, exp: now + 3600, sub: 'sub-1', type: 'app' }, claims || {});
  for (const k of Object.keys(c)) if (c[k] === undefined) delete c[k];
  const h = Object.assign({ alg: 'RS256', kid: key.kid, typ: 'JWT' }, header || {});
  const data = b64(h) + '.' + b64(c);
  return data + '.' + crypto.sign('RSA-SHA256', Buffer.from(data), key.privateKey).toString('base64url');
}

// Serves { keys: [...] } at /cdn-cgi/access/certs; `keys` can be swapped, `hits` counts fetches.
async function jwksServer(keys) {
  const state = { keys, hits: 0, url: '', server: /** @type {http.Server|null} */ (null) };
  state.server = http.createServer((req, res) => {
    if (req.url !== '/cdn-cgi/access/certs') { res.statusCode = 404; return res.end(); }
    state.hits++;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ keys: state.keys.map(k => k.jwk) }));
  });
  await new Promise(r => state.server.listen(0, '127.0.0.1', () => r(null)));
  state.url = 'http://127.0.0.1:' + /** @type {any} */ (state.server.address()).port + '/cdn-cgi/access/certs';
  return state;
}

module.exports = { TEAM, AUD, ISS, makeKey, sign, jwksServer };
