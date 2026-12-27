// node tools/live/reel.mjs <outDir> <videoId>:<from>:<seconds>[:<look>] ...: films what the test build draws on real YouTube,
// hidden and silent, several songs at a time. For each: <outDir>/<id>-<from>.mp4 and a contact sheet, <id>-<from>.jpg.
// Env: ONCE: how many together (2), COLS (4), STEP seconds between pictures of the sheet (0.5), BUILD (.output/chrome-mv3-devkit), CHROME (another Chrome to run), CLEAR (words keep clear of people).
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '../..'), [outDir, ...jobs] = process.argv.slice(2), out = path.resolve(outDir);
const build = path.resolve(root, process.env.BUILD ?? '.output/chrome-mv3-devkit'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const COLS = +(process.env.COLS ?? 4), STEP = +(process.env.STEP ?? 0.5);
fs.mkdirSync(out, { recursive: true });

const KEPT = path.join(root, '.live/reel-kept.json');
const kept = fs.existsSync(KEPT) ? JSON.parse(fs.readFileSync(KEPT, 'utf8')) : {};
async function film(job, tries = 0) {
  const [id, from = '30', secs = '10', look = 'auto'] = job.split(':'), name = `${id}-${from}`, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-reel-'));
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, userDataDir: dir, enableExtensions: true, pipe: true, protocolTimeout: 120000, defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1.5 }, args: [...(process.env.CHROME ? [`--load-extension=${build}`, `--disable-extensions-except=${build}`] : []), '--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const said = [];
  try {
    const ext = process.env.CHROME ? new URL((await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'), { timeout: 20000 })).url()).host : await browser.installExtension(build), set = await browser.newPage();
    await set.goto(`chrome-extension://${ext}/matte.html`); await set.evaluate((l, clear) => chrome.storage.sync.set({ settings: { on: true, agreed: true, look: l, main: 'original', readings: true, behind: !clear, exact: false } }), look, !!process.env.CLEAR);
    if (kept[id]) await set.evaluate((k) => chrome.storage.local.set(k), kept[id]);
    const page = await browser.newPage(), quiet = (f, ...a) => page.evaluate(f, ...a).catch(() => null);
    page.on('console', (m) => { if (/lyric video|shader/i.test(m.text())) said.push(m.text().slice(0, 400)); }); page.on('error', (e) => said.push('CRASH ' + e.message)); page.on('close', () => said.push('closed')); browser.on('targetdestroyed', (t) => { if (t.type() === 'page') said.push('gone ' + t.url().slice(0, 60)); }); const born = Date.now(); browser.process()?.on('exit', (c, sig) => said.push(`browser ended, code ${c}, signal ${sig}, after ${Math.round((Date.now() - born) / 1000)} s`)); page.on('pageerror', (e) => said.push(String(e.stack ?? e).slice(0, 400)));
    await page.goto(`https://www.youtube.com/watch?v=${id}&t=${Math.max(0, +from - 6)}s&themeRefresh=1`, { waitUntil: 'domcontentloaded' });
    let up = null;
    for (let i = 0; i < 400 && !up; i++) { up = await quiet(() => { document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern')?.click(); const p = JSON.parse(document.documentElement.dataset.lvPeek ?? 'null'); return document.querySelector('canvas.lv-stage') ? 'up' : p?.why ? `none: ${p.why}` : null; }); await wait(250); }
    if (up !== 'up') throw new Error(up ?? 'nothing came up');
    // Lyrics found once are used from then on: the films differ by the drawing alone.
    if (!kept[id]) { const k = await set.evaluate((v) => chrome.storage.local.get(null).then((a) => Object.fromEntries(Object.entries(a).filter(([n]) => n.includes(v)))), id); if (Object.keys(k).length) { kept[id] = k; fs.writeFileSync(KEPT, JSON.stringify(kept)); } }
    for (let i = 0; i < 5 && !(await quiet(() => !!document.fullscreenElement)); i++) { await page.keyboard.press('f'); await wait(900); }
    await quiet((t) => { const p = document.querySelector('#movie_player'); p.setPlaybackQualityRange?.('hd1080', 'hd1080'); if (Math.abs(p.getCurrentTime() - t + 3) > 4) p.seekTo(t - 2.5, true); p.playVideo(); }, +from);
    for (let i = 0; i < 200; i++) { const t = await quiet(() => { const v = document.querySelector('#movie_player video'); return v.readyState > 2 ? v.currentTime : 0; }); if (t >= +from - 0.05 && t < +from + 5) break; await wait(50); }
    const r = await page.evaluate(async (s) => {
      const c = document.querySelector('canvas.lv-stage'); if (!c) return null;
      const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/mp4;codecs=avc1.640033', videoBitsPerSecond: 1.5e7 }), parts = [], notes = [];
      rec.ondataavailable = (e) => parts.push(e.data); const end = new Promise((r) => { rec.onstop = r; });
      const look = setInterval(() => { const p = JSON.parse(document.documentElement.dataset.lvPeek ?? 'null'); if (p?.scenes) notes.push([+p.t.toFixed(1), p.scenes, p.drain, p.accent]); }, 250);
      const v = document.querySelector('#movie_player video'), was = v.currentTime; rec.start(); await new Promise((r) => setTimeout(r, s * 1000)); clearInterval(look); rec.stop(); await end; if (v.currentTime - was < s * 0.8) throw new Error('the video stood still');
      const p = JSON.parse(document.documentElement.dataset.lvPeek ?? 'null');
      const url = await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(new Blob(parts)); });
      return { url, size: [c.width, c.height], film: document.querySelector('#movie_player video').videoWidth, p, notes };
    }, +secs);
    if (!r) throw new Error('the words were down');
    const mp4 = path.join(out, `${name}.mp4`); fs.writeFileSync(mp4, Buffer.from(r.url.slice(r.url.indexOf(',') + 1), 'base64'));
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', mp4, '-vf', `fps=${1 / STEP},scale=640:-2,tile=${COLS}x${Math.ceil(+secs / STEP / COLS)}`, '-frames:v', '1', '-q:v', '3', path.join(out, `${name}.jpg`)]);
    const { fps, frame, matte, faces, tier, look: l, fit, great, kit } = r.p ?? {};
    console.log(name, r.size.join('x'), 'film', r.film, JSON.stringify({ look: l, fit, fps: Math.round(fps), ms: +frame?.toFixed(1), matte: Math.round(matte), faces: Math.round(faces), tier, kit, great }), said.length ? said : '');
    fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify(r.notes, null, 0));
  } catch (e) { await wait(300); if (tries < 4) { console.log(name, 'again:', e.message, said.slice(-4)); left.push([job, tries + 1]); } else console.log(name, 'FAILED', e.message, said); } finally { await Promise.race([browser.close(), wait(5000)]); try { browser.process()?.kill('SIGKILL'); } catch {} await wait(200); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
}
const left = jobs.map((j) => [j, 0]); await Promise.all(Array.from({ length: +(process.env.ONCE ?? 2) }, async () => { while (left.length) await film(...left.shift()); }));
process.exit(0);
