// Are the lyrics in the film already? Nothing here reads them. Painted words give themselves away by when they change: for as
// long as a line is sung they hold still, stroke for stroke, whatever moves behind them, and with the next line they are others,
// in the same place. No wall, sign or drawing does that line after line.

/** What a frame is made to before it is looked at. */
export const PW = 960, PH = 540;
const ROW = 6, ROWS = PH / ROW, REACH = 6, APART = 42;

/** The thin strokes in a grey picture: brighter, or darker, than what is on both sides of them. 1 bright, 2 dark, 0 none. */
export function strokes(grey: ArrayLike<number>, w = PW, h = PH): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = REACH; x < w - REACH; x++) {
    const i = y * w + x, v = grey[i], l = grey[i - REACH], r = grey[i + REACH];
    if (v > 120 && v - l > APART && v - r > APART) out[i] = 1; else if (v < 135 && l - v > APART && r - v > APART) out[i] = 2;
  }
  return out;
}

/** One sung line: strokes that held through it, and were not there in the next one, by rows of the picture. */
export interface Held { rows: Float32Array; /** Of the strokes that held, by rows, how many stayed on into the next line. */ stayed: Float32Array }
export function held(early: Uint8Array, late: Uint8Array, next: Uint8Array, w = PW, h = PH): Held {
  const rows = new Float32Array(ROWS), stayed = new Float32Array(ROWS);
  for (let y = 0; y < h; y++) for (let x = 1, k = Math.min(ROWS - 1, (y / ROW) | 0); x < w - 1; x++) {
    const i = y * w + x, s = early[i];
    if (!s || late[i] !== s) continue;
    if (next[i] === s) stayed[k]++; else rows[k]++;
  }
  return { rows, stayed };
}

/** Films whose words are part of the scene, turning and passing with it: nothing here can tell those, so the ones met are listed. */
export const IN_THE_SCENE: ReadonlySet<string> = new Set(['ApXoWvfEYVU', 'Qp3b-RXtz4w']);

/** How tall a painted line may be, in rows. */
const BAND = 5;
/** A line of words ends sharply above and below: next to nothing holds there. A drawing, hair or a fence goes on. Measured: up to 0.15 of its strokes beside a painted line, from 0.25 beside anything else. */
const BESIDE = 0.18;
/** Is it words that hold with the lines, in one place, line after line? */
export function painted(lines: Held[]): boolean {
  const last = lines.slice(-8);
  for (let y = 0; y + BAND <= ROWS; y++) {
    let good = 0;
    for (const l of last) {
      let n = 0, s = 0, beside = 0;
      for (let k = y; k < y + BAND; k++) { n += l.rows[k]; s += l.stayed[k]; }
      for (const k of [y - 3, y - 2, y - 1, y + BAND + 1, y + BAND + 2, y + BAND + 3]) beside += l.rows[k] ?? 0;
      if (n >= 120 && beside <= n * BESIDE && s < n) good++;
    }
    if (good >= 3) return true;
  }
  return false;
}

/** Songs sung in Chinese: most of their videos carry the words, small, and often two short lines of them to one of ours, so that nothing holds as long as our line does. */
export const likely = (texts: string[]): boolean => { const all = texts.join(''), han = all.match(/\p{Script=Han}/gu)?.length ?? 0, others = all.match(/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu)?.length ?? 0; return han > 20 && others < han * 0.1; };
/** Seconds between looks there, and how many are compared: what holds from one look to the next, and is gone four looks on. */
export const EVERY = 0.8, SPAN = 5;
/** Is it words that come and go in one place, whenever they do? For films that are likely to have them: fewer strokes will do. */
export function often(looks: Held[]): boolean {
  const last = looks.slice(-26);
  // The lower two thirds: nobody writes them over the heads.
  for (let y = ROWS / 3; y + BAND < ROWS; y++) {
    let good = 0, times = 0, was = false;
    for (const l of last) {
      const is = [y, y + 1].some((from) => {
        let n = 0, s = 0, beside = 0;
        for (let k = from; k < from + BAND; k++) { n += l.rows[k] ?? 0; s += l.stayed[k] ?? 0; }
        for (const k of [from - 3, from - 2, from - 1, from + BAND + 1, from + BAND + 2, from + BAND + 3]) beside += l.rows[k] ?? 0;
        return n >= 60 && beside <= n * BESIDE && s < n * 0.5;
      });
      if (is) { good++; if (!was) times++; } was = is;
    }
    if (good >= 5 && times >= 3) return true;
  }
  return false;
}

/** Watches the film while the words are up: three looks at each line, until it knows or has seen enough. */
export class Watch {
  private c: OffscreenCanvas | null = null;
  private x: OffscreenCanvasRenderingContext2D | null = null;
  private lines: Held[] = [];
  private at = -1;
  private early: Uint8Array | null = null;
  private late: Uint8Array | null = null;
  private looks: Uint8Array[] = []; private held: Held[] = []; private lookAt = -10;
  constructor(private sung: { start: number; end: number }[], private likely = false) {}
  /** Nothing more to learn. */
  get done() { return this.lines.length >= 24 && (!this.likely || this.held.length >= 80); }
  /** `t`: where the song is. True: the film has its own words. */
  look(video: HTMLVideoElement, t: number): boolean {
    if (this.done) return false;
    if (this.likely) return this.lookOften(video);
    const i = this.sung.findIndex((l, k) => t >= l.start && t < Math.min(l.end, this.sung[k + 1]?.start ?? Infinity));
    if (i < 0) return false;
    const l = this.sung[i], long = Math.min(l.end, this.sung[i + 1]?.start ?? Infinity) - l.start, into = t - l.start;
    if (i !== this.at) {
      if (into < Math.max(0.35, long * 0.35)) return false;
      const now = this.grab(video), before = i === this.at + 1 && this.early && this.late ? held(this.early, this.late, now) : null;
      this.at = i; this.early = now; this.late = null;
      if (before) { this.lines.push(before); return painted(this.lines); }
    } else if (!this.late && long >= 0.8 && into >= long * 0.8) this.late = this.grab(video);
    return false;
  }
  private lookOften(video: HTMLVideoElement): boolean {
    const t = video.currentTime, since = t - this.lookAt;
    if (since >= 0 && since < EVERY) return false;
    // After a jump, or a wait, there is nothing to compare with.
    if (since < 0 || since > EVERY * 2) this.looks = [];
    this.lookAt = t; this.looks.push(this.grab(video)); if (this.looks.length > SPAN) this.looks.shift();
    if (this.looks.length < SPAN) return false;
    this.held.push(held(this.looks[0], this.looks[1], this.looks[SPAN - 1]));
    return often(this.held);
  }
  private grab(video: HTMLVideoElement): Uint8Array {
    this.c ??= new OffscreenCanvas(PW, PH); this.x ??= this.c.getContext('2d', { willReadFrequently: false })!;
    this.x.drawImage(video, 0, 0, PW, PH);
    const d = this.x.getImageData(0, 0, PW, PH).data, grey = new Uint8Array(PW * PH);
    for (let i = 0, k = 0; i < grey.length; i++, k += 4) grey[i] = (d[k] * 54 + d[k + 1] * 183 + d[k + 2] * 19) >> 8;
    return strokes(grey);
  }
}
