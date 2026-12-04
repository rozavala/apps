/* ================================================================
   CLOUDFLARE ACCESS — who is asking (vps/cf-access.js)

   apps.rozavala.com sits behind Cloudflare Access (Google login). Access
   puts a signed JWT on every request it lets through: the
   `Cf-Access-Jwt-Assertion` header, and the `CF_Authorization` cookie.
   The family site verifies that token on every request before doing
   anything else; an email header on its own is never trusted.

   Checks (RS256 only, Node's crypto, no dependency):
     - the signature, against the team's public keys
       https://<team>.cloudflareaccess.com/cdn-cgi/access/certs
       (kept for an hour; fetched again once when a token names a key
       that is not known yet, at most every 30 s);
     - aud contains the application's AUD tag;
     - iss is https://<team>.cloudflareaccess.com;
     - exp and nbf, with a minute of clock skew;
     - a non-empty email.
   ================================================================ */
'use strict';

const crypto = require('crypto');

const SKEW_S = 60;
const KEYS_TTL_MS = 60 * 60 * 1000;
const REFETCH_MIN_MS = 30 * 1000;
const MAX_TOKEN = 8192;
const B64URL = /^[A-Za-z0-9_-]+$/;

// "myteam", "myteam.cloudflareaccess.com" or "https://myteam.cloudflareaccess.com/" -> "myteam"
function teamName(v) {
  const t = String(v || '').trim().toLowerCase()
    .replace(/^https:\/\//, '').replace(/\/+$/, '').replace(/\.cloudflareaccess\.com$/, '');
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(t) ? t : '';
}

function b64json(s) {
  return JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
}

function cookie(header, name) {
  const parts = String(header || '').split(';');
  for (const p of parts) {
    const i = p.indexOf('=');
    if (i > 0 && p.slice(0, i).trim() === name) return p.slice(i + 1).trim();
  }
  return '';
}

// The token on a request: the header Access adds, else its cookie.
function tokenFrom(req) {
  const h = req.headers['cf-access-jwt-assertion'];
  if (typeof h === 'string' && h) return h.trim();
  return cookie(req.headers.cookie, 'CF_Authorization');
}

class Reject extends Error {}

/**
 * opts: { team, aud, certsUrl?, fetch?, now?: () => ms, log? }
 * Returns { verify(token) -> Promise<{ email, sub, claims }>, verifyRequest(req) }.
 * verify rejects (with a short reason) for any token that is not good.
 */
function createVerifier(opts) {
  const team = teamName(opts.team);
  const aud = String(opts.aud || '').trim();
  if (!team) throw new Error('CLOUDFLARE_ACCESS_TEAM is missing or not a team name');
  if (!aud) throw new Error('CLOUDFLARE_ACCESS_AUD is missing');
  const issuer = 'https://' + team + '.cloudflareaccess.com';
  const certsUrl = opts.certsUrl || issuer + '/cdn-cgi/access/certs';
  const doFetch = opts.fetch || ((u) => fetch(u, { signal: AbortSignal.timeout(10000) }));
  const now = opts.now || Date.now;

  let keys = new Map();       // kid -> KeyObject
  let fetchedAt = -Infinity;  // last successful fetch
  let triedAt = -Infinity;    // last attempt
  let inflight = null;

  function load() {
    if (inflight) return inflight;
    triedAt = now();
    inflight = Promise.resolve().then(() => doFetch(certsUrl)).then((res) => {
      if (!res || !res.ok) throw new Error('certs http ' + (res && res.status));
      return res.json();
    }).then((body) => {
      const next = new Map();
      for (const jwk of (body && Array.isArray(body.keys) ? body.keys : [])) {
        if (!jwk || jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || !jwk.n || !jwk.e) continue;
        if (jwk.use && jwk.use !== 'sig') continue;
        try { next.set(jwk.kid, crypto.createPublicKey({ key: { kty: 'RSA', n: jwk.n, e: jwk.e }, format: 'jwk' })); }
        catch (e) { /* a key we cannot read is skipped */ }
      }
      if (!next.size) throw new Error('certs: no usable keys');
      keys = next;
      fetchedAt = now();
    }).catch((e) => {
      if (opts.log) opts.log('[access] could not load the signing keys: ' + e.message);
    }).then(() => { inflight = null; });
    return inflight;
  }

  async function keyFor(kid) {
    // an hour old: fetch again (a failed fetch keeps the keys we had, and is retried after 30 s)
    if (now() - fetchedAt > KEYS_TTL_MS && now() - triedAt >= REFETCH_MIN_MS) await load();
    // a key we do not know yet (Cloudflare rotated them): fetch once more, at most every 30 s
    else if (!keys.has(kid) && now() - triedAt >= REFETCH_MIN_MS) await load();
    return keys.get(kid) || null;
  }

  async function verify(token) {
    if (typeof token !== 'string' || !token || token.length > MAX_TOKEN) throw new Reject('no token');
    const parts = token.split('.');
    if (parts.length !== 3 || !parts.every(p => B64URL.test(p))) throw new Reject('malformed');
    let header, claims;
    try { header = b64json(parts[0]); claims = b64json(parts[1]); } catch (e) { throw new Reject('malformed'); }
    if (!header || header.alg !== 'RS256') throw new Reject('alg');
    if (typeof header.kid !== 'string' || !header.kid) throw new Reject('kid');
    if (!claims || typeof claims !== 'object') throw new Reject('malformed');

    const key = await keyFor(header.kid);
    if (!key) throw new Reject('unknown key');
    const ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), key, Buffer.from(parts[2], 'base64url'));
    if (!ok) throw new Reject('signature');

    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud)) throw new Reject('aud');
    if (claims.iss !== issuer) throw new Reject('iss');
    const t = now() / 1000;
    if (typeof claims.exp !== 'number' || claims.exp + SKEW_S < t) throw new Reject('expired');
    if (claims.nbf !== undefined && (typeof claims.nbf !== 'number' || claims.nbf - SKEW_S > t)) throw new Reject('not yet valid');
    const email = normEmail(claims.email);
    if (!email) throw new Reject('email');
    return { email, sub: typeof claims.sub === 'string' ? claims.sub : '', claims };
  }

  return {
    verify,
    verifyRequest: (req) => verify(tokenFrom(req)),
    issuer,
    certsUrl,
    preload: load,
  };
}

// An email as the site keys people by it: trimmed, lower case, one @, no
// spaces, at most 254 characters. '' when it isn't one.
function normEmail(v) {
  const email = typeof v === 'string' ? v.trim().toLowerCase() : '';
  return email && email.length <= 254 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : '';
}

module.exports = { createVerifier, teamName, tokenFrom, cookie, Reject, normEmail };
