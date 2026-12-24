// What the stage knows about the picture: where the people are, how bright each part is, its colours, how the
// camera moves, and when the film cuts.
import { Flashes } from './flash';
import { hsl, strongest } from './colour';
import { grid, headsOf, over, type Box, type Grid, dropped, alike, anotherShot } from './grid';
import { STILL, TH, Tracker, TW, type Cam } from './track';

export const GW = 32;
export const GH = 18;

/** People and faces are kept finer: a letter is smaller than a cell of the other grid. */
const PW = 64;
const PH = 36;
/** A box of the picture, 0..1, y down. */
export interface Face { x: number; y: number; w: number; h: number }

const mean = (a: ArrayLike<number>) => { let n = 0; for (let i = 0; i < a.length; i++) n += a[i]; return n / Math.max(1, a.length); };
export class Eyes {
  /** 1 where a person is, y down. */
  person: Grid = grid(PW, PH);
  light: Grid = grid(GW, GH);
  /** Faces, found one by one; where a figure has none, a fainter guess at its head from the outline. */
  face: Grid = grid(PW, PH);
  /** Where this film keeps its faces: the last quarter of a minute or so. */
  usual: Grid = grid(PW, PH);
  /** How bright each part has been lately. */
  bright: Grid = grid(GW, GH);
  found: Face[] = [];
  /** Heads told from the outlines alone, where no face was found: far off, in the dark, or turned away. */
  guessed: Box[] = [];
  private foundAt = -10;
  /** Somebody is looking for faces; without that the outline has to do. */
  private looking = false;
  /** Share of the frame that is people. */
  people = 0;
  /** The outline just come in, and when and in which shot the last good one was. */
  private next = grid(PW, PH); private maskAt = -10; private maskShot = -1;
  /** How bright the picture was then, part by part: a cut nobody noticed shows in it. */
  private maskLight: Float32Array | null = null;
  /** How much the last frame differed from the one before it. */
  private changed = 0;
  private flashes = new Flashes();
  private owed = false;
  /** A lamp has flashed, and the picture will be as it was in a moment: nothing is to be judged by it. */
  get flashing() { return this.flashes.on; }
  /** Somebody's face is seen, but not in the outline. */
  missed = false;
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
  /** The same at the sides, for an older film in a wide frame: each one's share of its width. */
  sides = 0;
  private rows = new Float32Array(TH);
  private columns = new Float32Array(TW);
  private looks = 0;
  /** The camera's move since the frame before. */
  camera: Cam = STILL;
  private tracker = new Tracker();
  private grey = new Float32Array(TW * TH);
  /** The picture's colours, cell by cell: red, green, blue. */
  colours = new Float32Array(GW * GH * 3);
  private pc = new OffscreenCanvas(PW, PH);
  private px = this.pc.getContext('2d', { willReadFrequently: true })!;
  private c = new OffscreenCanvas(TW, TH);
  // Said outright to be false: the film's frame is made small on the graphics card, and only the small copy is read back.
  // The other way each frame is brought over whole first, five times the wait.
  private x = this.c.getContext('2d', { willReadFrequently: false })!;
  private before: Float32Array | null = null;
  private hues = new Float32Array(24);
  private seen = 0;

  /** Takes in an outline of the people; false if it is a bad one, and the last is to be kept for a moment. */
  mask(m: ImageBitmap, now: number, shot: number): boolean {
    this.px.clearRect(0, 0, PW, PH);
    this.px.drawImage(m, 0, 0, PW, PH);
    const d = this.px.getImageData(0, 0, PW, PH).data, p = this.person.data, next = this.next.data;
    for (let i = 0; i < PW * PH; i++) next[i] = d[i * 4 + 3] / 255;
    if (shot === this.maskShot && now - this.maskAt < 0.6 && this.maskLight && alike(this.maskLight, this.light.data) > 0.85 && Math.abs(mean(this.maskLight) - mean(this.light.data)) < 0.1 && dropped(this.person, this.next, this.found)) return false;
    this.maskShot = shot; this.maskAt = now; (this.maskLight ??= new Float32Array(this.light.data.length)).set(this.light.data);
    let n = 0; let mid = 0;
    for (let i = 0; i < PW * PH; i++) { const v = next[i]; p[i] = v; n += v; if (v > 0.2 && v < 0.8) mid++; }
    this.people = n / (PW * PH);
    this.sure = n < 1 ? 0 : Math.max(0, 1 - mid / Math.max(1, n) * 0.9);
    // A face as large as that is somebody's: an outline without them can hide nothing.
    this.missed = this.found.some((f) => f.h > 0.18 && (over(this.person, f.x, f.y, f.w, f.h) < 0.4 || (f.y > 0.12 && over(this.person, f.x + f.w * 0.15, f.y - f.h * 0.25, f.w * 0.7, f.h * 0.3) < 0.3)));
    this.heads();
    return true;
  }

