// Every site's answer is kept in shots/score/kept, so that before and after are asked the same.
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const KEPT = 'shots/score/kept/';
/** `gap`: ms between two questions to YouTube Music, which hangs when asked for hundreds of songs in a row: MUSIC=1 to ask it at all. */
export function keep(gap = 0) {
  const real = globalThis.fetch, state = { asked: 0, missed: 0 }, busy: Record<string, number> = {}; let next = 0; fs.mkdirSync(KEPT, { recursive: true });
  globalThis.fetch = (async (url: any, init: any) => {
    const u = String(url?.url ?? url), key = KEPT + createHash('sha1').update(u + (typeof init?.body === 'string' ? init.body : '')).digest('hex'), music = u.includes('music.youtube.com');
    if (fs.existsSync(key)) { const k = JSON.parse(fs.readFileSync(key, 'utf8')); return new Response(k.body, { status: k.status }); }
    if (process.env.KEPT_ONLY || (music && !process.env.MUSIC)) { state.missed++; throw new Error('not kept'); }
    const host = new URL(u).host; while ((busy[host] ?? 0) >= 5) await new Promise((r) => setTimeout(r, 50));
    busy[host] = (busy[host] ?? 0) + 1; state.asked++;
    if (music && gap) { const at = Math.max(Date.now(), next); next = at + gap; await new Promise((r) => setTimeout(r, at - Date.now())); }
    try { const r = await real(u, { ...init, signal: AbortSignal.timeout(20000) }), body = await r.text(); if (r.status === 200 || r.status === 404) fs.writeFileSync(key, JSON.stringify({ u, status: r.status, body: r.status === 200 ? body : 'null' })); return new Response(r.status === 404 ? 'null' : body, { status: r.status }); } catch (e) { state.missed++; throw e; } finally { busy[host]--; }
  }) as any;
  return state;
}
