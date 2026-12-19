#!/usr/bin/env node
// Renders the family site's app icons (zavalaguzman.com, see vps/FAMILY_SITE.md
// "Instalar como app") from their SVGs to the PNGs the manifest and iOS use:
//
//   node tools/render-family-icons.js
//
//   icons/familia.svg          -> icons/familia-192.png, icons/familia-512.png (rounded, transparent corners)
//   icons/familia-maskable.svg -> icons/familia-maskable-512.png (full bleed, drawing in the safe zone)
//                                 icons/familia-180.png (apple-touch-icon: iOS rounds it itself)
//
// Uses Playwright with the system Chrome (channel 'chrome'), one browser, no network.
// Run it again after changing either SVG, and commit the PNGs.
'use strict';
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ICONS = path.join(__dirname, '..', 'icons');
const JOBS = [
  { svg: 'familia.svg', out: 'familia-192.png', px: 192 },
  { svg: 'familia.svg', out: 'familia-512.png', px: 512 },
  { svg: 'familia-maskable.svg', out: 'familia-maskable-512.png', px: 512 },
  { svg: 'familia-maskable.svg', out: 'familia-180.png', px: 180 }
];

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' });
  try {
    const page = await browser.newPage();
    await page.route('**/*', r => r.request().url().startsWith('data:') ? r.continue() : r.abort());
    for (const j of JOBS) {
      const svg = fs.readFileSync(path.join(ICONS, j.svg), 'utf8');
      await page.setViewportSize({ width: j.px, height: j.px });
      await page.setContent('<!DOCTYPE html><html><head><style>html,body{margin:0;background:transparent}img{display:block;width:' + j.px + 'px;height:' + j.px + 'px}</style></head><body>' +
        '<img alt="" src="data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64') + '"></body></html>');
      await page.locator('img').evaluate(img => /** @type {HTMLImageElement} */ (img).decode());
      await page.screenshot({ path: path.join(ICONS, j.out), omitBackground: true, clip: { x: 0, y: 0, width: j.px, height: j.px } });
      console.log('icons/' + j.out + ' (' + j.px + 'x' + j.px + ')');
    }
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