  /** Where the outline has a hole: faces of somebody in it that it doesn't cover. Middle and half the size, 0..1, y up. */
  whole(): [number, number, number, number][] {
    const sure = this.found.filter((f) => f.h > 0.05 && over(this.person, f.x - f.w * 0.3, f.y, f.w * 1.6, f.h * 2) > 0.25 && over(this.person, f.x, f.y, f.w, f.h) < 0.85).sort((a, b) => b.h - a.h).slice(0, 4);
    return Array.from({ length: 4 }, (_, i) => { const f = sure[i]; return f ? [f.x + f.w / 2, 1 - f.y - f.h * 0.38, f.w * 0.52, f.h * 0.75] : [0, 0, 0, 0]; });
  }

  /** The faces in the frame. A face missed for a moment, turned away or behind a hand, is still there. */
  faces(found: Face[], now: number, cut: boolean) {
    this.looking = true;
    if (found.length || cut || now - this.foundAt > 0.45) { this.found = found; this.foundAt = now; }
    this.heads();
  }
  /** Another shot: the last one's faces are nobody's. */
  forget() { this.found = []; this.guessed = []; this.foundAt = -10; this.face.data.fill(0); }

  private heads() {
    const g = this.face.data, p = this.person.data;
    this.guessed = headsOf(this.person).filter((b) => !this.found.some((f) => b.x < f.x + f.w && b.x + b.w > f.x && b.y < f.y + f.h && b.y + b.h > f.y - f.h * 0.4));
    // A figure from edge to edge and no face in it: the face is nearer than the finder looks for, and is all there is.
    // One small face there is likelier a ring or a pattern than a face beside it.
    if (this.looking && (!this.found.length || (this.found.length === 1 && this.found[0].h < 0.15)) && this.people > 0.55 && over(this.person, 0.25, 0.15, 0.5, 0.5) > 0.85) this.guessed.push({ x: 0.2, y: 0.1, w: 0.6, h: 0.58 });
    g.fill(0);
    // A figure with no face found may be turned away: the top of its outline, unless the frame cuts it off there.
    for (let x = 0; x < PW; x++) for (let y = this.looking ? 1 : 0; y < PH; y++) {
      if (p[y * PW + x] < 0.5 || (y && p[(y - 1) * PW + x] >= 0.5)) continue;
      let end = y; while (end < PH && p[end * PW + x] >= 0.5) end++;
      const top = Math.max(2, Math.round((end - y) * 0.28));
      for (let k = y; k < Math.min(end, y + top); k++) g[k * PW + x] = this.looking ? 0.12 : 0.8;
    }
    // The finder's box runs from brow to chin; a head is taller, and a little wider.
    for (const f of this.found) {
      const x0 = f.x - f.w * 0.1, x1 = f.x + f.w * 1.1, y0 = f.y - f.h * 0.35, y1 = f.y + f.h * 1.08;
      for (let j = Math.max(0, Math.floor(y0 * PH)); j < Math.min(PH, Math.ceil(y1 * PH)); j++) for (let i = Math.max(0, Math.floor(x0 * PW)); i < Math.min(PW, Math.ceil(x1 * PW)); i++) g[j * PW + i] = 1;
    }
  }
  /** Called as the film runs: what is usual follows what is there, slowly. */
  remember(dt: number) { const u = this.usual.data, f = this.face.data, k = Math.min(1, dt / 9); for (let i = 0; i < u.length; i++) u[i] += (f[i] - u[i]) * k; const b = this.bright.data, l = this.light.data, q = Math.min(1, dt / 5); for (let i = 0; i < b.length; i++) b[i] += (l[i] - b[i]) * q; }

