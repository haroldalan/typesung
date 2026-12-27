import { describe, expect, it } from 'vitest';
import { drive } from '../src/stage/ears';

/** Nine seconds of the top end, 50 looks a second: a hit wherever `at` says, dying away. */
const top = (at: (i: number) => boolean, bed = 0.3) => { let v = 0; return Array.from({ length: 450 }, (_, i) => { v = at(i) ? 0.3 : v * 0.7; return bed + v; }); };
const luck = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

describe('the beat of a song', () => {
  it('is strong where the drums come evenly', () => expect(drive(top((i) => i % 24 === 0))).toBeGreaterThan(0.7));
  it('is weak where hits fall anyhow', () => { const r = luck(7); expect(drive(top(() => r() < 1 / 24))).toBeLessThan(0.35); });
  it('is none where a voice holds, or nothing is heard', () => { expect(drive(top(() => false))).toBe(0); expect(drive(new Array(450).fill(0))).toBe(0); expect(drive([])).toBe(0); });
});
