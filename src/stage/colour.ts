/** Hue 0..360, the rest 0..1. */
export function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

export function toHsl(r: number, g: number, b: number): [number, number, number] {
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo, l = (hi + lo) / 2;
  if (c < 1e-4) return [0, 0, l];
  const h = hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return [h * 60, c / (1 - Math.abs(2 * l - 1)), l];
}

/** The strongest colours among these (r, g, b, r, g, b, ...), each at least a sixth of the wheel from the ones before it: hue 0..360, how much of them shows it, 0..1. */
export function strongest(colours: ArrayLike<number>): { h: number; much: number }[] {
  const bins = new Float32Array(24), n = colours.length / 3;
  for (let i = 0; i < n; i++) {
    const r = colours[i * 3], g = colours[i * 3 + 1], b = colours[i * 3 + 2], [h, full, l] = toHsl(r, g, b), c = Math.max(r, g, b) - Math.min(r, g, b);
    if (l < 0.04) continue;
    // A white or a black with a cast is no colour, whatever the numbers make of it: films in black and white all have one.
    const q = Math.min(1, Math.max(0, (c - 0.045) / 0.055)), s = (l > 0.5 ? Math.min(full, c * 1.6) : full) * q * q * (3 - 2 * q);
    const skin = h > 8 && h < 42 && s < 0.62 ? 0.18 : 1;
    bins[Math.floor(h / 15) % 24] += s * s * Math.min(1, l * 3) * skin;
  }
  const out: { h: number; much: number }[] = [];
  for (let go = 0; go < 3; go++) {
    let best = 0; bins.forEach((v, i) => { if (v > bins[best]) best = i; });
    if (bins[best] <= 0) break;
    out.push({ h: best * 15 + 7.5, much: bins[best] / n });
    for (let k = -3; k <= 3; k++) bins[(best + k + 24) % 24] = 0;
  }
  return out;
}
