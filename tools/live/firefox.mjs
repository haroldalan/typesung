// node tools/live/firefox.mjs <outDir> <videoId>:<from> [...]: the Firefox build on real YouTube, in a new profile that is thrown away:
// does it start, find the words and draw them? A picture and what the page's log said, for each. Needs `npm run build:firefox` first.
// FIREFOX: another Firefox. SEEN=1: not hidden. STAY: seconds with the words up. PROFILE=file.json: Firefox's own profiler, written as it closes.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [outDir, ...jobs] = process.argv.slice(2), root = path.resolve(import.meta.dirname, '../..'), out = path.resolve(root, outDir), wait = (ms) => new Promise((r) => setTimeout(r, ms)); fs.mkdirSync(out, { recursive: true });
const STAY = Number(process.env.STAY ?? 6), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-firefox-'));
const b = await puppeteer.launch({ browser: 'firefox', executablePath: process.env.FIREFOX ?? '/Applications/Firefox.app/Contents/MacOS/firefox', headless: !process.env.SEEN, env: { ...process.env, ...(process.env.PROFILE ? { MOZ_PROFILER_STARTUP: '1', MOZ_PROFILER_STARTUP_ENTRIES: '20000000', MOZ_PROFILER_STARTUP_INTERVAL: '5', MOZ_PROFILER_STARTUP_FEATURES: 'js,stackwalk', MOZ_PROFILER_STARTUP_FILTERS: 'GeckoMain', MOZ_PROFILER_SHUTDOWN: path.resolve(process.env.PROFILE) } : {}) }, userDataDir: dir, defaultViewport: { width: 1280, height: 800 },
  // Silent, playing without a click, and the add-on's sites granted as a listener grants them.
  extraPrefsFirefox: { 'media.autoplay.default': 0, 'media.volume_scale': '0.0', 'extensions.originControls.grantByDefault': true } });
/** How often the page draws: a window that others cover is slowed by Firefox itself, so a bare page beside it says what the window allows. */
const pacing = (page) => page.evaluate(() => new Promise((done) => { const at = []; const f = (t) => { at.push(t); if (t - at[0] < 3000) requestAnimationFrame(f); else { const d = at.slice(1).map((x, i) => x - at[i]).sort((a, b) => a - b); done(`${Math.round(d.length / (t - at[0]) * 1000)} frames a second, 95% within ${Math.round(d[Math.floor(d.length * 0.95)])} ms (${document.visibilityState})`); } }; requestAnimationFrame(f); })).catch((e) => String(e));
try {
  await b.installExtension(path.join(root, '.output/firefox-mv3'));
  for (const job of jobs) {
    const [id, from = '40'] = job.split(':'), page = await b.newPage(), said = []; await page.bringToFront(); const bare = await pacing(page);
    page.on('console', (m) => { if (/lyric video|moz-extension/i.test(m.text() + (m.location()?.url ?? ''))) said.push(m.text().slice(0, 200)); }); page.on('pageerror', (e) => said.push(`error ${String(e?.message ?? e).slice(0, 200)}`));
    await page.goto(`https://www.youtube.com/watch?v=${id}&t=${from}s&themeRefresh=1`, { waitUntil: 'domcontentloaded', timeout: 25000 }).catch((e) => said.push(String(e).slice(0, 120)));
    // Frames drawn in each second from now on, and in which of them the words came up.
    await page.evaluate(() => { const w = window, t0 = performance.now(); w.lvPace = []; w.lvUp = null; const f = () => { const s = Math.floor((performance.now() - t0) / 1000); while (w.lvPace.length <= s) w.lvPace.push(0); w.lvPace[s]++; if (w.lvUp === null && document.querySelector('canvas.lv-stage')) w.lvUp = s; requestAnimationFrame(f); }; f(); }).catch(() => {});
    let up = false; const t0 = Date.now();
    while (!up && Date.now() - t0 < 25000) { up = await page.evaluate(() => { document.querySelector('.lv-panel')?.shadowRoot?.querySelector('[data-k=yes]')?.click(); return !!document.querySelector('canvas.lv-stage'); }).catch(() => false); await wait(250); }
    if (up) await wait(STAY * 1000);
    const is = await page.evaluate(() => { const v = document.querySelector('#movie_player video'), c = document.querySelector('canvas.lv-stage'); return { button: !!document.querySelector('.lv-button'), panel: document.querySelector('.lv-panel')?.shadowRoot?.querySelector('.p')?.textContent?.slice(0, 90) ?? null, stage: c ? `${c.width}x${c.height}` : null, frames: [...document.querySelectorAll('iframe')].map((f) => f.src).filter((s) => s.startsWith('moz')).map((s) => s.split('/').pop()), at: v?.currentTime, paused: v?.paused, film: v?.videoWidth, ad: !!document.querySelector('.ad-showing') }; }).catch((e) => String(e));
    const pace = up ? await page.evaluate(() => `frames each second since the words came up (s ${window.lvUp}): ${window.lvPace.slice(window.lvUp, -1).join(' ')}`).catch((e) => String(e)) : null;
    await page.screenshot({ path: path.join(out, `${id}.png`) }).catch((e) => said.push(String(e).slice(0, 100)));
    console.log(id, up ? `up after ${((Date.now() - t0 - STAY * 1000) / 1000).toFixed(0)} s` : 'NO WORDS', JSON.stringify(is), '\n  ', pace ?? '', '| a bare page:', bare); for (const s of [...new Set(said)].slice(0, 8)) console.log('  ', s); await page.close();
  }
} finally { await b.close(); fs.rmSync(dir, { recursive: true, force: true }); }