  /** Returns true when the film just cut to another shot. */
  frame(v: CanvasImageSource, now: number, dt: number): boolean {
    this.x.globalCompositeOperation = 'copy';
    this.x.imageSmoothingQuality = 'medium';
    this.x.drawImage(v, 0, 0, TW, TH);
    const d = this.x.getImageData(0, 0, TW, TH).data, grey = this.grey, col = this.colours;
    const next = new Float32Array(GW * GH), KX = TW / GW, KY = TH / GH, part = 1 / (KX * KY);
    col.fill(0);
    for (let y = 0, i = 0; y < TH; y++) for (let x = 0; x < TW; x++, i++) {
      const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255, l = r * 0.2126 + g * 0.7152 + b * 0.0722, c = ((y / KY) | 0) * GW + ((x / KX) | 0);
      grey[i] = l; next[c] += l * part; col[c * 3] += r * part; col[c * 3 + 1] += g * part; col[c * 3 + 2] += b * part;
    }
    let diff = 0;
    for (let i = 0; i < GW * GH; i++) {
      const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2];
      if (this.before) diff += Math.abs(next[i] - this.before[i]);
      const hi = Math.max(r, g, b), lo = Math.min(r, g, b), c = hi - lo;
      if (c > 0.12) {
        const h = hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4;
        // Skin is in every music video: it counts for little.
        const skin = h > 0.1 && h < 0.9 && c < 0.5 ? 0.25 : 1;
        this.hues[Math.floor(h * 4) % 24] += c * c * skin;
      }
    }
    diff /= GW * GH;
    this.light = { data: next, w: GW, h: GH };
    // Once a second: how far has the most changed spot moved? Covers, measured: under 0.023, for all
    // their encoder's shimmer; the stillest film: over 0.035.
    if (next.some((l) => l > 0.12) && now - this.refAt >= 1) {
      if (this.ref && now - this.refAt < 1.6) {
        let most = 0; for (let i = 0; i < GW * GH; i++) most = Math.max(most, Math.abs(next[i] - this.ref[i]));
        if (most < 0.028) { this.quiet++; this.moving = 0; } else { this.quiet = 0; if (most > 0.05) this.moving++; }
      }
      this.ref = next; this.refAt = now;
    }
    this.lookedAt = now;
    if (this.seen % 3 === 0) this.findBars(d);
    this.camera = this.tracker.step(grey, (x, y) => over(this.person, x - 0.02, y - 0.03, 0.04, 0.06));
    const other = !!this.before && anotherShot(diff, this.changed, alike(this.before, next), this.tracker.sure), said = this.flashes.step(other, this.before, next, GW, now), soon = now - this.cutAt <= 0.2;
    // Cuts come no closer than that. One that did is made up for: the words must not stay as they were laid for a shot already gone.
    if (said === 'cut' && soon) this.owed = true;
    const cut = !soon && !this.flashes.on && (said === 'cut' || this.owed);
    this.changed = diff;
    if (said === 'flash') { this.camera = STILL; this.tracker.forget(); this.tracker.step(grey); }
    if (cut) { this.owed = false; this.cutAt = now; this.camera = STILL; this.tracker.forget(); this.tracker.step(grey); }
    if (!cut) this.motion += (diff / Math.max(dt, 0.02) - this.motion) * Math.min(1, dt / 1.6);
    this.before = next;
    if (++this.seen % 10 === 0) {
      let best = 0; let total = 0;
      for (let i = 0; i < 24; i++) { total += this.hues[i]; if (this.hues[i] > this.hues[best]) best = i; }
      if (total > 0.5) {
        const h = (best + 0.5) / 4;
        const t = hsl(h * 60, 0.85, 0.74);
        for (let k = 0; k < 3; k++) this.hue[k] += (t[k] - this.hue[k]) * 0.05;
      }
      for (let i = 0; i < 24; i++) this.hues[i] *= 0.93;
    }
    return cut;
  }

  /** Rows and columns that have been black for the last seconds, but for a logo in them. */
  private findBars(d: Uint8ClampedArray) {
    const lit = (at: (k: number) => number, n: number) => { let on = 0; for (let k = 0; k < n; k++) { const i = at(k) * 4; if (Math.max(d[i], d[i + 1], d[i + 2]) > 19) on++; } return on / n; };
    let bright = 0;
    const row = Array.from({ length: TH }, (_, y) => lit((x) => y * TW + x, TW)), column = Array.from({ length: TW }, (_, x) => lit((y) => y * TW + x, TH));
    for (const r of row) if (r > 0.12) bright++;
    // A dark shot says nothing about where the picture ends.
    if (bright < TH * 0.36) return;
    this.looks++;
    row.forEach((r, y) => { this.rows[y] = Math.max(this.rows[y] * 0.93, r); }); column.forEach((r, x) => { this.columns[x] = Math.max(this.columns[x] * 0.93, r); });
    const ends = (a: Float32Array, n: number) => { let p = 0, q = 0; while (p < n / 2 && a[p] < 0.12) p++; while (q < n / 2 && a[n - 1 - q] < 0.12) q++; return [p, q]; };
    const [top, foot] = ends(this.rows, TH), [left, right] = ends(this.columns, TW);
    // Both alike, neither a sliver nor most of the picture, and seen often enough to be sure.
    this.sides = this.looks >= 4 && Math.min(left, right) >= 3 && left <= TW * 0.36 && Math.abs(left - right) <= 2 ? (Math.max(left, right) + 0.5) / TW : 0;
    // Very wide films there are, too, but a lit strip in the dark looks like one: that takes longer to believe.
    this.bars = this.looks >= (top > TH * 0.2 ? 14 : 4) && Math.min(top, foot) >= 2 && top <= TH * 0.3 && Math.abs(top - foot) <= 2 ? (Math.max(top, foot) + 0.5) / TH : 0;
    if (this.bars) { this.keepOut = this.bars; this.keptAt = this.lookedAt; } else if (this.lookedAt - this.keptAt > 50) this.keepOut = 0;
  }
  /** Some films go from wide to full and back with every cut: words keep out of the bars of the last minute. */
  keepOut = 0;
  private keptAt = 0; private lookedAt = 0;

  /** The strongest colours of this very shot, each at least a sixth of the wheel from the ones before it: hue 0..360, how much of the picture shows it, 0..1. */
  palette(): { h: number; much: number }[] { return strongest(this.colours); }
  /** The mean colour of a box of the picture. */
  colour(x: number, y: number, w: number, h: number): [number, number, number] {
    let r = 0, g = 0, b = 0, n = 0;
    for (let j = Math.max(0, Math.floor(y * GH)); j < Math.min(GH, Math.ceil((y + h) * GH)); j++) for (let i = Math.max(0, Math.floor(x * GW)); i < Math.min(GW, Math.ceil((x + w) * GW)); i++) { const k = (j * GW + i) * 3; r += this.colours[k]; g += this.colours[k + 1]; b += this.colours[k + 2]; n++; }
    return n ? [r / n, g / n, b / n] : [0, 0, 0];
  }

  /** Mean of a grid over a box of the picture (0..1, y down). */
  over(g: Grid, x: number, y: number, w: number, h: number): number { return over(g, x, y, w, h); }
  /** How busy a box is: neighbouring cells that differ. */
  busy(x: number, y: number, w: number, h: number): number {
    const l = this.light.data;
    const x0 = Math.max(0, Math.floor(x * GW)), x1 = Math.min(GW - 2, Math.ceil((x + w) * GW) - 1);
    const y0 = Math.max(0, Math.floor(y * GH)), y1 = Math.min(GH - 2, Math.ceil((y + h) * GH) - 1);
    let s = 0, n = 0;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const k = j * GW + i; s += Math.abs(l[k] - l[k + 1]) + Math.abs(l[k] - l[k + GW]); n++; }
    return n ? s / n : 0;
  }
}
