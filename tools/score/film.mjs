// CHROME=... node tools/score/film.mjs find|ask|play <outDir> [id ...]: what the scorer looks at, from real YouTube, hidden and silent.
// find: does the song come up, and on what grounds? Then two stretches of the bare film, as pictures five times a second. Once per video, kept.
// play: the same stretches with the words over them, each in a browser that has never seen the video: a first watch, then again.
// Env: ONCE: how many together (2); SECS: length of a stretch (10); BUILD: another build of the extension; TURNS=1: the first watch only.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const [what, outDir, ...only] = process.argv.slice(2), out = path.resolve(outDir), root = path.resolve(import.meta.dirname, '../..'), build = process.env.BUILD ?? path.join(root, '.output/chrome-mv3-devkit');
const SECS = +(process.env.SECS ?? 10), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const songs = JSON.parse(fs.readFileSync(path.join(root, process.env.SONGS ?? 'tools/score/songs.json'), 'utf8')).filter((s) => !only.length || only.includes(s.id));
const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
fs.mkdirSync(path.join(out, 'raw'), { recursive: true });

const state = () => { document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern')?.click(); const d = document.querySelector('#movie_player'), p = JSON.parse(document.documentElement.dataset.lvPeek ?? 'null'), v = d?.querySelector('video'); return { ad: !!d?.classList.contains('ad-showing'), up: !!document.querySelector('canvas.lv-stage'), why: p?.why ?? null, fit: p?.fit ?? null, lines: p?.lines ?? null, button: ((x) => x && (x.title || x.getAttribute('aria-label') || x.textContent))(document.querySelector('.lv-button')) || null, seconds: v?.duration ?? 0, wrong: document.querySelector('.ytp-error')?.innerText?.slice(0, 80) ?? null }; };
/** Openly a driven browser: YouTube plays it some 40 s from one opening, and a stretch fits in that.
 *  One serves eight videos: a new one compiles every shader again. What the extension keeps, it keeps for each video apart. */
async function start() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-score-'));
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, userDataDir: dir, enableExtensions: true, pipe: true, protocolTimeout: 90000, defaultViewport: { width: 1280, height: 720, deviceScaleFactor: 1.5 },
    args: [`--load-extension=${build}`, `--disable-extensions-except=${build}`, '--mute-audio', '--no-first-run', '--autoplay-policy=no-user-gesture-required', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
  const stop = async () => { await Promise.race([browser.close(), wait(4000)]); try { browser.process()?.kill('SIGKILL'); } catch { /* gone */ } await wait(200); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); };
  try {
    const ext = new URL((await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'), { timeout: 40000 })).url()).host, set = await browser.newPage();
    await set.goto(`chrome-extension://${ext}/matte.html`);
    await set.evaluate(() => chrome.storage.sync.set({ settings: { on: true, agreed: true, look: 'auto', main: 'original', readings: true, exact: false } }));
    return { browser, set, stop, served: 0 };
  } catch (e) { await stop(); throw e; }
}
async function open(w, id, at, before) {
  if (w.b && (w.b.served >= 8 || !w.b.browser.connected)) { await w.b.stop(); w.b = null; }
  w.b ??= await start(); w.b.served++;
  const { browser, set } = w.b;
  // Nothing known of this video from an earlier showing.
  await set.evaluate(async (i, b) => { await chrome.storage.local.remove(Object.keys(await chrome.storage.local.get(null)).filter((k) => k.includes(i))); await chrome.storage.local.set(b); }, id, before ?? {});
  const page = await browser.newPage(), quiet = (f, ...a) => page.evaluate(f, ...a).catch(() => null);
  const close = async () => { await page.close().catch(() => {}); };
  await page.goto(`https://www.youtube.com/watch?v=${id}&t=${Math.floor(at)}s&themeRefresh=1`, { waitUntil: 'domcontentloaded' });
  let s = null;
  for (let i = 0; i < 180; i++) { s = await quiet(state); if (s && !s.ad && (s.up || s.why || s.wrong)) break; await wait(250); }
  return { page, set, quiet, state: s, close };
}
/** Goes to `at` and says when it plays from there. */
async function seek(quiet, at) {
  await quiet((t) => { const p = document.querySelector('#movie_player'); const now = p.getCurrentTime(); if (now > t - 0.3 || now < t - 7) p.seekTo(t - 1.2, true); p.playVideo(); }, at);
  for (let i = 0; i < 450; i++) { const t = await quiet(() => { document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern')?.click(); if (document.querySelector('#movie_player').classList.contains('ad-showing')) return -1; const v = document.querySelector('#movie_player video'); return v.readyState > 2 && !v.paused ? v.currentTime : 0; }); if (t >= at - 0.1 && t < at + 4) return; if (t < 0) { i -= 0.6; await wait(200); } else await wait(50); }
  throw new Error('would not play ' + JSON.stringify(await quiet(() => { const v = document.querySelector('#movie_player video'); return { t: v.currentTime, ready: v.readyState, paused: v.paused, ad: document.querySelector('#movie_player').className.includes('ad-showing'), hidden: document.hidden, said: document.querySelector('.ytp-error')?.innerText?.slice(0, 80) }; })));
}

async function find(w, song) {
  const file = path.join(out, 'raw', `${song.id}.json`); if (read(file)) return;
  // The same two places in every video, whatever is sung there: a third of the way in, and two thirds.
  const t0 = Date.now(), spots = [0.35, 0.65].map((k) => Math.round(song.seconds * k)), b = await open(w, song.id, spots[0] - 4);
  try {
    await wait(1500); const s = (await b.quiet(state)) ?? b.state ?? {}, came = Math.round((Date.now() - t0) / 1000);
    const kept = await b.set.evaluate((i) => chrome.storage.local.get(null).then((a) => Object.fromEntries(Object.entries(a).filter(([k]) => k.includes(i) && !k.startsWith('film:')))), song.id), found = Object.values(kept).map((k) => k?.answer?.found).find(Boolean);
    const tracks = await b.quiet(() => (document.querySelector('#movie_player')?.getPlayerResponse?.()?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []).map((c) => `${c.languageCode}${c.kind ? ':' + c.kind : ''}`));
    const r = { id: song.id, up: !!s.up, why: s.why, fit: s.fit, lines: s.lines, offered: !s.up && /begins/.test(s.button ?? ''), wrong: s.wrong, seconds: s.seconds || song.seconds, tracks, spots, title: found?.title ?? null, artist: found?.artist ?? null, by: found?.credit?.name ?? null, kept };
    for (const [n, at] of spots.entries()) {
      if (n) {
        await b.page.goto(`https://www.youtube.com/watch?v=${song.id}&t=${at - 4}s&themeRefresh=1`, { waitUntil: 'domcontentloaded' });
        for (let i = 0; i < 160; i++) { const s = await b.quiet(state); if (s && !s.ad && s.seconds) break; await wait(250); }
      }
      await seek(b.quiet, at);
      const shots = await b.page.evaluate(async (secs, from) => { const v = document.querySelector('#movie_player video'), c = document.createElement('canvas'); c.width = 640; c.height = Math.round((640 * v.videoHeight) / v.videoWidth); const x = c.getContext('2d'), got = []; let last = -1;
        await new Promise((done) => { const end = setTimeout(done, secs * 1000 + 6000), on = (_, m) => { if (m.mediaTime - last >= 0.18) { last = m.mediaTime; x.drawImage(v, 0, 0, c.width, c.height); got.push([m.mediaTime, c.toDataURL('image/jpeg', 0.82)]); } if (m.mediaTime > from + secs) { clearTimeout(end); done(); } else v.requestVideoFrameCallback(on); }; v.requestVideoFrameCallback(on); }); return got; }, SECS, at);
      if (shots.length < SECS * 3) throw new Error(`only ${shots.length} pictures`);
      const d = path.join(out, 'raw', `${song.id}-${n}`); fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true });
      for (const [t, u] of shots) fs.writeFileSync(path.join(d, `${t.toFixed(3).padStart(8, '0')}.jpg`), Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
    }
    fs.writeFileSync(file, JSON.stringify(r)); console.log(`${song.id} ${came}s, all ${Math.round((Date.now() - t0) / 1000)}s`, r.up ? `up ${r.fit} ${r.lines}` : `none: ${r.why}${r.offered ? ', offered by ear' : ''}`, '|', (r.tracks ?? []).slice(0, 6).join(' '), '|', song.title.slice(0, 40));
  } finally { await b.close(); }
}

async function play(w, song, n) {
  const r = read(path.join(out, 'raw', `${song.id}.json`)), file = path.join(out, 'play', `${song.id}-${n}.json`);
  if (!r || read(file) || !(r.up || r.offered)) return;
  // Not placed by itself: laid from the first second, to see how it looks all the same. That it had to be is counted elsewhere.
  const b = await open(w, song.id, Math.max(0, r.spots[n] - 5), { ...(r.up ? r.kept : {}), ...(r.up ? {} : { [`hand:${song.id}`]: 0 }) });
  try {
    if (!b.state?.up) throw new Error(`did not come up: ${JSON.stringify(b.state)}`);
    for (let i = 0; i < 5 && !(await b.quiet(() => !!document.fullscreenElement)); i++) { await b.page.keyboard.press('f'); await wait(700); }
    const turns = [];
    for (const turn of process.env.TURNS === '1' ? [1] : [1, 2]) {
      await seek(b.quiet, r.spots[n]);
      const going = b.page.evaluate(async (secs) => { const notes = []; let last = ''; const h = setInterval(() => { const raw = document.documentElement.dataset.lvPeek; if (raw === last) return; last = raw; const p = JSON.parse(raw ?? 'null'); if (p?.standing) notes.push({ film: p.standing.film, words: p.standing.words, pic: p.pic, fps: Math.round(p.fps), ms: +p.frame.toFixed(1), tier: p.tier, planned: p.planned, plan: Math.round(p.plan), dropped: p.dropped, size: p.size }); }, 40); await new Promise((d) => setTimeout(d, secs * 1000)); clearInterval(h); return notes; }, SECS);
      for (const k of [0.25, 0.5, 0.8]) { await wait(SECS * 1000 * (k === 0.25 ? 0.25 : k === 0.5 ? 0.23 : 0.28)); fs.mkdirSync(path.join(out, 'play'), { recursive: true }); await b.page.screenshot({ path: path.join(out, 'play', `${song.id}-${n}-${turn}-${k}.jpg`), type: 'jpeg', quality: 72 }).catch(() => {}); }
      turns.push(await going);
    }
    if (turns.some((t) => t.length < SECS * 2)) throw new Error(`only ${turns.map((t) => t.length)} notes`);
    if (turns.length < 2) turns.push([]);
    fs.writeFileSync(file, JSON.stringify({ id: song.id, n, turns })); console.log(song.id, n, 'played', turns.map((t) => t.length).join('+'));
  } finally { await b.close(); }
}

/** Only the answer again, the pictures as they are. */
async function ask(w, song) {
  const file = path.join(out, 'raw', `${song.id}.json`), r = read(file); if (!r || r.up) return;
  const b = await open(w, song.id, r.spots[0]);
  try { await wait(1500); const s = (await b.quiet(state)) ?? {}; Object.assign(r, { up: !!s.up, why: s.why, fit: s.fit, lines: s.lines, offered: !s.up && /begins/.test(s.button ?? ''), button: s.button }); fs.writeFileSync(file, JSON.stringify(r)); console.log(song.id, r.up ? 'up' : r.why, '|', r.button); } finally { await b.close(); }
}

const jobs = songs.flatMap((s) => (what === 'ask' ? [Object.assign((w) => ask(w, s), { at: s.id })] : what === 'find' ? [Object.assign((w) => find(w, s), { at: s.id })] : [0, 1].map((n) => Object.assign((w) => play(w, s, n), { at: `${s.id}-${n}` })))).map((run, i) => ({ run, name: run.at, i, tries: 0 }));
await Promise.all(Array.from({ length: +(process.env.ONCE ?? 2) }, async () => { const w = { b: null }; while (jobs.length) { while (os.loadavg()[0] > 6 * os.cpus().length) await wait(5000); const j = jobs.shift(); await j.run(w).catch(async (e) => { await w.b?.stop(); w.b = null; console.log('again:', j.name, e.message.slice(0, 120)); if (++j.tries < 3) jobs.push(j); else console.log('GAVE UP on', j.name); }); } await w.b?.stop(); }));
process.exit(0);
