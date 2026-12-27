import { describe, expect, it } from 'vitest';
import { Steady, apply, back, STILL, TH, chain, Tracker, TW, type Cam } from '../src/stage/track';

/** A made-up scene with shapes of several sizes, looked at through a camera. */
const scene = (x: number, y: number) => 0.5 + 0.18 * Math.sin(x * 9 + 2 * Math.sin(y * 5)) + 0.14 * Math.sin(y * 13 + x * 4) + 0.1 * Math.sin(x * 23 - y * 17);
function seen(cam: Cam, somebody?: (x: number, y: number) => number | null): Float32Array {
  const b = back(cam), d = new Float32Array(TW * TH);
  for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { const x = (i + 0.5 - TW / 2) / TH, y = (j + 0.5 - TH / 2) / TH, [u, v] = apply(b, x, y); d[j * TW + i] = somebody?.(x, y) ?? scene(u, v); }
  return d;
}
const run = (step: Cam, frames: number, who?: (k: number) => (x: number, y: number) => number | null) => {
  const t = new Tracker(); let real = STILL, told = STILL; t.step(seen(real, who?.(0)));
  for (let k = 1; k <= frames; k++) { real = chain(real, step); told = chain(told, t.step(seen(real, who?.(k)))); }
  return { real, told };
};
const near = (a: Cam, b: Cam, d: number) => { for (const [x, y] of [[-0.6, -0.3], [0.6, 0.3], [0, 0]]) { const p = apply(a, x, y), q = apply(b, x, y); expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(d); } };

describe('the camera', () => {
  it('undoes itself', () => near(chain({ x: 0.2, y: -0.1, s: 1.3, r: 0.2 }, back({ x: 0.2, y: -0.1, s: 1.3, r: 0.2 })), STILL, 1e-9));
  it('is followed as it pans', () => { const { real, told } = run({ x: 0.02, y: -0.006, s: 1, r: 0 }, 20); near(real, told, 0.012); });
  it('is followed as it pushes in and turns', () => { const { real, told } = run({ x: 0.003, y: 0, s: 1.008, r: 0.004 }, 24); near(real, told, 0.012); });
  it('stands still when the picture does', () => { const { told } = run(STILL, 10); expect(told).toEqual(STILL); });
  it('is not taken in by somebody walking through', () => {
    const { real, told } = run({ x: 0.006, y: 0, s: 1, r: 0 }, 16, (k) => (x, y) => { const c = -0.5 + k * 0.05; return Math.abs(x - c) < 0.22 && y > -0.3 ? 0.5 + 0.4 * Math.sin((x - c) * 40) * Math.sin(y * 30) : null; });
    near(real, told, 0.02);
  });
});

describe('words after the camera', () => {
  const PX = 1080, way = (cams: Cam[]) => { const s = new Steady(); return cams.map((c) => s.step(c, 1 / 24)); };
  const noise = (i: number) => Math.sin(i * 2.9) * 0.6 + Math.sin(i * 1.7 + 1) * 0.4;
  it('stand quite still while a hand trembles', () => { for (const c of way(Array.from({ length: 120 }, (_, i) => ({ x: noise(i) * 0.01, y: noise(i + 40) * 0.01, s: 1 + noise(i + 9) * 0.01, r: noise(i + 3) * 0.01 })))) { expect(Math.abs(c.x)).toBe(0); expect(Math.abs(c.y)).toBe(0); expect(c.s).toBe(1); expect(Math.abs(c.r)).toBe(0); } });
  it('go where a pan goes, without a jerk, though it trembles', () => {
    const p = way(Array.from({ length: 96 }, (_, i) => ({ x: i * 0.005 + noise(i) * 0.004, y: 0, s: 1, r: 0 }))).map((c) => c.x * PX);
    expect(p[95]).toBeGreaterThan(95 * 0.005 * PX * 0.75);
    for (let i = 2; i < p.length; i++) { expect(p[i] - p[i - 1]).toBeGreaterThanOrEqual(0); expect(Math.abs(p[i] - 2 * p[i - 1] + p[i - 2])).toBeLessThan(1.5); }
  });
  it('begin afresh after a cut', () => { const s = new Steady(); for (let i = 0; i < 30; i++) s.step({ x: i * 0.02, y: 0, s: 1, r: 0 }, 1 / 24); s.forget(); expect(s.step({ x: 0, y: 0, s: 1, r: 0 }, 1 / 24)).toEqual({ x: 0, y: 0, s: 1, r: 0 }); });
});
