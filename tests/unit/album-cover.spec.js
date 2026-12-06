// @ts-check
// vps/album-cover.js: how the family site fetches a Google Photos album's
// cover and title. Nothing here reaches Google: the fetcher's transport is
// swapped for one that sends every request to a stub on 127.0.0.1, which
// plays photos.google.com, photos.app.goo.gl, lh3.googleusercontent.com and
// a few hosts that must never be reached. The rules: https only, the page's
// and the picture's host allowlists on every redirect, at most 3 redirects,
// the size and type caps, no cookies, og:image and og:title parsed with
// their HTML entities, and every failure a reason (the page then draws a
// placeholder). Every album id, key and title is made up.
const { test, expect } = require('@playwright/test');
const http = require('http');
const C = require('../../vps/album-cover.js');

const ID = 'AF1QipFakeAlbumId_0123456789abcdef';
const KEY = 'FakeKey-0123456789_abcdef';
const SHARE = 'https://photos.google.com/share/' + ID + '?key=' + KEY;

// a tiny "JPEG": the right first bytes, then filler
function jpeg(n = 600) { const b = Buffer.alloc(n, 7); b[0] = 0xFF; b[1] = 0xD8; b[2] = 0xFF; b[3] = 0xE0; return b; }
function png(n = 600) { const b = Buffer.alloc(n, 3); Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]).copy(b); return b; }
function page(meta, extra = '') {
  return '<!doctype html><html><head><meta charset="utf-8">' + meta + '<title>x</title></head><body>' + extra + '</body></html>';
}
const OG = '<meta content="Navidad en lo de la T&iacute;a Ana &amp; el T&#237;o Juan &#39;22 - Google Photos" property="og:title">' +
  '<meta property=\'og:image\' content=\'https://lh3.googleusercontent.com/pw/FAKEcover_123&#61;w1200-h630-p-k-no-nu\'>';

/** @type {any} */ let stub;
/** @type {Array<{ key: string, headers: any }>} */ let seen = [];
/** @type {Record<string, (req: any, res: any) => void>} */ let routes = {};

