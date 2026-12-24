import { describe, expect, it } from 'vitest';
import { ARRIVE, drift, enter, leave, leaving, REST, type Part, type Pose } from '../src/stage/choreo';
import type { Enter } from '../src/stage/kits';

const hows: Enter[] = ['punch', 'rise', 'rush', 'flash', 'breathe', 'develop'];
const parts: Part[] = [0, 3, 7].flatMap((j) => [-1, 1].map((way) => ({ j, n: 8, dx: (j - 3.5) * 0.05, tall: 0.2, way, luck: j / 8 })));

describe('enter', () => {
  it('shows nothing before a word is sung', () => { for (const h of hows) for (const p of parts) expect(enter(h, p, -0.01).a, h).toBe(0); });
  it('stands every letter exactly where it was set, once it is in', () => { for (const h of hows) for (const p of parts) for (const s of [ARRIVE[h], 2]) expect(enter(h, p, s), h).toEqual(REST); });
  it('settles: nothing jumps in its last tenth of a second', () => {
    for (const h of hows) for (const p of parts) { const was = enter(h, p, ARRIVE[h] - 1e-3); for (const k of ['x', 'y', 'z', 'r', 'sunk'] as (keyof Pose)[]) expect(Math.abs(was[k] - REST[k]), `${h} ${k}`).toBeLessThan(0.01); expect(was.a, h).toBeGreaterThan(0.95); }
  });
  it('can be read soon: half there within a third of a second', () => { for (const h of hows) for (const p of parts) if (p.j === 0) expect(enter(h, p, 0.36).a, h).toBeGreaterThan(0.3); });
  it('rushes in from its own side', () => { for (const p of parts) expect(Math.sign(enter('rush', p, 0.05).x)).toBe(p.way); });
});
describe('leave', () => {
  it('leaves nothing behind', () => { for (const h of hows) for (const rest of [true, false]) for (const p of parts) expect(leave(h, rest, p, leaving(h, rest) + 1e-6).a, h).toBe(0); });
  it('makes way at once where another card follows', () => { for (const h of hows) expect(leaving(h, false)).toBeLessThanOrEqual(0.12); });
  it('does nothing before its time', () => { for (const h of hows) expect(leave(h, true, parts[0], 0)).toEqual(REST); });
});
it('drifts too slowly to be noticed', () => { expect(drift(3, true)).toBeLessThan(1.06); expect(drift(0, true)).toBe(1); });
