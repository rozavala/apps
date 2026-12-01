// Playwright config for the DEV box, used by tools/pw-run.sh.
//
// It loads the repo's own playwright.config.js (service workers blocked,
// America/Los_Angeles, external hosts unresolvable, 2 workers) and changes
// only what this machine needs:
// - system Chrome (no bundled browsers are installed),
// - the list reporter,
// - a port per clone (PW_PORT), so parallel clones never share an http-server
//   or test the wrong tree; reuseExistingServer: false makes a clash fail loudly.
const path = require('path');

const root = path.join(__dirname, '..');
const base = require(path.join(root, 'playwright.config.js'));
const port = process.env.PW_PORT || '8080';
const url = 'http://127.0.0.1:' + port;

module.exports = {
  ...base,
  testDir: path.join(root, 'tests'),
  reporter: 'list',
  use: { ...base.use, channel: 'chrome', baseURL: url },
  projects: (base.projects || []).map(p => ({ ...p, use: { ...p.use, channel: 'chrome', baseURL: url } })),
  webServer: {
    ...base.webServer,
    // Loopback only: never bind 0.0.0.0 (see CLAUDE.md).
    command: 'npx http-server -a 127.0.0.1 -p ' + port + ' -c-1',
    url,
    cwd: root,
    reuseExistingServer: false,
  },
};
