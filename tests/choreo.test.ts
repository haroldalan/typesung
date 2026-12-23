import { beforeAll, describe, expect, it } from 'vitest';
import type { Line, Look, Song } from '../src/stage/types';
import type { Enter, Exit, Hold, Move, Part } from '../src/stage/choreo';

beforeAll(() => { (globalThis as any).OffscreenCanvas = class { getContext() { return { measureText: (t: string) => ({ width: t.length * 100, actualBoundingBoxLeft: 0, actualBoundingBoxRight: t.length * 100, actualBoundingBoxAscent: 140, actualBoundingBoxDescent: 0 }) }; } }; });
const load = async () => ({ ...(await import('../src/stage/director')), ...(await import('../src/stage/choreo')) });

/** Lines three seconds apart; `rest`: seconds of quiet after a line, by its number. */
function song(texts: string[], rest: Record<number, number> = {}): Song {
  let at = 0;
  return { id: 'x', title: 't', artist: 'a', picture: 'film', lines: texts.map((text, i): Line => { const start = at; at += 3 + (rest[i] ?? 0); return { start, end: start + 2.6, text, words: null, repeats: texts.filter((x) => x === text).length }; }) };
}
const verse = (n: number) => Array.from({ length: 8 }, (_, i) => `verse ${n} line ${i} goes walking slowly beside the road`);
const chorus = ['paper lanterns', 'carry me over the water', 'silver morning', 'hold on till the daylight'];
const pop = [...verse(1), ...chorus, ...verse(2), ...chorus, ...verse(3), ...chorus];
const plan = async (s: Song, look: Look, calm = false) => { const { direct, choreograph } = await load(); const shots = direct(s, look); return { shots, moves: choreograph(s, shots, look, calm) }; };

describe('choreograph', () => {
  it('keeps verses still', async () => {
    for (const look of ['bold', 'cinema'] as Look[]) {
      const { shots, moves } = await plan(song(pop), look);
      moves.forEach((m, i) => { if (shots[i].kind === 'verse') { expect(m.enter).toBe('focus'); expect(m.exit).toBe('fade'); expect(m.drive).toBeLessThanOrEqual(0.1); } });
    }
  });
  it('brings the same words in the same way each time', async () => {
    const { shots, moves } = await plan(song(pop), 'bold');
    for (const t of chorus) expect(new Set(pop.flatMap((x, i) => (x === t && shots[i].kind !== 'verse' ? [moves[i].enter] : []))).size, t).toBeLessThanOrEqual(1);
  });
  it('gives large lines beside each other different entrances', async () => {
    const { shots, moves } = await plan(song(pop), 'bold');
    let pairs = 0;
    for (let i = 1; i < pop.length; i++) if (shots[i].kind !== 'verse' && shots[i - 1].kind !== 'verse' && pop[i] !== pop[i - 1]) { pairs++; expect(moves[i].enter, pop[i]).not.toBe(moves[i - 1].enter); }
    expect(pairs).toBeGreaterThan(3);
  });
  it('opens up each time a chorus comes back', async () => {
    const { shots, moves } = await plan(song(pop), 'bold');
    const t = chorus.find((c) => shots[pop.indexOf(c)].kind !== 'verse')!;
    const drives = pop.flatMap((x, i) => (x === t ? [moves[i].drive] : []));
    expect(drives.length).toBe(3);
    expect(drives[1]).toBeGreaterThan(drives[0]);
    expect(drives[2]).toBeGreaterThan(drives[1]);
  });
  it('is quiet in the quiet look, and calm where less movement was asked for', async () => {
    const soft = await plan(song(pop), 'cinema');
    for (const m of soft.moves) { expect(['focus', 'gather', 'settle']).toContain(m.enter); expect(['fade', 'recede']).toContain(m.exit); }
    const calm = await plan(song(pop), 'bold', true);
    for (const m of calm.moves) expect(m).toMatchObject({ enter: 'focus', hold: 'still', exit: 'fade' });
  });
});

