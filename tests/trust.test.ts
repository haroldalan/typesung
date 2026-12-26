import { describe, expect, it } from 'vitest';
import { SLOW, Trust } from '../entrypoints/matte/trust';
import { boxed } from '../src/stage/grid';

describe('the better finder of people', () => {
  const run = (ms: (i: number) => number, n = 300) => { const t = new Trust(); for (let i = 0; i < n; i++) { const v = t.took(ms(i)); if (v !== 'keep') return v; } return 'keep'; };
  it('is let go where it is slow, but not for its first frames or a hiccup', () => { expect(run(() => SLOW + 4)).toBe('slow'); expect(run((i) => (i < 3 ? 400 : i % 10 ? 12 : 200))).toBe('keep'); });
  it('is let go within ten frames where the whole film would stutter', () => { expect(run(() => 150, 10)).toBe('slow'); expect(run((i) => (i % 5 ? 150 : 12), 12)).toBe('keep'); });
  it('is let go at once when it gives no numbers', () => expect(new Trust().saw(0.4, () => 0, true)).toBe('broken'));
  const blind = (small: number, n: number) => { const t = new Trust(), out: string[] = []; for (let i = 0; i < n; i++) out.push(t.saw(0, () => small, false)); return out; };
  it('that loses everybody forgets first, and is let go if that does not help', () => { const v = blind(0.3, 12); expect(v.indexOf('forget')).toBe(5); expect(v.indexOf('broken')).toBe(11); });
  it('may see nobody where the small one sees nobody either, or only a hedge', () => { expect(new Set(blind(0, 40))).toEqual(new Set(['keep'])); expect(new Set(blind(0.08, 40))).toEqual(new Set(['keep'])); });
  it('is shown a film of any shape unsqueezed', () => { expect(boxed(16 / 9)).toEqual([0, 0, 1, 1]); const [x, y, w, h] = boxed(2.4); expect([x, w]).toEqual([0, 1]); expect((w * 16) / (h * 9)).toBeCloseTo(2.4); expect(y * 2 + h).toBeCloseTo(1); const tall = boxed(9 / 16); expect((tall[2] * 16) / (tall[3] * 9)).toBeCloseTo(9 / 16); });
});
