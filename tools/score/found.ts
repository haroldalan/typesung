// Does the finder find lyrics for the videos most people play (popular.json)? The finder itself runs here, without a browser: what a
// listener who is not signed in gets, before captions. Every site's answer is kept in shots/score/kept, so that before and after are asked the same.
//   npx esbuild tools/score/found.ts --bundle --platform=node --format=esm --packages=external --outfile=.live/found.mjs && node .live/found.mjs shots/score/before.json
import fs from 'node:fs'; import { createHash } from 'node:crypto';
import { find } from '../../src/background/find';
import { readTitle } from '../../src/shared/names';
const KEPT = 'shots/score/kept/', real = globalThis.fetch; fs.mkdirSync(KEPT, { recursive: true });
let asked = 0; const busy: Record<string, number> = {};
globalThis.fetch = (async (url: any, init: any) => {
  const u = String(url?.url ?? url), key = KEPT + createHash('sha1').update(u + (typeof init?.body === 'string' ? init.body : '')).digest('hex');
  if (fs.existsSync(key)) { const k = JSON.parse(fs.readFileSync(key, 'utf8')); return new Response(k.body, { status: k.status }); }
  // YouTube Music hangs when asked for hundreds of songs in a row: MUSIC=1 to ask it anyway.
  if (process.env.KEPT_ONLY || (u.includes('music.youtube.com') && !process.env.MUSIC)) throw new Error('not kept');
  const host = new URL(u).host; while ((busy[host] ?? 0) >= 5) await new Promise((r) => setTimeout(r, 50));
  busy[host] = (busy[host] ?? 0) + 1; asked++;
  try { const r = await real(u, { ...init, signal: AbortSignal.timeout(20000) }), body = await r.text(); if (r.status === 200 || r.status === 404) fs.writeFileSync(key, JSON.stringify({ u, status: r.status, body: r.status === 200 ? body : 'null' })); return new Response(r.status === 404 ? 'null' : body, { status: r.status }); } finally { busy[host]--; }
}) as any;
const list = JSON.parse(fs.readFileSync('tools/score/popular.json', 'utf8')), rows: any[] = [], queue = [...list], t0 = Date.now(), until = Number(process.env.SECS ?? 90) * 1000;
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length && Date.now() - t0 < until) { const v = queue.shift();
  const info = { id: v.id, title: v.title, author: v.by, seconds: v.seconds, category: 'Music', live: false, artistChannel: true, captions: [] } as any;
  const a: any = await find(info, null, {}).catch((e) => ({ none: 'error ' + String(e).slice(0, 80) })), n = readTitle(v.title, v.by);
  rows.push({ ...v, fit: a.found?.fit ?? null, offer: !!a.offer, none: a.none ?? (a.found ? null : JSON.stringify(a).slice(0, 60)), unsure: !!a.unsure, got: a.found ? [a.found.title, a.found.artist, a.found.credit?.name, a.found.lines[0]?.start] : a.offer ? [a.offer.title, a.offer.artist, a.offer.credit?.name] : null, names: n.names.map((x) => [x.title, ...x.artists.slice(0, 3)]), altered: n.altered, not: n.not });
} }));
rows.sort((a, b) => list.findIndex((v: any) => v.id === a.id) - list.findIndex((v: any) => v.id === b.id));
fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
for (const [name, r] of [['open', rows.filter((r) => !r.held)], ['held back', rows.filter((r) => r.held)]] as [string, any[]][]) { const p = (n: number) => `${n} (${Math.round((100 * n) / r.length)}%)`; console.log(name.padEnd(10), r.length, 'videos | come up', p(r.filter((x) => x.fit).length), '| by ear', p(r.filter((x) => x.offer).length), '| nothing', p(r.filter((x) => !x.fit && !x.offer).length), '| a site did not answer', r.filter((x) => x.unsure).length); }
console.log('asked', asked, 'left', queue.length, Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(0);
