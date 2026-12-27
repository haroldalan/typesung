// node tools/live/storage.mjs [outDir] [videoId]: the popup's Storage on real YouTube, in a new profile that is thrown away: what a song leaves behind,
// what "Clear cache" takes and what "Reset data" takes, and that an open video forgets too. Needs `npm run build` first.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..'), [out = os.tmpdir(), id = 'BddP6PYo2gs'] = process.argv.slice(2), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const executablePath = process.env.CHROME ?? /executablePath:\s*'([^']+)'/.exec(fs.readFileSync(root + '/tools/live/driver.mjs', 'utf8'))?.[1] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-storage-')), browser = await puppeteer.launch({ executablePath, headless: false, userDataDir: dir, enableExtensions: true, pipe: true, defaultViewport: null, args: ['--mute-audio', '--window-size=1400,900', '--no-first-run'] });
try {
  const ext = await browser.installExtension(root + '/.output/chrome-mv3'), w = await (await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes(ext), { timeout: 15000 })).worker();
  const page = await browser.newPage(); await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' });
  const until = async (f, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(f).catch(() => false)) return true; await wait(300); } return false; };
  const asks = () => !!document.querySelector('.lv-panel')?.shadowRoot?.querySelector('[data-k=yes]'), up = () => !!document.querySelector('canvas.lv-stage');
  console.log('asks', await until(asks, 60000)); await page.evaluate(() => document.querySelector('.lv-panel').shadowRoot.querySelector('[data-k=yes]').click()); console.log('words up', await until(up));
  await wait(24000);
  await w.evaluate((id) => chrome.storage.local.set({ [`nudge:${id}`]: 0.3 }), id);
  const keys = () => w.evaluate(async () => [Object.keys(await chrome.storage.local.get(null)).sort().join(' '), Object.keys(await chrome.storage.sync.get(null)).join(' ')]);
  const tab = await w.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.youtube.com/*' }))[0]?.id);
  // In the background from here on: a page in front of it stops the film's clock, not the extension.
  const pop = await browser.newPage(); await pop.setViewport({ width: 320, height: 620, deviceScaleFactor: 2 }); await pop.goto(`chrome-extension://${ext}/popup.html?tab=${tab}`); await wait(1500);
  const line = () => pop.evaluate(() => document.getElementById('kept').textContent), shot = async (n) => (await pop.$('body')).screenshot({ path: path.join(out, `${n}.png`) });
  console.log('height', await pop.evaluate(() => document.body.offsetHeight)); await shot('storage'); console.log('kept   ', await line(), '|', await keys());
  await pop.click('#clear'); await wait(200); await shot('clear'); await pop.keyboard.press('Escape'); console.log('escaped', await pop.evaluate(() => [document.getElementById('sure').hidden, document.activeElement.id])); 
  await pop.click('#clear'); await pop.click('#yes'); await wait(500); console.log('cleared', await line(), '|', await keys());
  await pop.click('#reset'); await wait(200); await shot('reset'); await pop.click('#yes'); await wait(800); console.log('reset  ', await line(), '|', await keys(), '|', await pop.evaluate(() => [document.getElementById('head').textContent, document.getElementById('done').textContent]));
  await page.bringToFront(); console.log('the open video: asks again', await until(asks, 20000), '| words gone', !(await page.evaluate(up))); await page.screenshot({ path: path.join(out, 'after-reset.png') });
  await wait(22000); console.log('later  ', await keys());
  await page.evaluate(() => document.querySelector('.lv-panel').shadowRoot.querySelector('[data-k=yes]').click()); console.log('said yes again: words up', await until(up));
} finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
