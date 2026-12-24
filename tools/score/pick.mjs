// CHROME=... node tools/score/pick.mjs: chooses the videos the extension is scored on, and writes tools/score/songs.json.
// One search for each kind of video, and the first result that runs like a song and was never worked on: chosen for what
// they are, not for how they do. Every fourth is held back: scored, never looked into, so that it tells whether a change holds elsewhere.
import puppeteer from 'puppeteer-core';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const KINDS = {
  'tamil film song': 'tamil movie video song', 'tamil indie': 'tamil independent music video', 'hindi film song': 'bollywood movie full video song', 'hindi pop': 'hindi pop official music video', 'punjabi': 'punjabi official music video',
  'telugu': 'telugu full video song', 'malayalam': 'malayalam melody film song video', 'bengali': 'bangla official music video', 'korean group': 'kpop group official mv', 'korean ballad': 'korean ballad official mv', 'japanese rock': 'japanese rock band music video',
  'japanese animated': 'japanese animated music video original song', 'mandarin': 'mandopop official mv', 'cantonese': 'cantopop official mv', 'thai': 'thai pop official mv', 'vietnamese': 'vpop official mv', 'indonesian': 'lagu indonesia official music video',
  'spanish reggaeton': 'reggaeton video oficial', 'spanish ballad': 'balada en español video oficial', 'portuguese': 'música brasileira clipe oficial', 'french': 'chanson française clip officiel', 'german': 'deutscher song offizielles video', 'italian': 'canzone italiana video ufficiale',
  'turkish': 'türkçe pop official video', 'arabic': 'arabic pop official music video', 'russian': 'русская песня официальный клип', 'afrobeats': 'afrobeats official video', 'english pop': 'pop official music video', 'english rap': 'hip hop official music video',
  'rock 2000s': '2000s rock official music video', 'pop 1980s': 'official video 1985 synth pop hit', 'grunge 1990s': '90s alternative rock band official video', 'sixties on television': '1960s song live on tv performance', 'country': 'country official music video', 'metal': 'metal band official video',
  'soul': 'r&b soul official video', 'electronic': 'edm official music video vocals', 'concert': 'live concert performance full song official', 'acoustic session': 'acoustic live session official', 'lyric video': 'official lyric video', 'still picture': 'official audio song', 'short film': 'music video short film official',
};
// ONLY="kind,kind": those again, the others as they are.
const only = process.env.ONLY?.split(','), kept = only ? JSON.parse(fs.readFileSync('tools/score/songs.json', 'utf8')).filter((s) => !only.includes(s.kind)) : [];
const old = new Set([...kept.map((s) => s.id), 'pyf8cbqyfPs', 'V9PVRfjEBTI', 'jR3rWCBeO6M', ...(fs.existsSync('.live/reel-kept.json') ? Object.keys(JSON.parse(fs.readFileSync('.live/reel-kept.json', 'utf8'))) : [])]);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lv-pick-')), b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, userDataDir: dir, args: ['--lang=en'] });
const picked = {}, queue = Object.entries(KINDS).filter(([k]) => !only || only.includes(k));
await Promise.all([1, 2, 3, 4].map(async () => { const page = await b.newPage(); while (queue.length) { const [kind, q] = queue.shift();
  await page.goto('https://www.youtube.com/results?search_query=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded' }).catch(() => {});
  picked[kind] = await page.evaluate(() => { const out = []; const walk = (o) => { if (!o || typeof o !== 'object') return; if (o.videoRenderer?.videoId) { const v = o.videoRenderer, s = (v.lengthText?.simpleText ?? '').split(':').map(Number); out.push({ id: v.videoId, title: v.title?.runs?.map((r) => r.text).join(''), by: v.ownerText?.runs?.[0]?.text, seconds: s.length === 2 ? s[0] * 60 + s[1] : 0 }); return; } Object.values(o).forEach(walk); }; walk(window.ytInitialData); return out; }).catch(() => []);
} }));
await b.close(); fs.rmSync(dir, { recursive: true, force: true });
const used = new Set(), songs = Object.keys(KINDS).map((kind, i) => { const was = kept.find((s) => s.kind === kind); if (was) return was; const v = (picked[kind] ?? []).find((v) => v.seconds >= 120 && v.seconds <= 480 && !old.has(v.id) && !used.has(v.id) && !/jukebox|playlist|mashup|nonstop|reaction|top \d+/i.test(v.title)); if (!v) { console.log('nothing for', kind, picked[kind]?.length); return null; } used.add(v.id); return { kind, ...v, held: i % 4 === 3 }; }).filter(Boolean);
// Songs the extension was made with: if they score better than the rest, it was fitted to them.
for (const [id, title, seconds] of [['XFkzRNyygfk', 'Creep', 237], ['kJQP7kiw5Fk', 'Despacito', 282], ['GX9x62kFsVU', 'Gehra Hua', 190], ['k2qgadSvNyU', 'New Rules', 224], ['fJ9rUzIMcZQ', 'Bohemian Rhapsody', 360], ['jR3rWCBeO6M', 'Radhimaa', 347]]) songs.push({ kind: 'known', id, title, by: '', seconds, held: false });
fs.writeFileSync('tools/score/songs.json', '[\n' + songs.map((s) => '  ' + JSON.stringify(s)).join(',\n') + '\n]\n');
for (const s of songs) console.log(s.held ? 'held' : '    ', s.kind.padEnd(22), s.id, String(s.seconds).padStart(4), s.title.slice(0, 60), '|', s.by);
