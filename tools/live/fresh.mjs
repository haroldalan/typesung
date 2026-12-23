// node tools/live/fresh.mjs [videoId]: the shipping build in a brand-new Chrome profile, as a new listener has it.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-fresh-'));
const src = fs.readFileSync(path.join(root, 'tools/live/driver.mjs'), 'utf8');
const executablePath = /executablePath:\s*'([^']+)'/.exec(src)?.[1] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({ executablePath, headless: false, userDataDir: dir, enableExtensions: true, pipe: true, defaultViewport: null, args: ['--mute-audio', '--window-size=1400,900', '--no-first-run'] });
try {
  await browser.installExtension(path.join(root, '.output/chrome-mv3'));
  const page = await browser.newPage(); const errors = [];
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => /lyric video/.test(m.text()) && errors.push(m.text()));
  await page.goto(`https://www.youtube.com/watch?v=${process.argv[2] ?? 'H5v3kku4y6Q'}`, { waitUntil: 'domcontentloaded' });
  const t0 = Date.now(); let up = null, ad = false;
  while (Date.now() - t0 < 90000 && up === null) { await new Promise((r) => setTimeout(r, 250)); const s = await page.evaluate(() => ({ up: !!document.querySelector('canvas.lv-stage'), ad: !!document.querySelector('.ad-showing') })); ad ||= s.ad; if (s.up) up = (Date.now() - t0) / 1000; }
  await new Promise((r) => setTimeout(r, 4000));
  console.log(JSON.stringify({ up, ad, button: await page.evaluate(() => !!document.querySelector('.lv-button')), title: await page.title(), errors }));
} finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
