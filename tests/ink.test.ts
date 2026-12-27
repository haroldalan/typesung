import { strongest } from '../src/stage/colour';
import { describe, expect, it } from 'vitest';
import { APART, dimmed, luma, mix, plain, ripe, type Place, type RGB } from '../src/stage/ink';
import { hsl } from '../src/stage/colour';

const palette = [{ h: 180, much: 0.2 }, { h: 345, much: 0.1 }];
const place = (light: number, busy = 0.03, colour: RGB = [light, light, light]): Place => ({ light, busy, colour, palette });

describe('mix', () => {
  it('can be read on anything, in every paint', () => {
    for (const paint of ['tint', 'glow', 'bone'] as const) for (const duo of [true, false]) for (const busy of [0, 0.1, 0.3]) for (let l = 0; l <= 1; l += 0.05) {
      const p = place(l, busy), ink = mix(p, paint, duo, null), behind = l * (1 - dimmed(ink, p));
      for (const c of [ink.main, ink.quiet]) expect(Math.abs(luma(c) - behind), `${paint} on ${l.toFixed(2)}, busy ${busy}`).toBeGreaterThan(APART * 0.5);
    }
  });
  it('is dark only on a bright, calm wall', () => { expect(mix(place(0.8), 'bone', false, null).dark).toBe(true); expect(mix(place(0.5, 0.2), 'tint', false, null).dark).toBe(false); expect(mix(place(0.2), 'tint', false, null).dark).toBe(false); });
  it('takes a colour of the shot, and not the one it stands on', () => {
    const on = mix(place(0.3, 0.03, hsl(182, 0.8, 0.3)), 'tint', false, null);
    expect(on.main[0]).toBeGreaterThan(on.main[1]);
  });
  it('keeps its colour while it can be read, and gives it up when it cannot', () => {
    const a = mix(place(0.2), 'tint', false, null);
    expect(mix({ ...place(0.25), palette: [{ h: 90, much: 0.3 }] }, 'tint', false, a)).toBe(a);
    expect(mix(place(0.9), 'tint', false, a)).not.toBe(a);
    const dark = mix(place(0.85), 'tint', false, null);
    expect(mix(place(0.45, 0.15), 'tint', false, dark).dark).toBe(false);
  });
});
describe('the song has one colour', () => {
  it('in every shot, a grey one too, and none where it would stand on itself', () => {
    const hueOf = (c: RGB) => c[0] > c[2] ? 'warm' : 'cold';
    for (const h of [180, 220, 300]) expect(hueOf(mix({ ...place(0.2), palette: [{ h, much: 0.2 }] }, 'tint', false, null, 10).main)).toBe('warm');
    expect(mix({ ...place(0.2), palette: [] }, 'tint', false, null, 10).paint).toBe('tint');
    const white = mix(place(0.2), 'bone', false, null); expect(mix({ ...place(0.2), palette: [] }, 'tint', false, white, 10).paint).toBe('tint');
    expect(mix(place(0.3, 0.03, hsl(12, 0.8, 0.3)), 'tint', false, null, 10).paint).toBe('bone');
  });
});
describe('one bright spot', () => {
  const place = { light: 0.25, colour: [0.25, 0.25, 0.25] as [number, number, number], busy: 0.05, palette: [{ h: 240, much: 0.1 }] };
  it('under one word is reckoned with: paler ink, and more taken from the light', () => {
    const a = mix(place, 'glow', true, null), b = mix({ ...place, peak: 0.75 }, 'glow', true, null);
    expect(luma(b.main)).toBeGreaterThan(luma(a.main)); expect(dimmed(b, { ...place, peak: 0.75 })).toBeGreaterThan(dimmed(a, place)); expect(b.dark).toBe(false);
  });
});
it('makes blue on black light enough for an eye', () => {
  for (const h of [225, 240, 255, 350]) { const c = mix({ light: 0.03, colour: [0.03, 0.03, 0.03], busy: 0.02, palette: [{ h, much: 0.2 }] }, 'tint', false, null); expect(c.paint).toBe('tint'); expect(plain(c.main, 0.03)).toBeGreaterThan(7.5); }
});
it('prints yellow as gold, and never darkens it to mud', () => {
  expect(ripe(60).h).toBeLessThan(50); expect(ripe(200)).toEqual({ h: 200, s: 0.95 }); expect(ripe(120).s).toBeLessThan(0.8);
  expect(mix({ light: 0.85, colour: [0.85, 0.85, 0.85], busy: 0.02, palette: [{ h: 58, much: 0.2 }] }, 'tint', false, null).paint).toBe('bone');
});

it('finds no colour in black and white, however the film was dyed', () => {
  const dyed = [0.96, 1, 0.96, 0.06, 0.08, 0.06, 0.4, 0.43, 0.4, 0.93, 0.95, 0.91];
  expect(strongest(dyed).every((c) => c.much < 0.012)).toBe(true);
  expect(strongest([...dyed, 0.1, 0.3, 0.8])[0].h).toBeCloseTo(217.5, 0);
  // A dark room lit blue is blue all the same.
  expect(strongest([0.03, 0.05, 0.18, 0.02, 0.03, 0.14])[0].much).toBeGreaterThan(0.05);
});