describe('sense', () => {
  it('hears what a line says, and what it denies', async () => {
    const { sense } = await load();
    for (const [t, s] of [['watch it fall', 'fall'], ['a paper bomb', 'break'], ['now stop', 'stop'], ["we can't stop", null], ['never coming down', null], ['walking home', null], ['달려 가', 'run'], ['fallow field', null]] as const) expect(sense(t), t).toBe(s);
  });
});

describe('pose', () => {
  const enters: Enter[] = ['rise', 'drop', 'slam', 'slide', 'gather', 'tip', 'focus', 'settle'];
  const exits: Exit[] = ['fade', 'up', 'down', 'aside', 'knock', 'through', 'scatter', 'fall', 'recede'];
  const parts: Part[] = [-1, 0, 1].flatMap((side) => [0, 0.5, 1].map((order, row) => ({ in: 1, out: 4, order, row, cx: order - 0.5, cy: (row - 1) * 0.15, side })));
  const move = (enter: Enter, exit: Exit): Move => ({ enter, exit, hold: 'still', drive: 1 });
  it('stands every word exactly where it was set, once it is in', async () => {
    const { pose, ARRIVE } = await load();
    const set = { x: 0, y: 0, z: 1, r: 0, rise: 0, blur: 0, a: 1 };
    for (const e of enters) for (const p of parts) for (const soft of [false, true]) for (const t of [1 + ARRIVE[e], 3, 4]) { const now = pose(move(e, 'fade'), p, t, soft); for (const k of Object.keys(set) as (keyof typeof set)[]) expect(now[k], `${e} ${k} at ${t}`).toBeCloseTo(set[k], 9); }
  });
  it('leaves nothing behind', async () => {
    const { pose, LEAVE } = await load();
    for (const x of exits) for (const p of parts) expect(pose(move('rise', x), p, 4 + LEAVE + 1e-6).a, x).toBe(0);
  });
  it('never jumps: every part of every move is continuous', async () => {
    const { pose, LEAVE } = await load();
    const all = [...enters.map((e) => move(e, 'fade')), ...exits.map((x) => move('rise', x))];
    for (const m of all) for (const p of parts) {
      let worst = 0, at = '';
      // A millisecond at a time, while it comes in and while it goes; between the two it stands (above).
      for (const [from, to] of [[1.001, 1.9], [3.99, 4 + LEAVE]]) {
        let was = pose(m, p, from);
        for (let t = from + 0.001; t < to; t += 0.001) {
          const now = pose(m, p, t);
          if (now.a > 0.02 && was.a > 0.02) for (const k of ['x', 'y', 'z', 'r', 'rise'] as const) { const d = Math.abs(now[k] - was[k]); if (d > worst) { worst = d; at = `${k} at ${t.toFixed(3)}`; } }
          was = now;
        }
      }
      expect(worst, `${m.enter}-${m.exit} ${at}`).toBeLessThan(0.03);
    }
  });
  it('comes in from its own side, never across the picture', async () => {
    const { pose } = await load();
    for (const p of parts) if (p.side) { expect(Math.sign(pose(move('slide', 'fade'), p, 1.05).x)).toBe(p.side); expect(Math.sign(pose(move('rise', 'aside'), p, 4.2).x)).toBe(p.side); }
  });
  it('moves little enough while it is up to be read', async () => {
    const { held } = await load();
    for (const hold of ['still', 'push', 'part', 'track'] as Hold[]) for (const l of [0, 0.5, 1]) { const h = held({ ...move('rise', 'fade'), hold }, l, 1, 0.2); expect(h.z).toBeLessThan(1.06); expect(Math.abs(h.x) + Math.abs(h.y)).toBeLessThan(0.025); }
  });
});

it('never leaves an opening bracket on its own', async () => {
  const { wordsOf } = await import('../src/stage/typeset');
  for (const t of ['「さよなら」だけだった', '月が「きれい」だった', '『紙の月』を見た']) { const w = wordsOf(t); expect(w.join('')).toBe(t); for (const x of w) { expect(x).toMatch(/\p{L}/u); expect(x).not.toMatch(/[\p{Ps}\p{Pi}]$/u); } }
});
