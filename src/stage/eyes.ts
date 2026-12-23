// What the stage knows about the picture: where the people are, how bright each part is,
// the song's colour, and when the film cuts.
export const GW = 32;
export const GH = 18;

export class Eyes {
  /** 1 where a person is, by grid cell, y down. */
  person = new Float32Array(GW * GH);
  light = new Float32Array(GW * GH);
  /** Where their heads are, as near as an outline tells: the top of every figure. */
  face = new Float32Array(GW * GH);
  /** Share of the frame that is people. */
  people = 0;
  /** How sure the model is: masks of half-values are guesses. */
  sure = 0;
  /** The picture's own strongest colour, 0..1. */
  hue: [number, number, number] = [0.98, 0.78, 0.5];
  /** Mean change between frames; near 0: a still. */
  motion = 1;
  cutAt = -10;
  /** Seconds the picture has stood still, and has moved. A black screen is neither. */
  quiet = 0;
  moving = 0;
  private ref: Float32Array | null = null;
  private refAt = 0;
  /** Black bars above and below that belong to the video: each one's share of its height. */
  bars = 0;
  private strip = new OffscreenCanvas(12, 120);
  private sx = this.strip.getContext('2d', { willReadFrequently: true })!;
  private rows = new Float32Array(120);
  private looks = 0;
  private c = new OffscreenCanvas(GW, GH);
  private x = this.c.getContext('2d', { willReadFrequently: true })!;
  private before: Float32Array | null = null;
  private hues = new Float32Array(24);
  private seen = 0;

  mask(m: ImageBitmap) {
    this.x.clearRect(0, 0, GW, GH);
    this.x.drawImage(m, 0, 0, GW, GH);
    const d = this.x.getImageData(0, 0, GW, GH).data;
    let n = 0; let mid = 0;
    for (let i = 0; i < GW * GH; i++) { const v = d[i * 4 + 3] / 255; this.person[i] = v; n += v; if (v > 0.2 && v < 0.8) mid++; }
    this.face.fill(0);
    for (let x = 0; x < GW; x++) for (let y = 0; y < GH; y++) {
      if (this.person[y * GW + x] < 0.5 || (y && this.person[(y - 1) * GW + x] >= 0.5)) continue;
      let end = y; while (end < GH && this.person[end * GW + x] >= 0.5) end++;
      const top = Math.max(2, Math.round((end - y) * 0.45));
      for (let k = y; k < Math.min(end, y + top); k++) this.face[k * GW + x] = 1;
    }
    this.people = n / (GW * GH);
    this.sure = n < 1 ? 0 : Math.max(0, 1 - mid / Math.max(1, n) * 0.9);
  }
  
  /** Returns true when the film just cut to another shot. */
  frame(v: CanvasImageSource, now: number, dt: number): boolean {
    this.x.globalCompositeOperation = 'copy';
    this.x.drawImage(v, 0, 0, GW, GH);
    this.x.globalCompositeOperation = 'source-over';
    const d = this.x.getImageData(0, 0, GW, GH).data;
    let diff = 0;
    const next = new Float32Array(GW * GH);
    for (let i = 0; i < GW * GH; i++) {
      const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255;
      const l = r * 0.2126 + g * 0.7152 + b * 0.0722;
      next[i] = l;
      if (this.before) diff += Math.abs(l - this.before[i]);
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo;
      if (c > 0.12) {
        const h = hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4;
        // Skin is in every music video: it counts for little.
        const skin = h > 0.1 && h < 0.9 && c < 0.5 ? 0.25 : 1;
        this.hues[Math.floor(h * 4) % 24] += c * c * skin;
      }
    }
    diff /= GW * GH;
    this.light = next;
    // Once a second: how far has the most changed spot moved? Covers, measured: under 0.023, for all
    // their encoder's shimmer; the stillest film: over 0.035.
    if (next.some((l) => l > 0.12) && now - this.refAt >= 1) {
      if (this.ref && now - this.refAt < 1.6) {
        let most = 0; for (let i = 0; i < GW * GH; i++) most = Math.max(most, Math.abs(next[i] - this.ref[i]));
        if (most < 0.028) { this.quiet++; this.moving = 0; } else { this.quiet = 0; if (most > 0.05) this.moving++; }
      }
      this.ref = next; this.refAt = now;
    }
    if (this.seen % 4 === 0) this.findBars(v);
    const cut = !!this.before && diff > 0.13 && now - this.cutAt > 0.25;
    if (cut) this.cutAt = now;
    if (!cut) this.motion += (diff / Math.max(dt, 0.02) - this.motion) * Math.min(1, dt / 1.6);
    this.before = next;
    if (++this.seen % 10 === 0) {
      let best = 0; let total = 0;
      for (let i = 0; i < 24; i++) { total += this.hues[i]; if (this.hues[i] > this.hues[best]) best = i; }
      if (total > 0.5) {
        const h = (best + 0.5) / 4;
        const t = hsl(h * 60, 0.92, 0.66);
        for (let k = 0; k < 3; k++) this.hue[k] += (t[k] - this.hue[k]) * 0.12;
      }
      for (let i = 0; i < 24; i++) this.hues[i] *= 0.93;
    }
    return cut;
  }

  private findBars(v: CanvasImageSource) {
    const N = 120;
    this.sx.drawImage(v, 0, 0, 12, N);
    const d = this.sx.getImageData(0, 0, 12, N).data;
    let lit = 0;
    for (let y = 0; y < N; y++) { let m = 0; for (let x = 0; x < 12; x++) { const i = (y * 12 + x) * 4; m = Math.max(m, d[i], d[i + 1], d[i + 2]); } m /= 255; if (m > 0.2) lit++; this.rows[y] = Math.max(this.rows[y], m); }
    if (lit > N * 0.3) this.looks++;
    let top = 0, foot = 0;
    while (top < N / 2 && this.rows[top] < 0.075) top++;
    while (foot < N / 2 && this.rows[N - 1 - foot] < 0.075) foot++;
    const b = Math.min(top, foot);
    // Both alike, neither a sliver nor most of the picture, and seen often enough to be sure.
    this.bars = this.looks >= 4 && b >= 3 && b <= N * 0.2 && Math.abs(top - foot) <= 2 ? (Math.max(top, foot) + 1.8) / N : 0;
  }

  /** Mean of a grid over a box of the picture (0..1, y down). */
  over(grid: Float32Array, x: number, y: number, w: number, h: number): number {
    const x0 = Math.max(0, Math.floor(x * GW)), x1 = Math.min(GW - 1, Math.ceil((x + w) * GW) - 1);
    const y0 = Math.max(0, Math.floor(y * GH)), y1 = Math.min(GH - 1, Math.ceil((y + h) * GH) - 1);
    let s = 0, n = 0;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { s += grid[j * GW + i]; n++; }
    return n ? s / n : 0;
  }
  /** How busy a box is: neighbouring cells that differ. */
  busy(x: number, y: number, w: number, h: number): number {
    const x0 = Math.max(0, Math.floor(x * GW)), x1 = Math.min(GW - 2, Math.ceil((x + w) * GW) - 1);
    const y0 = Math.max(0, Math.floor(y * GH)), y1 = Math.min(GH - 2, Math.ceil((y + h) * GH) - 1);
    let s = 0, n = 0;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const k = j * GW + i; s += Math.abs(this.light[k] - this.light[k + 1]) + Math.abs(this.light[k] - this.light[k + GW]); n++; }
    return n ? s / n : 0;
  }
}

export function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}
