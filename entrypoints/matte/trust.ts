// Whether the better finder of people is to be kept: is it quick enough here, and does it see anybody?

/** Longer than this for a frame, ms, and a film of 30 a second is behind. */
export const SLOW = 26;
/** Frames whose time is counted; the first are slow on every machine. */
const FIRST = 12, COUNTED = 60;
/** So long, so many times running, needs no counting: the whole film stutters meanwhile. */
const DIRE = 60, RUNNING = 5;
/** Every so many frames the outline itself is looked at. */
export const EVERY = 15;

export type Verdict = 'keep' | 'slow' | 'broken' | 'forget';
export class Trust {
  private n = 0; private times: number[] = []; private dire = 0; private blind = 0; private forgot = false;
  /** A frame took this long. The middle one counts: one hiccup is nothing. */
  took(ms: number): Verdict {
    this.n++; this.dire = this.n > 3 && ms > DIRE ? this.dire + 1 : 0; if (this.dire >= RUNNING) return 'slow';
    if (this.n <= FIRST) return 'keep';
    this.times.push(ms); if (this.times.length < COUNTED) return 'keep';
    const mid = [...this.times].sort((a, b) => a - b)[COUNTED >> 1]; this.times = [];
    return mid > SLOW ? 'slow' : 'keep';
  }
  get due() { return this.n % EVERY === 0; }
  /** Shares of the picture that are people: by this one, and by the small one where this one saw nobody. `bad`: it gave no numbers at all. */
  saw(share: number, small: () => number, bad: boolean): Verdict {
    if (bad) return 'broken';
    // Some cards lose everybody after a while, for good. The small one takes a hedge for a man, but not this large and this long.
    if (share > 0.002 || small() < 0.15) { this.blind = 0; return 'keep'; }
    if (++this.blind < 6) return 'keep';
    this.blind = 0; if (this.forgot) return 'broken';
    this.forgot = true; return 'forget';
  }
}
