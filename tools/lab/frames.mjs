// node tools/lab/frames.mjs <name> <count> <gap ms>: photographs the running stage, as one contact sheet.
import { execFileSync } from 'node:child_process';
const [name = 'f', n = '6', gap = '700'] = process.argv.slice(2);
const root = new URL('../../', import.meta.url).pathname;
const res = await fetch('http://127.0.0.1:9555/', { method: 'POST', body: `const out=[];for(let i=0;i<${n};i++){const t0=Date.now();await page.screenshot({path:root+'/shots/${name}-'+i+'.jpg',type:'jpeg',quality:82,captureBeyondViewport:false});out.push(await page.evaluate(()=>window.__st?.peek?.()??JSON.parse(document.documentElement.dataset.lvPeek??'null')));await sleep(Math.max(0,${gap}-(Date.now()-t0)));}return out.map(o=>o&&(o.t==null?o:{t:+o.t.toFixed(1),s:o.scenes,ppl:+o.people.toFixed(2),sure:+o.sure.toFixed(2),fps:Math.round(o.fps),ms:+o.frame.toFixed(1),mt:Math.round(o.matte),fc:Math.round(o.faces),res:o.res,tier:o.tier,fit:o.fit,look:o.look,pic:o.pic}));` });
const d = await res.json(); if (!d.ok) { console.error(d.error); process.exit(1); }
for (const o of d.out) console.log(JSON.stringify(o));
const files = Array.from({ length: Number(n) }, (_, i) => ['-i', `${root}shots/${name}-${i}.jpg`]).flat();
const cols = Number(n) > 4 ? 3 : 2; const rows = Math.ceil(Number(n) / cols);
const lay = Array.from({ length: Number(n) }, (_, i) => `[${i}:v]scale=560:-2[s${i}]`).join(';');
const grid = Array.from({ length: Number(n) }, (_, i) => { const c = i % cols, r = Math.floor(i / cols); const x = c ? Array.from({ length: c }, (_, k) => `w${k}`).join('+') : '0'; const y = r ? Array.from({ length: r }, (_, k) => `h${k * cols}`).join('+') : '0'; return `${x}_${y}`; }).join('|');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...files, '-filter_complex', `${lay};${Array.from({ length: Number(n) }, (_, i) => `[s${i}]`).join('')}xstack=inputs=${n}:layout=${grid}:fill=black`, '-q:v', '4', `${root}shots/${name}.jpg`]);
console.log(`${root}shots/${name}.jpg`); void rows;
