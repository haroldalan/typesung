// Does the finder find lyrics for the videos most people play (popular.json)? The finder itself runs here, without a browser: what a
// listener who is not signed in gets, before captions. Every site's answer is kept in shots/score/kept, so that before and after are asked the same.
// LIST=shots/x.json: another list. GAP: ms between two questions to YouTube Music.
//   npx esbuild tools/score/found.ts --bundle --platform=node --format=esm --packages=external --outfile=.live/found.mjs && node .live/found.mjs shots/score/before.json
import fs from 'node:fs';
import { keep } from './kept';
import { find } from '../../src/background/find';
import { readTitle } from '../../src/shared/names';
const state = keep(Number(process.env.GAP ?? 0));
const list = JSON.parse(fs.readFileSync(process.env.LIST ?? 'tools/score/popular.json', 'utf8')), rows: any[] = [], queue = [...list], t0 = Date.now(), until = Number(process.env.SECS ?? 90) * 1000;
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length && Date.now() - t0 < until) { const v = queue.shift();
  const info = { id: v.id, title: v.title, author: v.by, seconds: v.seconds, category: 'Music', live: false, artistChannel: true, captions: [] } as any;
  const a: any = await find(info, null, {}).catch((e) => ({ none: 'error ' + String(e).slice(0, 80) })), n = readTitle(v.title, v.by);
  rows.push({ ...v, fit: a.found?.fit ?? null, offer: !!a.offer, none: a.none ?? (a.found ? null : JSON.stringify(a).slice(0, 60)), unsure: !!a.unsure, got: a.found ? [a.found.title, a.found.artist, a.found.credit?.name, a.found.lines[0]?.start] : a.offer ? [a.offer.title, a.offer.artist, a.offer.credit?.name] : null, names: n.names.map((x) => [x.title, ...x.artists.slice(0, 3)]), altered: n.altered, not: n.not });
} }));
rows.sort((a, b) => list.findIndex((v: any) => v.id === a.id) - list.findIndex((v: any) => v.id === b.id));
fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
for (const [name, r] of [['open', rows.filter((r) => !r.held)], ['held back', rows.filter((r) => r.held)]] as [string, any[]][]) { const p = (n: number) => `${n} (${Math.round((100 * n) / r.length)}%)`; console.log(name.padEnd(10), r.length, 'videos | come up', p(r.filter((x) => x.fit).length), '| by ear', p(r.filter((x) => x.offer).length), '| nothing', p(r.filter((x) => !x.fit && !x.offer).length), '| a site did not answer', r.filter((x) => x.unsure).length); }
console.log('asked', state.asked, 'left', queue.length, Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(0);
