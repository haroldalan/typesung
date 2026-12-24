// What a song looks like: its type, how its words move, and what they are made of. Chosen once, from the song
// itself, and kept from its first word to its last: that is most of what makes it look like somebody made it.
import { seeded, units } from './director';
import type { VoiceName } from './fonts';
import type { Look, Song } from './types';

/** punch: lands on the picture. rise: out of its own baseline, letter by letter. rush: in from the side, smeared. flash: switched on, like a lamp. breathe: letter by letter out of a blur. develop: comes up like a print. */
export type Enter = 'punch' | 'rise' | 'rush' | 'flash' | 'breathe' | 'develop';
/** tint: the picture's own strongest colour. glow: light, and it falls on what is around it. bone: the white of the film. */
export type Paint = 'tint' | 'glow' | 'bone';
export interface Kit {
  name: string;
  voice: VoiceName;
  /** For the word a card is about; and for words that say little. */
  key: VoiceName; light: VoiceName;
  /** Sizes against the other words. */
  keySize: number; lightSize: number;
  /** Between rows, in capitals' heights. */
  lead: number;
  /** Small words hang from the top of the tall ones beside them. */
  hang: boolean;
  /** Rows: against one edge, or stepping across. */
  step: boolean;
  enter: Enter; /** Loud lines. */ hit: Enter;
  paint: Paint;
  /** Only the key word takes the colour. */
  duo: boolean;
  /** Tallest capitals of a loud card, and of a spoken one, in stage heights. */
  tall: number; mid: number;
}

const BOLD: Omit<Kit, 'paint' | 'duo'>[] = [
  { name: 'poster', voice: 'poster', key: 'poster', light: 'poster', keySize: 1.5, lightSize: 0.46, lead: 0.12, hang: false, step: false, enter: 'punch', hit: 'punch', tall: 0.36, mid: 0.2 },
  { name: 'marquee', voice: 'poster', key: 'poster', light: 'tight', keySize: 1.35, lightSize: 0.42, lead: 0.13, hang: true, step: true, enter: 'rise', hit: 'flash', tall: 0.36, mid: 0.2 },
  { name: 'wide', voice: 'wide', key: 'wide', light: 'wide', keySize: 1.4, lightSize: 0.5, lead: 0.2, hang: false, step: true, enter: 'rush', hit: 'punch', tall: 0.22, mid: 0.13 },
  { name: 'tight', voice: 'tight', key: 'tight', light: 'tight', keySize: 1.45, lightSize: 0.62, lead: 0.16, hang: false, step: false, enter: 'punch', hit: 'rush', tall: 0.25, mid: 0.145 },
];
const CINEMA: Omit<Kit, 'paint' | 'duo'>[] = [
  { name: 'letter', voice: 'roman', key: 'lean', light: 'roman', keySize: 1.4, lightSize: 0.72, lead: 0.34, hang: false, step: true, enter: 'breathe', hit: 'breathe', tall: 0.2, mid: 0.115 },
  { name: 'didone', voice: 'didone', key: 'didoneLean', light: 'didone', keySize: 1.4, lightSize: 0.66, lead: 0.34, hang: false, step: true, enter: 'develop', hit: 'breathe', tall: 0.2, mid: 0.11 },
  { name: 'titles', voice: 'hush', key: 'hush', light: 'hush', keySize: 1.25, lightSize: 0.8, lead: 0.34, hang: false, step: true, enter: 'breathe', hit: 'develop', tall: 0.17, mid: 0.095 },
];

export function kitFor(song: Song, look: Look): Kit {
  const rnd = seeded(song.id + look + 'kit'), all = look === 'cinema' ? CINEMA : BOLD;
  const L = song.lines, time = L.reduce((a, l) => a + Math.max(0.8, l.end - l.start), 0), rate = L.reduce((a, l) => a + units(l.text), 0) / Math.max(1, time);
  // Quick songs are set narrow: there is more to say in the same room.
  const pool = look !== 'cinema' && rate > 15 ? all.filter((k) => k.name !== 'wide') : all;
  const base = pool[Math.floor(rnd() * pool.length)], p = rnd();
  const paint: Paint = look === 'cinema' ? (p < 0.62 ? 'bone' : p < 0.85 ? 'glow' : 'tint') : p < 0.52 ? 'tint' : 'glow';
  // Colour says which word matters, so it is kept for that one.
  return { ...base, paint, duo: true };
}
