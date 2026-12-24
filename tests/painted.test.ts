import { describe, expect, it } from 'vitest';
import { held, painted, PH, PW, strokes, Watch, type Held } from '../src/stage/painted';
import { laid, shiftAt } from '../src/shared/byhand';
import { steady, STEADY, type Ink } from '../src/stage/ink';

/** A grey film frame: a wall that shifts a little, and thin strokes where `at` says. */
const frame = (seed: number, y: number | null, wall = 60) => {
  const g = new Uint8Array(PW * PH).fill(wall);
  if (y !== null) for (let k = 0; k < 40; k++) { const x = 200 + ((k * 13 + seed * 7) % 500); for (let j = 0; j < 20; j++) for (let i = 0; i < 3; i++) g[(y + j) * PW + x + i] = 240; }
  return strokes(g);
};
const line = (seed: number, y: number | null, next: number | null = y): Held => held(frame(seed, y), frame(seed, y), frame(seed + 1, next));

describe('lyrics painted into the film', () => {
  it('are known by holding with each line, in one place', () => { const ls = [1, 2, 3, 4].map((s) => line(s, 480)); expect(painted(ls.slice(0, 2))).toBe(false); expect(painted(ls.slice(0, 3))).toBe(true); });
  it('are not a sign that stays from line to line', () => { const still = frame(1, 480); expect(painted(Array.from({ length: 8 }, () => held(still, still, still)))).toBe(false); });
  it('are not strokes that turn up somewhere else each time', () => expect(painted([60, 160, 260, 360, 460, 110, 210, 310].map((y, s) => line(s, y)))).toBe(false));
  it('are not in a bare film', () => expect(painted(Array.from({ length: 8 }, (_, s) => line(s, null)))).toBe(false));
  it('are looked for line by line as the song runs, and not for ever', () => {
    const sung = Array.from({ length: 40 }, (_, i) => ({ start: i * 3, end: i * 3 + 2.8 }));
    const run = (y: number | null) => { const w = new Watch(sung); let t = 0; (w as any).grab = () => frame(Math.floor(t / 3), y); for (; t < 119; t += 0.15) if (w.look(null as any, t)) return t; return w.done; };
    expect(run(480)).toBeLessThan(15); expect(run(null)).toBe(true);
  });
});

describe('where the listener says a song begins', () => {
  const f = { title: 't', artist: 'a', fit: 'hand' as const, credit: null, lines: [{ start: 10, end: 12, text: 'one', words: [{ text: 'one', start: 10, end: 12 }], repeats: 1 }, { start: 20, end: 22, text: 'two', words: null, repeats: 1 }] };
  it('moves every line and word by as much', () => { const by = shiftAt(f, 0, 31.25), g = laid(f, by); expect(by).toBe(21); expect(g.lines.map((l) => l.start)).toEqual([31, 41]); expect(g.lines[0].words![0].start).toBe(31); });
  it('drops what the video left out', () => expect(laid(f, -15).lines.map((l) => l.text)).toEqual(['two']));
});

describe('letters under a flashing lamp', () => {
  const ink = (dark: boolean): Ink => ({ main: [1, 1, 1], quiet: [1, 1, 1], dark, paint: 'bone' });
  it('turn at most once a second, however fast it flashes', () => {
    let now = ink(false), last = -10; const turns: number[] = [];
    for (let i = 0; i < 600; i++) { const t = i / 60, next = steady(now, ink(Math.floor(t * 10) % 2 === 1), t - last); if (next.dark !== now.dark) { turns.push(t); last = t; } now = next; }
    expect(Math.min(...turns.slice(1).map((t, i) => t - turns[i]))).toBeGreaterThanOrEqual(STEADY - 0.001);
  });
});
