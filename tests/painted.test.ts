import { describe, expect, it } from 'vitest';
import { held, likely, often, painted, PH, PW, strokes, Watch, type Held } from '../src/stage/painted';
import { FLASH, Flashes, shapes } from '../src/stage/flash';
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

describe('small lyrics in the films of Chinese songs', () => {
  // Two short lines of theirs to one of ours, and nothing in between.
  const looks = (y: (i: number) => number | null, still = false) => { const f = Array.from({ length: 34 }, (_, i) => frame(still ? 1 : Math.floor(i / 3), i % 3 === 2 && !still ? null : y(i))); return f.slice(4).map((_, i) => held(f[i], f[i + 1], f[i + 4])); };
  it('are known by coming and going in one place', () => { expect(often(looks(() => 480))).toBe(true); });
  it('are not a sign that stays, nor strokes all over the picture, nor a bare film', () => { expect(often(looks(() => 480, true))).toBe(false); expect(often(looks((i) => [200, 330, 260, 420, 480, 380][Math.floor(i / 3) % 6]))).toBe(false); expect(often(looks(() => null))).toBe(false); });
  it('are looked for in Chinese songs only', () => { expect(likely(Array(8).fill('\u6e2c\u8a66\u6587\u5b57'))).toBe(true); expect(likely(Array(8).fill('\u6e2c\u8a66\u306e\u3082\u3058'))).toBe(false); expect(likely(['only testing', 'these words'])).toBe(false); });
});

describe('where the listener says a song begins', () => {
  const f = { title: 't', artist: 'a', fit: 'hand' as const, credit: null, lines: [{ start: 10, end: 12, text: 'one', words: [{ text: 'one', start: 10, end: 12 }], repeats: 1 }, { start: 20, end: 22, text: 'two', words: null, repeats: 1 }] };
  it('moves every line and word by as much', () => { const by = shiftAt(f, 0, 31.25), g = laid(f, by); expect(by).toBe(21); expect(g.lines.map((l) => l.start)).toEqual([31, 41]); expect(g.lines[0].words![0].start).toBe(31); });
  it('drops what the video left out', () => expect(laid(f, -15).lines.map((l) => l.text)).toEqual(['two']));
});

describe('letters under a flashing lamp', () => {
  const ink = (dark: boolean): Ink => ({ main: [1, 1, 1], quiet: [1, 1, 1], dark, paint: 'bone' });
  it('go dark at most once a second, however fast it flashes, and light again at once', () => {
    let now = ink(false), last = -10; const darkened: number[] = [];
    for (let i = 0; i < 600; i++) { const t = i / 60, want = Math.floor(t * 10) % 2 === 1, next = steady(now, ink(want), t - last); if (!want) expect(next.dark).toBe(false); if (next.dark !== now.dark) { if (next.dark) darkened.push(t); last = t; } now = next; }
    expect(Math.min(...darkened.slice(1).map((t, i) => t - darkened[i]))).toBeGreaterThanOrEqual(STEADY - 0.001);
  });
});

describe('a lamp that flashes', () => {
  const W = 32, room = (light: number, seed: number) => Float32Array.from({ length: W * 18 }, (_, i) => light * (0.4 + 0.6 * Math.abs(Math.sin((i % W) * 0.7 * seed + seed) * Math.cos(Math.floor(i / W) * 0.9 * seed))));
  /** What is said, frame by frame at 30 a second, of these pictures. */
  const says = (f: Float32Array[]) => { const e = new Flashes(); return f.map((p, i) => e.step(i > 0 && f[i - 1] !== p, f[i - 1] ?? null, p, W, i / 30)); };
  const dark = room(0.12, 1), lit = room(0.8, 1), other = room(0.8, 2.3), elsewhere = room(0.12, 2.9), again = (p: Float32Array, n: number) => Array<Float32Array>(n).fill(p);
  it('is no cut, neither on nor off', () => { for (const n of [1, 2, 5]) expect(says([...again(dark, 5), ...again(lit, n), ...again(dark, 10)])).not.toContain('cut'); });
  it('is a cut when it stays on, a moment later', () => expect(says([...again(dark, 5), ...again(lit, 12)]).indexOf('cut')).toBe(5 + Math.ceil(FLASH * 30) + 1 - (Number.isInteger(FLASH * 30) ? 0 : 1)));
  it('is a cut when it goes off somewhere else', () => expect(says([...again(dark, 5), ...again(lit, 2), ...again(elsewhere, 4)]).indexOf('cut')).toBe(7));
  it('is not looked for in a bright shot of something else: that is a cut at once', () => { expect(shapes(dark, other, W)).toBeLessThan(0.2); expect(shapes(dark, lit, W)).toBeGreaterThan(0.6); expect(says([...again(dark, 5), ...again(other, 4)]).indexOf('cut')).toBe(5); });
});
