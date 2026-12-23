// node tools/live/fresh.mjs [videoId ...]: the shipping build in a brand-new Chrome profile, as a new listener has it.
// Says what the extension asked for before and after "Turn on", and to which sites. SHOT=dir keeps pictures of both.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-fresh-'));
const src = fs.readFileSync(path.join(root, 'tools/live/driver.mjs'), 'utf8');
const executablePath = process.env.CHROME ?? /executablePath:\s*'([^']+)'/.exec(src)?.[1] ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name) => { if (process.env.SHOT) await page.screenshot({ path: path.join(process.env.SHOT, `${name}.png`) }).catch(() => {}); };
const browser = await puppeteer.launch({ executablePath, headless: false, userDataDir: dir, enableExtensions: true, pipe: true, defaultViewport: null, args: ['--mute-audio', '--window-size=1400,900', '--no-first-run'] });
try {
  const ext = await browser.installExtension(path.join(root, '.output/chrome-mv3'));
  const asked = [];
  const worker = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().includes(ext), { timeout: 15000 });
  const net = await worker.createCDPSession(); await net.send('Network.enable');
  net.on('Network.requestWillBeSent', (e) => { if (/^http/.test(e.request.url)) asked.push(e.request.url); });
  let agreed = false;
  for (const id of process.argv.slice(2).length ? process.argv.slice(2) : ['H5v3kku4y6Q']) {
    const page = await browser.newPage(); const errors = [], from = asked.length;
    page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => /lyric video/.test(m.text()) && errors.push(m.text()));
    await page.goto(`https://www.youtube.com/watch?v=${id}`, { waitUntil: 'domcontentloaded' });
    // Ads are left as YouTube shows them: the time they take is not counted.
    const until = async (f, ms) => { const t0 = Date.now(); let ads = 0; while (Date.now() - t0 - ads < ms && ads < 180000) { const t = Date.now(), s = await page.evaluate(`({ ok: (${f})(), ad: !!document.querySelector('.ad-showing') })`).catch(() => ({})); if (s.ok) return (Date.now() - t0 - ads) / 1000; await wait(200); if (s.ad) ads += Date.now() - t; } return null; };
    const out = { id };
    if (!agreed) {
      out.askedAfter = await until(() => !!document.querySelector('.lv-panel')?.shadowRoot?.querySelector('[data-k=yes]'), 60000);
      await wait(3000); await shot(page, `${id}-asks`);
      out.sentBeforeYes = asked.length;
      agreed = (await until(() => { const b = document.querySelector('.lv-panel')?.shadowRoot?.querySelector('[data-k=yes]'); b?.click(); return !!b; }, 20000)) !== null;
      out.agreed = agreed;
    }
    out.up = await until(() => !!document.querySelector('canvas.lv-stage'), 45000);
    await wait(6000); await shot(page, `${id}-up`);
    Object.assign(out, { button: await page.evaluate(() => !!document.querySelector('.lv-button')), title: await page.title(), sentTo: [...new Set(asked.slice(from).map((u) => new URL(u).host))], errors });
    console.log(JSON.stringify(out)); await page.close();
  }
} finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }); }
