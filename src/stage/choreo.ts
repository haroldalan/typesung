// How words move. Every movement is short, starts fast and settles; the picture is what lasts. A letter is told
// where it is at a moment of the film, not of the screen, so the words move on the film's own frames.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/choreo.test.ts).
import type { Enter } from './kits';

/** Where a letter is, against where it was set. Lengths in stage heights. */
export interface Pose { x: number; y: number; /** size */ z: number; /** turned, radians */ r: number; /** alpha */ a: number; blur: number; /** Over-exposed: 0 as it is, 1 twice as bright. */ heat: number; /** Sunk below its baseline (1) and cut off there. */ sunk: number }
export const REST: Pose = { x: 0, y: 0, z: 1, r: 0, a: 1, blur: 0, heat: 0, sunk: 0 };
export interface Part {
  /** Its place in the word, and how many there are. */
  j: number; n: number;
  /** From the word's middle to the letter's, stage heights. */
  dx: number;
  /** The word's height. */
  tall: number;
  /** The side it comes from: -1 left, 1 right. */
  way: number;
  /** 0..1, the word's own. */
  luck: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
/** Fast, then a long settling. */
export const glide = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -10 * x) * (1 - x));
const soft = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

/** Seconds until a word stands still, its last letter too. */
export const ARRIVE: Record<Enter, number> = { punch: 0.34, rise: 0.62, rush: 0.42, flash: 0.36, breathe: 0.86, develop: 0.6 };

/** `s`: seconds since the word came in. */
export function enter(how: Enter, p: Part, s: number): Pose {
  if (s < 0) return { ...REST, a: 0 };
  if (s >= ARRIVE[how]) return REST;
  const o: Pose = { ...REST }, k = p.n > 1 ? p.j / (p.n - 1) : 0;
  switch (how) {
    case 'punch': {
      // Down onto the picture in three frames, a touch too far, and back.
      const g = glide(s / 0.3), over = Math.sin(clamp(s / 0.3) * Math.PI) * 0.018;
      o.z = 1 + 0.34 * (1 - g) - over; o.x = p.dx * (o.z - 1); o.a = clamp(s / 0.035 + 0.35); o.blur = p.tall * 0.07 * (1 - g); o.heat = 0.7 * (1 - g);
      break;
    }
    case 'rise': {
      const g = glide((s - k * Math.min(0.2, p.n * 0.022)) / 0.42);
      o.sunk = 1 - g; o.a = g > 0 ? 1 : 0;
      break;
    }
    case 'rush': {
      const g = glide((s - (p.way < 0 ? 1 - k : k) * 0.045) / 0.36);
      o.x = p.way * 0.42 * (1 - g); o.a = clamp(s / 0.05); 
      break;
    }
    case 'flash': {
      // A lamp switched on: it catches, fails for a frame, and burns.
      const f = Math.floor(s * 24), on = f === 1 || (f === 3 && p.luck < 0.6) ? 0.12 : 1;
      o.a = on; o.heat = 1.1 * Math.exp(-s / 0.11) * on; o.blur = p.tall * 0.02 * Math.exp(-s / 0.06);
      break;
    }
    case 'breathe': {
      const g = soft((s - k * Math.min(0.28, p.n * 0.032)) / 0.54);
      o.a = g; o.blur = p.tall * 0.11 * (1 - g); o.x = p.dx * 0.05 * (1 - g); o.y = p.tall * 0.06 * (1 - g);
      break;
    }
    case 'develop': { const g = soft(s / 0.56); o.a = g; o.heat = 0.35 * Math.sin(g * Math.PI); o.blur = p.tall * 0.06 * (1 - g); o.z = 1.025 - 0.025 * g; o.x = p.dx * (o.z - 1); break; }
  }
  return o;
}

/** Seconds a card takes to go: hardly any where the next one takes its place, longer where nothing follows. */
export const leaving = (how: Enter, rest: boolean): number => (!rest ? (how === 'breathe' || how === 'develop' ? 0.12 : 0) : how === 'breathe' || how === 'develop' ? 0.6 : how === 'rise' ? 0.34 : 0.24);

/** `s`: seconds since the card began to go. */
export function leave(how: Enter, rest: boolean, p: Part, s: number): Pose {
  if (s <= 0) return REST;
  const long = leaving(how, rest), u = long ? clamp(s / long) : 1, o: Pose = { ...REST };
  if (u >= 1) return { ...REST, a: 0 };
  if (!rest) { o.a = 1 - u; return o; }
  const q = u * u;
  switch (how) {
    case 'punch': o.z = 1 + 0.12 * q; o.x = p.dx * (o.z - 1); o.a = 1 - q; o.blur = p.tall * 0.08 * q; break;
    case 'rise': o.sunk = -q; break;
    case 'rush': o.x = -p.way * 0.4 * q; o.a = 1 - q * u; break;
    case 'flash': { const f = Math.floor(s * 24); o.a = f === 1 || f === 3 ? 0.1 : 1 - q * 0.8; break; }
    default: o.a = 1 - soft(u); o.blur = p.tall * 0.1 * u; break;
  }
  return o;
}

/** What a card does while it is up: it drifts towards us, no more than one feels. `age`, seconds. */
export const drift = (age: number, loud: boolean): number => 1 + (loud ? 0.016 : 0.009) * Math.max(0, age);
