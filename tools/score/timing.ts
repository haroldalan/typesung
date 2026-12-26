// Do the words come when they are sung? For the videos most people play (popular.json) whose line-up with their song's release is known (lineup.json, asked of
// YouTube Music by a listener signed in), the lines as a listener who is not signed in gets them, against the release's own lines laid where the video plays them.
//   npx esbuild tools/score/timing.ts --bundle --platform=node --format=esm --packages=external --outfile=.live/timing.mjs && MUSIC=1 node .live/timing.mjs shots/score/timing.json
// Sites' answers are kept (kept.ts). FILE=1: with the file of line-ups that is shipped, as listeners have it.
import fs from 'node:fs';
import { keep } from './kept';
import { find } from '../../src/background/find';
import { alike, fitToCaptions, median } from '../../src/shared/fit';
import type { Align } from '../../src/shared/align';
const state = keep(Number(process.env.GAP ?? 0));
const lineup = JSON.parse(fs.readFileSync('tools/score/lineup.json', 'utf8')), list = JSON.parse(fs.readFileSync('tools/score/popular.json', 'utf8'));
const rows: any[] = [], queue = list.filter((v: any) => lineup[v.id]), t0 = Date.now(), until = Number(process.env.SECS ?? 100) * 1000;
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length && Date.now() - t0 < until) { const v = queue.shift(), l = lineup[v.id];
  const info = { id: v.id, title: v.title, author: v.by, seconds: v.seconds, category: 'Music', live: false, artistChannel: true, captions: [] } as any;
  const align: Align | null = l?.seg?.length ? { song: l.song, seconds: l.len, stretches: l.seg.map(([video, song, length]: number[]) => ({ video: video / 1000, song: song / 1000, length: length / 1000 })) } : null;
  const missed = state.missed, ask = (a: Align | null) => find(info, null, { align: a, bare: !process.env.FILE }).catch(() => ({ none: 'error' })) as Promise<any>;
  const now = await ask(null), best = align ? await ask(align) : null, truth = best?.found?.fit === 'aligned' ? best.found.lines : null, row: any = { id: v.id, held: v.held, ask: v.ask, title: v.title, views: v.views, kind: l?.kind ?? null, known: !!align, pieces: l?.seg?.length ?? 0, fit: now.found?.fit ?? null, truth: !!truth, words: now.found ? now.found.lines.filter((x: any) => x.words?.length).length / now.found.lines.length : 0, hush: state.missed > missed };
  if (now.found && truth) {
    const ours = now.found.lines, by = fitToCaptions(ours, truth, true);
    // Lines that cannot be told apart by reading: each against the nearest that reads alike.
    const near = ours.map((o: any, i: number) => { if (by && by[i] !== null) return by[i]!; const c = truth.filter((t: any) => alike(t.text, o.text) > 0.8).map((t: any) => t.start - o.start); return c.length ? c.reduce((a: number, b: number) => (Math.abs(b) < Math.abs(a) ? b : a)) : null; });
    const known = near.filter((d: number | null): d is number => d !== null);
    row.read = known.length / ours.length; if (known.length >= 4) { row.off = +median(known).toFixed(2); row.late = +median(known.map(Math.abs)).toFixed(2); row.wrong = +(known.filter((d: number) => Math.abs(d) > 1).length / known.length).toFixed(2); }
  }
  rows.push(row);
} }));
rows.sort((a, b) => list.findIndex((v: any) => v.id === a.id) - list.findIndex((v: any) => v.id === b.id));
fs.writeFileSync(process.argv[2], JSON.stringify(rows, null, 1));
for (const [name, r] of [['open', rows.filter((r) => !r.held)], ['held back', rows.filter((r) => r.held)]] as [string, any[]][]) {
  const m = r.filter((x) => x.late !== undefined), n = (f: (x: any) => boolean) => `${m.filter(f).length} (${Math.round((100 * m.filter(f).length) / Math.max(1, m.length))}%)`;
  console.log(name.padEnd(10), r.length, 'videos | come up', r.filter((x) => x.fit).length, '| line-up known', r.filter((x) => x.known).length, '| measured', m.length, '| within 0.3 s', n((x) => x.late <= 0.3), '| 0.3 to 1 s', n((x) => x.late > 0.3 && x.late <= 1), '| over 1 s', n((x) => x.late > 1), '| could come up by the line-up', r.filter((x) => !x.fit && x.truth).length);
}
console.log('asked', state.asked, 'not answered', state.missed, 'left', queue.length, Math.round((Date.now() - t0) / 1000) + ' s'); process.exit(0);
