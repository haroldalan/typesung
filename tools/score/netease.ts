// Is NetEase's copy the right song, and in time? Asked for songs that another source has a fitting copy of (a list's answers from
// found.ts), and laid beside it, 28 spread over the list: the same lines, by their letters, and how far apart they start. The server takes 30 questions a minute.
//   npx esbuild tools/score/netease.ts --bundle --platform=node --format=esm --packages=external --outfile=.live/netease.mjs && LIST=shots/anime.json KEPT_ONLY= node .live/netease.mjs shots/score/anime2.json
import fs from 'node:fs';
import { keep } from './kept';
import { choose, find } from '../../src/background/find';
import { netease } from '../../src/background/lyrics/netease';
import { readTitle } from '../../src/shared/names';
import { median } from '../../src/shared/fit';
keep();
const list = JSON.parse(fs.readFileSync(process.env.LIST!, 'utf8')), rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).filter((r: any) => r.fit === 'length' && !r.got[2].includes('NetEase')).filter((_: any, i: number, all: any[]) => i % Math.max(1, Math.floor(all.length / 28)) === 0).slice(0, 28);
const key = (t: string) => t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), queue = [...rows], out: any[] = [];
await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) { const r = queue.shift(), v = list.find((x: any) => x.id === r.id), info = { id: v.id, title: v.title, author: v.by, seconds: v.seconds, category: 'Music', live: false, artistChannel: true, captions: [] } as any;
  const a: any = await find(info, null, {}).catch(() => null), named = readTitle(v.title, v.by); if (!a?.found) { out.push({ r, why: 'gone' }); continue; }
  const names = [{ title: a.found.title, artists: [a.found.artist] }, ...named.names];
  const cs = await netease(named.names[0].title, named.names[0].artists[0] ?? '', v.seconds).catch((e) => String(e)); if (typeof cs === 'string') { out.push({ r, why: 'no answer' }); console.log(cs); continue; }
  const c = choose(cs.map((c) => ({ ...c, lines: c.lines.map((l) => ({ ...l, words: null })), exactVideo: false, score: 0, credit: null })), info, { ...named, names }, null);
  if (!c || c === 'captions') { out.push({ r, why: 'has none that fits' }); continue; }
  const all = (ls: any[]) => { const t = ls.map((l) => key(l.text)).join(''), g = new Set<string>(); for (let i = 0; i + 4 <= t.length; i++) g.add(t.slice(i, i + 4)); return g; }, one = all(a.found.lines), two = all(c.lines);
  const base = a.found.lines, by: number[] = []; for (const l of base) { const k = key(l.text), near = c.lines.filter((m) => key(m.text) === k).map((m) => m.start - l.start).sort((x, y) => Math.abs(x) - Math.abs(y))[0]; if (k && near !== undefined && Math.abs(near) < 15) by.push(near); }
  out.push({ r, same: by.length / base.length, letters: [...one].filter((g) => two.has(g)).length / one.size, starts: [c.lines.find((l) => l.text)!.start, base[0].start], off: by.length ? median(by) : null });
} }));
const had = out.filter((o) => !o.why), right = had.filter((o) => o.same >= 0.4), off = right.map((o) => Math.abs(o.off));
console.log('asked', out.length, '| no answer', out.filter((o) => o.why === 'no answer').length, '| has a fitting copy', had.length, '| the same letters', had.filter((o) => o.letters >= 0.6).length, '| the same lines', right.length, '| in time within 0.5 s', off.filter((d) => d <= 0.5).length, ', 1 s', off.filter((d) => d <= 1).length);
for (const o of had) if (!o.r.held) console.log(o.letters.toFixed(2), o.same.toFixed(2), o.starts.map((x: number) => x.toFixed(1)).join(' and '), o.off?.toFixed(2), o.r.got[2], '|', o.r.title.slice(0, 60)); process.exit(0);
