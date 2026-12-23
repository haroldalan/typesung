// node tools/live/steady.mjs <videoId> [from] [seconds]: plays a song and counts what its lines do while they are up:
// how often each is set differently, moves, changes sides with the people, changes colour, or lies on a face.
import { execFileSync } from 'node:child_process';
const [id, from = '8', secs = '34'] = process.argv.slice(2);
console.log(execFileSync('node', ['tools/live/song.mjs', id]).toString().slice(0, 170));
const body = `return await page.evaluate(async()=>{const v=document.querySelector('video');v.currentTime=${from};v.play();await new Promise(r=>setTimeout(r,1500));const out=[];const t0=performance.now();while(performance.now()-t0<${secs}*1000){const p=JSON.parse(document.documentElement.dataset.lvPeek??'null');if(p?.t!=null)out.push([p.t,p.scenes,p.fps,p.matte,p.faces]);await new Promise(r=>setTimeout(r,200));}return out;})`;
const d = await (await fetch('http://127.0.0.1:9555/', { method: 'POST', body })).json(); if (!d.ok) throw new Error(d.error);
const L = {};
for (const [t, scenes] of d.out) for (const x of scenes.split(' ').filter(Boolean)) {
  const [key, kind, at, side, ink, face] = x.split(':'), [set, spot] = at.split('@');
  const l = (L[key] ??= { kind, from: t, sets: [], spots: [], sides: [], inks: [], face: 0, n: 0 });
  l.to = t; l.n++; if (+face > 20) l.face++;
  for (const [list, v] of [[l.sets, set], [l.spots, spot], [l.sides, side], [l.inks, ink]]) if (list.at(-1) !== v) list.push(v);
}
const all = Object.entries(L), sum = (f) => all.reduce((a, [, l]) => a + f(l), 0), last = d.out.at(-1);
for (const [k, l] of all) console.log(`${k.padStart(5)} ${l.kind.padEnd(7)} ${(l.to - l.from).toFixed(1)}s ${l.sets.join('>')} @${l.spots.join('>')} ${l.sides.join('>')} ${l.inks.join('>')} face ${l.face}/${l.n}`);
console.log(`lines ${all.length} | resettings ${sum((l) => l.sets.length - 1)} | moves ${sum((l) => l.spots.length - 1)} | side changes ${sum((l) => l.sides.length - 1)} | colour changes ${sum((l) => l.inks.length - 1)} | on a face ${Math.round((100 * sum((l) => l.face)) / Math.max(1, sum((l) => l.n)))}% of the time | large ${all.filter(([, l]) => l.kind !== 'verse').length} | ${Math.round(last?.[2])} fps, people ${Math.round(last?.[3])} ms, faces ${Math.round(last?.[4])} ms`);
