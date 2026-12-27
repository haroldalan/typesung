// CHROME=... node tools/score/popular.mjs: the most watched music videos of each large market, for tools/score/found.ts.
// What most people play, not one of every kind (that is pick.mjs). Every other one is held back: counted, never looked into.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
// ASK="one|another" OUT=shots/x.json: another list, made the same way. YEAR=1: of this year only.
const ASK = process.env.ASK?.split('|') ?? ['official music video', 'official video pop', 'official music video 2024', 'official music video 2025', 'official video hip hop', 'official video rock', 'official video r&b', 'official audio', 'official lyric video', '80s official video', '90s official video', '2000s official video', 'country official video', 'edm official video',
  'hindi video song', 'bollywood full video song', 'hindi song lyrical', 'punjabi song official video', 'tamil video song', 'telugu video song', 'malayalam video song', 'kannada video song', 'bengali song official video', 'bhojpuri video song', 'haryanvi song official video',
  'video oficial reggaeton', 'video oficial latino', 'música sertaneja clipe oficial', 'funk clipe oficial', 'kpop mv', 'jpop official mv', 'mandopop mv', 'lagu official music video', 'opm official music video', 'thai official mv', 'vpop official mv', 'afrobeats official video', 'arabic official music video', 'türkçe official video', 'clip officiel', 'клип официальный', 'offizielles video', 'video ufficiale'];
const EACH = 9, OUT = process.env.OUT ?? 'tools/score/popular.json';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-popular-')), b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, userDataDir: dir, args: ['--lang=en'] });
const got = {}, queue = [...ASK];
await Promise.all([1, 2, 3, 4].map(async () => { const page = await b.newPage(); while (queue.length) { const q = queue.shift();
  // CAMSAhAB: videos only, most watched first.
  await page.goto(`https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=${process.env.YEAR ? 'CAMSBAgFEAE%3D' : 'CAMSAhAB'}&hl=en`, { waitUntil: 'domcontentloaded' }).catch(() => {});
  got[q] = await page.evaluate(() => { const out = []; const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.videoRenderer?.videoId) { const v = o.videoRenderer; out.push({ id: v.videoId, title: v.title?.runs?.map((r) => r.text).join('') ?? '', by: v.ownerText?.runs?.[0]?.text ?? '', seconds: (v.lengthText?.simpleText ?? '').split(':').map(Number).reduce((a, x) => a * 60 + x, 0), views: Number((v.viewCountText?.simpleText ?? '').replace(/\D/g, '')) || 0 }); return; } for (const k in o) walk(o[k]); }; walk(window.ytInitialData); return out; }).catch(() => []);
} }));
await b.close(); fs.rmSync(dir, { recursive: true, force: true });
const used = new Set(), list = [];
for (const q of ASK) { let n = 0; for (const v of got[q] ?? []) { if (n >= EACH) break; if (used.has(v.id) || v.seconds < 100 || v.seconds > 600 || /jukebox|nonstop|mashup|compilation|\bmix\b|playlist|nursery|rhymes|for kids|cocomelon|reaction|trailer|teaser/i.test(v.title)) continue; used.add(v.id); n++; list.push({ ask: q, ...v }); } }
list.forEach((v, i) => { v.held = i % 2 === 1; });
fs.writeFileSync(OUT, '[\n' + list.map((s) => '  ' + JSON.stringify(s)).join(',\n') + '\n]\n');
const views = list.map((v) => v.views).sort((a, b) => a - b); console.log(list.length, 'videos; views: least', views[0], 'middle', views[views.length >> 1], 'most', views.at(-1)); for (const q of ASK) console.log(q.padEnd(34), list.filter((v) => v.ask === q).length, list.find((v) => v.ask === q)?.title.slice(0, 60));
