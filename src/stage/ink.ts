// What the words are coloured with. The colour is the shot's own, taken as an editor takes it with a dropper, and
// made light or dark enough to be read where it stands; what is behind it gives way as far as it must.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/ink.test.ts).
import { hsl, toHsl } from './colour';
import type { Paint } from './kits';

export type RGB = [number, number, number];
export interface Ink { main: RGB; /** For words that say little, and the other writing. */ quiet: RGB; /** Darker than what it stands on. */ dark: boolean; paint: Paint }
export const luma = ([r, g, b]: RGB) => r * 0.2126 + g * 0.7152 + b * 0.0722;
/** How plainly one is seen on the other, as an eye has it: blue is far darker to it than its numbers say. 1..21. */
export const plain = (a: RGB, behind: number): number => { const y = (c: number) => c ** 2.2, Y = y(a[0]) * 0.2126 + y(a[1]) * 0.7152 + y(a[2]) * 0.0722, B = y(Math.max(0, behind)); return (Math.max(Y, B) + 0.05) / (Math.min(Y, B) + 0.05); };
/** How far a letter's brightness must be from what is behind it, and how much of the light there may be taken away for it. */
export const APART = 0.4;
export const MOST = 0.55;
/** What light letters have to stand out from. */
const glare = (p: Place) => Math.max(p.light, (p.peak ?? 0) * 0.92);
const far = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

export interface Place { /** Mean brightness where it stands, 0..1, and its colour. */ light: number; /** The same under the word that has it brightest: a white shirt behind one of four. */ peak?: number; colour: RGB; /** How restless it is there, 0..1. */ busy: number; /** The shot's strongest colours. */ palette: { h: number; much: number }[] }

/** Letters that have turned stay light this long, s, before they may go dark again. Three flashes a second can bring on a seizure; this allows one. Dark ones may turn light at once: in the dark they are gone. */
export const STEADY = 1;
/** The ink a card may have now. `since`: how long ago it last turned. */
export const steady = (was: Ink, next: Ink, since: number): Ink => (next.dark && !was.dark && since >= 0 && since < STEADY ? was : next);
/** Dark letters need a bright, calm wall. On anything else they are lost, and light ones are not. */
export const wantsDark = (p: Place) => p.light > 0.54 + 0.5 * Math.min(0.4, p.busy);
/** How much of the light behind must go. */
export const dimmed = (ink: Ink, p: Place): number => (ink.dark ? 0 : Math.min(MOST, Math.max(0.24, 1 - (Math.min(luma(ink.main), luma(ink.quiet)) - APART) / Math.max(0.05, glare(p) + p.busy * 0.35))));
/** Can it be read there? */
export const reads = (ink: Ink, p: Place): boolean => (ink.dark ? p.light - Math.max(luma(ink.main), luma(ink.quiet)) > APART * 0.9 && p.light > 0.5 : Math.min(luma(ink.main), luma(ink.quiet)) - glare(p) * (1 - MOST) > APART * 0.8 && p.light < 0.74);

/** A colour as it is printed, not as a lamp gives it: pure yellow turns to gold, and green is held back. */
export function ripe(h: number): { h: number; s: number } {
  h = ((h % 360) + 360) % 360;
  return h > 46 && h < 75 ? { h: 46 + (h - 46) * 0.12, s: 0.95 } : h >= 75 && h < 165 ? { h, s: 0.72 } : { h, s: 0.95 };
}

/** `accent`: the song's own colour, a hue. It is the only one its words ever have, and they have it in every shot, but where they would stand on it. */
export function mix(p: Place, paint: Paint, duo: boolean, before: Ink | null, accent: number | null = null): Ink {
  // The same colour for as long as it can be read: a song doesn't change its mind with every line.
  const [on, full] = toHsl(...p.colour), comes = accent !== null && paint !== 'bone' && before?.paint === 'bone' && !(full > 0.22 && far(accent, on) < 40);
  if (before && !comes && (before.paint === paint || before.paint === 'bone') && reads(before, p) && !(before.dark && !wantsDark(p)) && (before.paint === paint || !p.palette.some((c) => c.much > 0.03))) return before;
  const dark = wantsDark(p), uh = on, us = full, tone = p.palette[0]?.h ?? 40;
  // The white of a film is never white, and its black never black.
  const bone: RGB = dark ? hsl(tone > 38 && tone < 165 ? 28 : tone, 0.3, 0.07) : hsl(tone, 0.32, 0.93);
  // A colour the shot has, but not the one it stands on.
  const free = (h: number) => !(us > 0.22 && far(h, uh) < 40);
  const own = accent === null ? p.palette.find((c) => c.much > 0.012 && free(c.h)) : free(accent) ? { h: accent } : undefined;
  if (paint === 'bone' || !own) return { main: bone, quiet: bone, dark, paint: 'bone' };
  // Darkened, yellow is mud.
  if (dark && own.h > 38 && own.h < 80) return { main: bone, quiet: bone, dark, paint: 'bone' };
  const { h, s } = ripe(own.h);
  if (paint === 'glow' && !dark) {
    // Blue light is dark light: it is made paler until it can be read.
    let l = 0.76; while (l < 0.9 && (luma(hsl(h, s, l)) - glare(p) * (1 - MOST) < APART * 0.95 || plain(hsl(h, s, l), glare(p) * (1 - MOST)) < 8)) l += 0.02;
    const main = hsl(h, s, l);
    return { main, quiet: duo ? bone : main, dark, paint };
  }
  const under = dark ? p.light : glare(p) * (1 - MOST);
  let main: RGB | null = null;
  for (let l = dark ? 0.4 : 0.54; dark ? l > 0.12 : l < 0.86; l += dark ? -0.02 : 0.02) { const c = hsl(h, dark ? s * 0.95 : s, l); if (dark ? p.light - luma(c) > APART : luma(c) - under > APART * (p.light < 0.12 ? 0.55 : p.light < 0.35 ? 0.8 : 1.05) && plain(c, under) > (dark ? 5.8 : 7.6)) { main = c; break; } }
  if (!main) return { main: bone, quiet: bone, dark, paint: 'bone' };
  return { main, quiet: duo ? bone : main, dark, paint: 'tint' };
}
