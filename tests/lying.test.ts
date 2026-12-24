import { describe, expect, it } from 'vitest';
import { upright } from '../src/stage/lying';

describe('a face found with the picture on its side', () => {
  const w = 256, h = 144, k = h / w;
  // Where a box of the picture lands when it is turned, as onItsSide draws it.
  const turned = (b: { x: number; y: number; w: number; h: number }, way: number) => {
    const u = (b.x + b.w / 2 - 0.5) * w * k, v = (b.y + b.h / 2 - 0.5) * h * k, bw = (b.h * h * k) / w, bh = (b.w * w * k) / h;
    return { x: (-way * v) / w + 0.5 - bw / 2, y: (way * u) / h + 0.5 - bh / 2, w: bw, h: bh };
  };
  for (const way of [1, -1]) it(`goes back to where it was, turned ${way}`, () => {
    const b = { x: 0.1, y: 0.55, w: 0.2, h: 0.3 }, back = upright(turned(b, way), w, h, way);
    for (const key of ['x', 'y', 'w', 'h'] as const) expect(back[key]).toBeCloseTo(b[key], 6);
  });
});
