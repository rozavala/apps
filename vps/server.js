const path = require('path');

// Two sites run from this file:
//   - the household sync server (default): tailnet only, port 3333, ../data;
//   - the extended-family site (ZS_SITE=family): apps.rozavala.com behind
//     Cloudflare Access, see vps/family-site.js and vps/FAMILY_SITE.md.
// PORT and DATA_DIR come from the service's environment (read before .env is
// loaded, so vps/.env can never move either server).
const SITE = process.env.ZS_SITE || '';
const ENV_PORT = process.env.PORT;
const ENV_DATA_DIR = process.env.DATA_DIR;

function fail(msg) {
  console.error('[server] ' + msg + ' Refusing to start.');
  process.exit(1);
}

// A typo here must never start the household server where the family one was meant to run.
if (SITE !== '' && SITE !== 'family') fail('Unknown ZS_SITE "' + SITE + '" (only "family", or unset for the household server).');

let PORT = 3333;
if (ENV_PORT !== undefined && ENV_PORT !== '') {
  PORT = Number(ENV_PORT);
  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) fail('PORT must be a port number.');
}
const DATA_DIR = ENV_DATA_DIR ? path.resolve(__dirname, ENV_DATA_DIR) : path.join(__dirname, '..', 'data');

if (SITE === 'family') {
  require('./family-site').main({ port: PORT, dataDir: DATA_DIR, env: process.env, fail });
} else {
  startHousehold();
}

function startHousehold() {
  require('dotenv').config({ path: path.join(__dirname, '.env') });

  const express = require('express');
  const cors = require('cors');
  const fs = require('fs');
  const media = require('./media');
  const diag = require('./diag');
  const ical = require('./ical');
  const wcScores = require('./wc-scores');
  const wcMatch = require('./wc-match');
  const market = require('./market');
  const familyFiles = require('./family-files');
  const kids = require('./kids-store');

  const omr = require('./omr');

  const app = express();

  app.use(cors());
  // 5 MB is plenty for sync payloads; photo reading (/api/omr) parses its own, larger body
  const jsonBody = express.json({ limit: '5mb' });
  app.use((req, res, next) => (req.path === '/api/omr' ? next() : jsonBody(req, res, next)));

  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  // Private static assets (e.g. a surprise-reveal slideshow). Because this
  // server is only reachable over the Tailscale tailnet, anything here is
  // served exclusively to devices on the family VPN — never to the public
  // GitHub Pages site. The folder is gitignored, so private files never
  // reach the repo, and they survive the deploy's `git reset --hard`
  // because they're untracked. Drop files in /opt/zavala-sync/private/ and
  // reach them at https://<vps-tailnet-host>/private/<file>.
  const PRIVATE_DIR = path.join(__dirname, '..', 'private');
  if (!fs.existsSync(PRIVATE_DIR)) fs.mkdirSync(PRIVATE_DIR, { recursive: true });
  app.use('/private', express.static(PRIVATE_DIR));

  // Register Book & Movie Check media endpoints
  media.init(app, DATA_DIR);
  omr.init(app);

  // Register diag endpoints (error capture from browsers)
  diag.init(app, DATA_DIR);

  // Register iCal proxy (CORS-safe family calendar fetches)
  ical.init(app);

  // Register World Cup scores proxy (ESPN scoreboard JSON, CORS-safe live scores)
  wcScores.init(app);

  // Register per-match detail proxy (ESPN summary JSON — full scorers + cards)
  wcMatch.init(app);

  // S&P 500 daily closes for Banco Familia (Stooq / Yahoo, cached on disk)
  market.init(app, DATA_DIR);

  // Photos and documents attached to people in the family tree (Árbol familiar)
  familyFiles.init(app, DATA_DIR);

  // A kid or app name becomes a folder or file name: refuse anything that could leave DATA_DIR.
  function checkNames(req, res, next) {
    if (!kids.validName(req.params.kid) || (req.params.app !== undefined && !kids.validName(req.params.app))) {
      return res.status(400).json({ error: 'bad name' });
    }
    next();
  }

  app.get('/api/kids', (req, res) => {
    res.json({ kids: kids.list(DATA_DIR) });
  });

  app.get('/api/kids/:kid', checkNames, (req, res) => {
    try { res.json(kids.readKid(DATA_DIR, req.params.kid)); }
    catch (e) { res.status(500).json({ error: e.message }); }
  });

  app.get('/api/kids/:kid/:app', checkNames, (req, res) => {
    res.json(kids.readItem(DATA_DIR, req.params.kid, req.params.app));
  });

  app.put('/api/kids/:kid/:app', checkNames, (req, res) => {
    const r = kids.writeItem(DATA_DIR, req.params.kid, req.params.app, req.body);
    res.status(r.status).json(r.body);
  });

  app.put('/api/profiles', (req, res) => {
    const filePath = path.join(DATA_DIR, '_profiles.json');
    fs.writeFileSync(filePath, JSON.stringify(req.body, null, 2));
    res.json({ status: 'saved' });
  });

  app.get('/api/profiles', (req, res) => {
    const filePath = path.join(DATA_DIR, '_profiles.json');
    if (!fs.existsSync(filePath)) return res.json([]);
    try { res.json(JSON.parse(fs.readFileSync(filePath, 'utf8'))); }
    catch { res.json([]); }
  });

  app.get('/api/ping', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

  // Loopback only: tailscale serve is the way in (it proxies the tailnet
  // HTTPS name to 127.0.0.1:3333), so the home LAN can't reach the port.
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Zavala Sync running on port ${PORT}`);
  });
}