test.beforeAll(async () => {
  const server = http.createServer((req, res) => {
    const key = decodeURIComponent(req.url.slice(1));   // "<host><path><query>"
    seen.push({ key, headers: req.headers });
    const h = routes[key];
    if (!h) { res.statusCode = 599; return res.end('not in the stub: ' + key); }
    h(req, res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', () => r(null)));
  stub = { server, port: /** @type {any} */ (server.address()).port };
});
test.afterAll(async () => { await new Promise(r => stub.server.close(r)); });
test.beforeEach(() => { seen = []; routes = {}; });

// The transport the server uses, but to the stub: https://<host>/<path> -> http://127.0.0.1:<port>/<host>/<path>
function transport(url, o) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    expect(u.protocol).toBe('https:');   // the fetcher never asks for anything else
    const req = http.request({ host: '127.0.0.1', port: stub.port, path: '/' + encodeURIComponent(u.host + u.pathname + u.search), method: 'GET', headers: o.headers, agent: false, timeout: o.timeout },
      (res) => resolve({ status: res.statusCode, headers: res.headers, body: res }));
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}
const fetcher = (o = {}) => C.create(Object.assign({ transport, timeout: 2000, maxImage: 4096, maxPage: 64 * 1024 }, o)).fetchAlbum;
const redirect = (to, cookie) => (req, res) => { res.statusCode = 302; res.setHeader('Location', to); if (cookie) res.setHeader('Set-Cookie', 'NID=fake; Path=/; Secure'); res.end(); };
const html = (body) => (req, res) => { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.end(body); };
const img = (buf, type = 'image/jpeg') => (req, res) => { res.setHeader('Content-Type', type); res.setHeader('Content-Length', buf.length); res.end(buf); };
const k = (u) => { const x = new URL(u); return x.host + x.pathname + x.search; };

test('a short link: redirected to the album, its title and its cover (asked at 800×600), no cookies', async () => {
  routes['photos.app.goo.gl/FakeCode12345'] = redirect(SHARE, true);
  routes[k(SHARE)] = html(page(OG));
  routes['lh3.googleusercontent.com/pw/FAKEcover_123=w800-h600-p'] = img(jpeg());
  const r = await fetcher()('https://photos.app.goo.gl/FakeCode12345');
  expect(r.reason).toBeNull();
  expect(r.title).toBe('Navidad en lo de la Tía Ana & el Tío Juan \'22');
  expect(r.finalUrl).toBe(SHARE);
  expect(r.image && r.image.type).toBe('image/jpeg');
  expect(r.image && r.image.buf.equals(jpeg())).toBe(true);
  expect(seen.map(s => s.key)).toEqual(['photos.app.goo.gl/FakeCode12345', k(SHARE), 'lh3.googleusercontent.com/pw/FAKEcover_123=w800-h600-p']);
  for (const s of seen) {
    expect(s.headers.cookie).toBeUndefined();
    expect(s.headers.authorization).toBeUndefined();
    expect(String(s.headers['user-agent'])).not.toMatch(/@|rozavala|zavala/i);
  }
});

test('at most 3 redirects, each to an allowed host over https', async () => {
  const hop = (i) => 'https://photos.google.com/share/' + ID + '?key=' + KEY + '&hop=' + i;
  routes['photos.app.goo.gl/Hops3'] = redirect(hop(1));
  routes[k(hop(1))] = redirect(hop(2));
  routes[k(hop(2))] = redirect(hop(3));
  routes[k(hop(3))] = html(page('<meta property="og:title" content="Tres saltos">'));
  expect(await fetcher()('https://photos.app.goo.gl/Hops3')).toMatchObject({ title: 'Tres saltos', reason: 'no-image' });

  routes['photos.app.goo.gl/Hops4'] = redirect(hop(0));
  routes[k(hop(0))] = redirect(hop(1));
  seen = [];
  expect(await fetcher()('https://photos.app.goo.gl/Hops4')).toMatchObject({ title: null, image: null, reason: 'redirects' });
  expect(seen.length).toBe(4);   // the 4th redirect is never followed

  // off the allowlist: never fetched
  for (const [to, reason] of [['https://evil.example/steal', 'host'], ['http://photos.google.com/share/' + ID + '?key=' + KEY, 'host'],
    ['https://photos.google.com:8443/share/x', 'host'], ['https://user@photos.google.com/share/x', 'host'],
    ['https://accounts.google.com/ServiceLogin?continue=x', 'private'], ['https://127.0.0.1/', 'host']]) {
    routes['photos.app.goo.gl/Off'] = redirect(to);
    seen = [];
    expect(await fetcher()('https://photos.app.goo.gl/Off'), to).toMatchObject({ image: null, reason });
    expect(seen.map(s => s.key)).toEqual(['photos.app.goo.gl/Off']);
  }
  // nor a start that is not Google Photos
  seen = [];
  expect((await fetcher()('https://evil.example/album')).reason).toBe('host');
  expect((await fetcher()('http://photos.app.goo.gl/FakeCode12345')).reason).toBe('host');
  expect(seen).toEqual([]);
});

test('the page: not found, an error, not HTML, no og:image, a slow server, a long page', async () => {
  routes['photos.app.goo.gl/Gone'] = (req, res) => { res.statusCode = 404; res.end('no'); };
  routes['photos.app.goo.gl/Err'] = (req, res) => { res.statusCode = 500; res.end('no'); };
  routes['photos.app.goo.gl/Png'] = img(png(), 'image/png');
  routes['photos.app.goo.gl/Bare'] = html(page('<meta property="og:title" content="Sin portada">'));
  routes['photos.app.goo.gl/Slow'] = () => {};   // never answers
  routes['photos.app.goo.gl/Long'] = (req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.write(page(OG).replace('</body></html>', ''));
    res.end('<p>' + 'x'.repeat(200 * 1024) + '</p></body></html>');   // past maxPage: read up to it, the tags are at the top
  };
  routes['lh3.googleusercontent.com/pw/FAKEcover_123=w800-h600-p'] = img(jpeg());
  const f = fetcher({ timeout: 400 });
  expect(await f('https://photos.app.goo.gl/Gone')).toMatchObject({ image: null, reason: 'not-found' });
  expect(await f('https://photos.app.goo.gl/Err')).toMatchObject({ image: null, reason: 'status' });
  expect(await f('https://photos.app.goo.gl/Png')).toMatchObject({ image: null, reason: 'not-html' });
  expect(await f('https://photos.app.goo.gl/Bare')).toMatchObject({ title: 'Sin portada', image: null, reason: 'no-image' });
  const t0 = Date.now();
  expect(await f('https://photos.app.goo.gl/Slow')).toMatchObject({ image: null, reason: 'timeout' });
  expect(Date.now() - t0).toBeLessThan(1500);
  const long = await f('https://photos.app.goo.gl/Long');
  expect(long.reason).toBeNull();
  expect(long.image && long.image.type).toBe('image/jpeg');
});

test('the picture: only from googleusercontent.com, at most 2 MB (here 4 KB), JPEG/PNG/WebP that say and are so', async () => {
  const withImage = (src) => html(page('<meta property="og:title" content="Álbum"><meta property="og:image" content="' + src + '">'));
  const cases = [
    ['https://evil.example/cover.jpg', 'image-host'],
    ['http://lh3.googleusercontent.com/pw/plain=w10', 'image-host'],
    ['https://lh3.googleusercontent.com.evil.example/pw/x=w10', 'image-host'],
    ['https://googleusercontent.com@evil.example/x', 'image-host'],
    ['javascript:alert(1)', 'image-host'],
    ['https://lh3.googleusercontent.com/pw/redir=w10', 'image-host'],      // redirects off the allowlist
    ['https://lh3.googleusercontent.com/pw/big=w10', 'image-size'],        // says it is too big
    ['https://lh3.googleusercontent.com/pw/stream=w10', 'image-size'],     // streams past the cap
    ['https://lh3.googleusercontent.com/pw/html=w10', 'image-type'],       // not a picture type
    ['https://lh3.googleusercontent.com/pw/liar=w10', 'image-type'],       // says PNG, is not
    ['https://lh3.googleusercontent.com/pw/svg=w10', 'image-type']         // SVG: never
  ];
  routes['lh3.googleusercontent.com/pw/redir=w800-h600-p'] = redirect('https://evil.example/x.jpg');
  routes['lh3.googleusercontent.com/pw/big=w800-h600-p'] = (req, res) => { res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('Content-Length', 3 * 1024 * 1024); res.end(); };
  routes['lh3.googleusercontent.com/pw/stream=w800-h600-p'] = (req, res) => { res.setHeader('Content-Type', 'image/jpeg'); res.write(jpeg(3000)); res.end(jpeg(3000)); };
  routes['lh3.googleusercontent.com/pw/html=w800-h600-p'] = html('<p>hi</p>');
  routes['lh3.googleusercontent.com/pw/liar=w800-h600-p'] = img(jpeg(), 'image/png');
  routes['lh3.googleusercontent.com/pw/svg=w800-h600-p'] = img(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), 'image/svg+xml');
  for (const [src, reason] of cases) {
    routes['photos.app.goo.gl/Img'] = withImage(src);
    seen = [];
    const r = await fetcher()('https://photos.app.goo.gl/Img');
    expect(r, src).toMatchObject({ title: 'Álbum', image: null, reason });
    expect(seen.some(s => /evil\.example/.test(s.key)), src).toBe(false);
  }
  // a redirect between Google's picture hosts is fine; so is PNG and WebP
  routes['photos.app.goo.gl/Img'] = withImage('https://lh3.googleusercontent.com/pw/moved=w10');
  routes['lh3.googleusercontent.com/pw/moved=w800-h600-p'] = redirect('https://lh4.googleusercontent.com/pw/moved=w800-h600-p');
  routes['lh4.googleusercontent.com/pw/moved=w800-h600-p'] = img(png(), 'image/png');
  expect((await fetcher()('https://photos.app.goo.gl/Img')).image).toMatchObject({ type: 'image/png', ext: 'png' });
  const webp = Buffer.alloc(100); webp.write('RIFF', 0); webp.write('WEBP', 8);
  routes['lh4.googleusercontent.com/pw/moved=w800-h600-p'] = img(webp, 'image/webp');
  expect((await fetcher()('https://photos.app.goo.gl/Img')).image).toMatchObject({ type: 'image/webp', ext: 'webp' });
  // the size suffix refused: the address the page gave, once
  routes['photos.app.goo.gl/Img'] = withImage('https://lh3.googleusercontent.com/pw/nosize=w1200-h630-p-k-no-nu');
  routes['lh3.googleusercontent.com/pw/nosize=w800-h600-p'] = (req, res) => { res.statusCode = 404; res.end(); };
  routes['lh3.googleusercontent.com/pw/nosize=w1200-h630-p-k-no-nu'] = img(jpeg());
  seen = [];
  expect((await fetcher()('https://photos.app.goo.gl/Img')).image).toMatchObject({ type: 'image/jpeg' });
  expect(seen.map(s => s.key).slice(1)).toEqual(['lh3.googleusercontent.com/pw/nosize=w800-h600-p', 'lh3.googleusercontent.com/pw/nosize=w1200-h630-p-k-no-nu']);
});

test('meta tags: either attribute order, either quote, name= or property=, HTML entities; the first og:image', () => {
  expect(C.parseMeta(page(OG))).toEqual({ date: null, title: 'Navidad en lo de la Tía Ana & el Tío Juan \'22', image: 'https://lh3.googleusercontent.com/pw/FAKEcover_123=w1200-h630-p-k-no-nu' });
  expect(C.parseMeta('<META NAME="og:image" CONTENT="https://lh3.googleusercontent.com/a?x=1&amp;y=2&#x3D;3"><meta name=og:title content=Verano>'))
    .toEqual({ image: 'https://lh3.googleusercontent.com/a?x=1&y=2=3', title: 'Verano', date: null });
  expect(C.parseMeta('<meta property="og:image" content="https://lh3.googleusercontent.com/1"><meta property="og:image" content="https://evil.example/2">').image).toBe('https://lh3.googleusercontent.com/1');
  expect(C.parseMeta('<meta property="og:title" content="  Fiesta &laquo;familiar&raquo; &mdash; 2019 · Google Fotos ">').title).toBe('Fiesta «familiar» — 2019');
  expect(C.parseMeta('<p>nothing</p>')).toEqual({ image: null, title: null, date: null });
  expect(C.decodeEntities('&bogus; &#0; &#xD800; &#128512; &lt;b&gt;')).toBe('&bogus; &#0; &#xD800; 😀 <b>');
});

test('the size suffix', () => {
  expect(C.sizedImageUrl('https://lh3.googleusercontent.com/pw/AbC_1-2=w1200-h630-p-k-no-nu')).toBe('https://lh3.googleusercontent.com/pw/AbC_1-2=w800-h600-p');
  expect(C.sizedImageUrl('https://lh3.googleusercontent.com/pw/AbC=s1600')).toBe('https://lh3.googleusercontent.com/pw/AbC=w800-h600-p');
  expect(C.sizedImageUrl('https://lh3.googleusercontent.com/pw/AbC')).toBe('https://lh3.googleusercontent.com/pw/AbC=w800-h600-p');
  // none to change: as it is
  expect(C.sizedImageUrl('https://lh3.googleusercontent.com/pw/AbC?sz=1')).toBe('https://lh3.googleusercontent.com/pw/AbC?sz=1');
  expect(C.sizedImageUrl('https://lh3.googleusercontent.com/pw/AbC=no')).toBe('https://lh3.googleusercontent.com/pw/AbC=no');
  expect(C.sizedImageUrl('https://video.googleusercontent.com/x')).toBe('https://video.googleusercontent.com/x');
});

test('the first bytes of a picture', () => {
  expect(C.sniffImage(jpeg())).toBe('image/jpeg');
  expect(C.sniffImage(png())).toBe('image/png');
  expect(C.sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  expect(C.sniffImage(Buffer.from('GIF89a......'))).toBeNull();
  expect(C.sniffImage(Buffer.alloc(4))).toBeNull();
});

test('Google\'s og:title: the dates after " · " come off the title and become the album\'s date', () => {
  const t = (s) => C.parseMeta('<meta property="og:title" content="' + s + '">');
  expect(t('Navidad en el campo · martes, 24 dic 2019 📸')).toMatchObject({ title: 'Navidad en el campo', date: '2019-12-24' });
  expect(t('Paseo al lago · 14 – 15 de dic de 2019 📸')).toMatchObject({ title: 'Paseo al lago', date: '2019-12-14' });
  expect(t('Fiesta 01/02/2017 · 17 – 20 de nov de 2017 📸')).toMatchObject({ title: 'Fiesta 01/02/2017', date: '2017-11-17' });
  expect(t('Libro - 20170819 · sábado, 19 ago 2017 📸')).toMatchObject({ title: 'Libro - 20170819', date: '2017-08-19' });
  expect(t('Trip · Tuesday, Dec 24, 2019 📸')).toMatchObject({ title: 'Trip', date: '2019-12-24' });
  expect(t('New year · Dec 30, 2019 – Jan 2, 2020 📸')).toMatchObject({ title: 'New year', date: '2019-12-30' });
  expect(t('Verano · ene 2020 📸')).toMatchObject({ title: 'Verano', date: '2020-01' });
  expect(t('Fotos viejas · 1998 📸')).toMatchObject({ title: 'Fotos viejas', date: '1998' });
  // no dates after the dot: everything stays the title
  expect(t('Primos · Tíos · Abuelos')).toMatchObject({ title: 'Primos · Tíos · Abuelos', date: null });
  expect(t('Album 📸')).toMatchObject({ title: 'Album', date: null });
  expect(t('Navidad - Google Photos')).toMatchObject({ title: 'Navidad', date: null });
  expect(C.googleDate('31 feb 2020')).toBe('2020-02');   // a day that does not exist is dropped
  expect(C.googleDate('nada')).toBeNull();
});

test('a real share page is over 1 MB with its og: tags near the end: they are still found', async () => {
  const filler = '<script>' + 'x'.repeat(1200 * 1024) + '</script>';
  routes['photos.google.com/share/' + ID + '?key=' + KEY] = html('<!doctype html><html><head>' + filler +
    '<meta property="og:title" content="Navidad · martes, 24 dic 2019 📸"><meta property="og:image" content="https://lh3.googleusercontent.com/pw/FAKEbig=w600-h315-p-k-no"></head><body></body></html>');
  routes['lh3.googleusercontent.com/pw/FAKEbig=w800-h600-p'] = (req, res) => { res.setHeader('Content-Type', 'image/jpeg'); res.end(jpeg()); };
  const r = await C.create({ transport, timeout: 4000 }).fetchAlbum(SHARE);   // the real page limit
  expect(r.reason).toBeNull();
  expect(r.title).toBe('Navidad');
  expect(r.date).toBe('2019-12-24');
  expect(r.image && r.image.type).toBe('image/jpeg');
});
