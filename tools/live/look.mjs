// node tools/live/look.mjs <videoId> <second> <shift> <frames> <gapMs> [look]: opens a song, shows its lyrics from
// `shift` seconds later over the picture at `second`, and lays the frames on one sheet: shots/<id>-<shift>.jpg
import { execFileSync } from 'node:child_process';
const [id, at = '10', shift = '0', n = '9', gap = '1400', look = 'auto'] = process.argv.slice(2);
const run = async (body) => { const r = await (await fetch('http://127.0.0.1:9555/', { method: 'POST', body })).json(); if (!r.ok) throw new Error(r.error); return r.out; };
await run(`const pg=await browser.newPage(); await pg.goto('chrome-extension://'+state.ext+'/matte.html'); await pg.evaluate((l)=>chrome.storage.sync.set({settings:{on:true,look:l,readings:true}}),'${look}'); await pg.close(); await page.bringToFront(); return 1`);
console.log(execFileSync('node', ['tools/live/song.mjs', id, '0']).toString().slice(0, 260).trim());
await run(`await page.evaluate((s,t)=>{document.documentElement.dataset.lvShift=s;const v=document.querySelector('video');v.currentTime=t;v.play()},'${shift}',${at}); await sleep(1800); return 1`);
console.log(execFileSync('node', ['tools/lab/frames.mjs', `${id}-${shift}`, n, gap]).toString().split('\n').map((l) => l.slice(0, 150)).join('\n'));
