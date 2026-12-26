// Watches the film some seconds ahead of the listener, in the hidden player of src/page/ahead.ts, and writes what it sees
// into the record: so that on a first watch, too, the place of a line is chosen by all that will happen while it is up.
// It looks only where words are to come and nothing is known yet; a film seen before costs nothing.
import { AHEAD } from '../shared/wire';
import { Eyes } from './eyes';
import { each, lifting, looksAt, type Box } from './grid';
import type { Looker } from './matte';
import { sight, type Film } from './record';
import { chain, STILL, type Cam } from './track';

/** Seconds ahead at which it rests, and at which it goes on. */
export const FAR = 17, NEAR = 11;
/** Nearer than that it hurries. */
const SOON = 4;
/** Seconds of film from one frame it studies to the next: every second one is enough to see a cut and to follow the camera. */
const STEP = 0.055;
/** Milliseconds one such frame may take; where they take longer, the card is busy with what the listener sees, and it goes slower. */
const DEAR = 4;
export interface Span { from: number; to: number }

/** The next stretch worth watching, from `at` on: words are up, with a little before and after, and it isn't known. */
export function nextToSee(at: number, until: number, words: Span[], unseen: (a: number, b: number) => number | null): number | null {
  for (const w of words) {
    const from = Math.max(at, w.from - 0.6), to = Math.min(until, w.to + 0.5);
    if (to <= from) continue;
    const t = unseen(from, to); if (t !== null) return t;
  }
  return null;
}

export class Scout {
  private v: HTMLVideoElement | null = null;
  private eyes = new Eyes(); private still = new Eyes();
  private cam: Cam = STILL; private leg = 0; private last = -10; private vfc = 0;
  private looking = 0; private shot = 0; private restUntil = 0; private rests = 0; private closed = false;
  /** Film time up to which it has watched since it last jumped. */
  at = -1;
  stats = { looks: 0, ms: 0, lead: 0 };

  constructor(private main: HTMLVideoElement, private film: Film, private people: Looker<{ mask: ImageBitmap; fine: boolean }>, private faces: Looker<Box[]> | null) {}

  /** The hidden player, if there is one and it isn't too large to be decoded twice. */
  private find(): HTMLVideoElement | null {
    const v = document.querySelector(AHEAD)?.shadowRoot?.querySelector('video') ?? null;
    if (v !== this.v) { if (this.v && this.vfc) this.v.cancelVideoFrameCallback(this.vfc); this.v = v; this.vfc = 0; this.at = -1; if (v) this.listen(v); }
    return v && v.videoWidth * v.videoHeight <= 2560 * 1440 ? v : null;
  }
  get there() { return !this.closed && !!this.v; }
  /** Will `t` (film time) be known in time? */
  expects(t: number): boolean { return this.there && performance.now() > this.restUntil && t < this.end() + 6 && t > this.main.currentTime + 0.5; }
  private end(): number { const b = this.v?.buffered; if (!b) return 0; for (let i = 0; i < b.length; i++) if (b.start(i) <= this.main.currentTime + 0.5 && b.end(i) > this.main.currentTime) return b.end(i); return 0; }

  /** Called with every frame of the page: goes where it is needed, or rests. `slow`: the stage falls behind. */
  tick(words: Span[], slow: boolean) {
    if (this.closed) return;
    const v = this.find(); if (!v || !this.people.ready || (this.faces && !this.faces.ready && !this.faces.failed)) return;
    const now = performance.now(), t = this.main.currentTime;
    // The listener's picture comes first: it steps back, and after the third time for good.
    if (slow && now > this.restUntil) { this.restUntil = now + 6000; if (++this.rests > 2) { this.close(); return; } }
    if (now < this.restUntil || this.looking > 1 || this.main.seeking || v.seeking) { this.halt(v); return; }
    const from = this.at > t + 0.2 && this.at < t + FAR + 8 ? this.at : t + 0.3, end = this.end() - 0.3;
    const need = nextToSee(from, Math.min(end, t + FAR), words, (a, b) => this.film.unseen(a, b)); this.stats.lead = from - t;
    if (need === null || (v.paused && this.at > t + NEAR && need > t + NEAR)) { this.halt(v); return; }
    // A gap is jumped over; where it is watching already, it watches on.
    if (this.at < 0 || need < v.currentTime - 0.6 || need > v.currentTime + 1.2) { this.halt(v); v.currentTime = need; this.at = need; this.last = -10; return; }
    v.playbackRate = Math.min(4, (need - t < SOON ? 3 : this.stats.ms > DEAR ? 1.4 : 2) * Math.max(1, this.main.playbackRate));
    if (v.paused) void v.play().catch(() => {});
  }
  private halt(v: HTMLVideoElement) { if (!v.paused) v.pause(); }
  close() { this.closed = true; if (this.v) { if (this.vfc) this.v.cancelVideoFrameCallback(this.vfc); this.halt(this.v); } }

  private listen(v: HTMLVideoElement) { this.vfc = v.requestVideoFrameCallback((_n, m) => { if (this.closed || v !== this.v) return; try { this.see(v, m.mediaTime); } catch { this.close(); return; } this.listen(v); }); }

  private see(v: HTMLVideoElement, t: number) {
    const t0 = performance.now(), gap = t - this.last, sought = gap < -0.05 || gap > 0.6; if (gap >= -0.05 && gap < STEP) return;
    this.last = t; this.at = Math.max(t, sought ? t : this.at);
    const lit = this.eyes.flashing, cut = this.eyes.frame(v, t, Math.max(0.01, Math.min(0.5, Math.abs(gap))));
    if (cut && !sought && !lit) this.film.cut(t);
    if (cut || sought || !this.leg) { this.leg = this.film.leg(); this.cam = STILL; this.shot++; } else this.cam = chain(this.cam, this.eyes.camera);
    this.eyes.remember(Math.min(0.5, Math.abs(gap)));
    if (!this.eyes.flashing && this.film.wants(t)) void this.look(v, t);
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }
  /** Who is in this very frame. The finders answer a moment later: what else is known of it is kept until then. */
  private async look(v: HTMLVideoElement, t: number) {
    const e = this.eyes, w = v.videoWidth, h = v.videoHeight, parts = looksAt(w / h, e.bars), n = ++this.shot, light = { ...e.light }, colours = e.colours.slice(), at = { t, leg: this.leg, cam: this.cam, bars: Math.max(e.bars, e.keepOut), sides: e.sides };
    const shown = <T>(finder: Looker<T>, q: 'low' | 'medium') => {
      const c = new OffscreenCanvas(256, 144 * parts.length), x = c.getContext('2d')!, k = lifting(light.data);
      x.imageSmoothingQuality = q; x.filter = `saturate(0.4)${k > 1.1 ? ` brightness(${k.toFixed(2)})` : ''}`;
      parts.forEach((p, i) => x.drawImage(v, p.x * w, p.y * h, p.w * w, p.h * h, 0, i * 144, 256, 144));
      return finder.find(c.transferToImageBitmap(), parts, { aside: true });
    };
    this.looking++;
    try {
      const [got, faces] = await Promise.all([shown(this.people, 'medium'), this.faces?.ready ? shown(this.faces, 'low') : null]);
      if (!got || this.closed || !this.film.wants(t)) { got?.mask.close(); return; }
      const s = this.still; s.light = light; s.colours = colours; s.forget(); if (faces) s.faces(each(faces), t, true); s.mask(got.mask, t, n); got.mask.close();
      this.film.add(sight(s, at)); this.stats.looks++;
    } finally { this.looking--; }
  }
}
