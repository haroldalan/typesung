import { FACES } from './fonts.gen';

const loaded = new Map<string, Promise<void>>();
const PREFIX = 'LV ';

function needs(ranges: number[], points: Set<number>): boolean {
  for (const p of points) for (let i = 0; i < ranges.length; i += 2) if (p >= ranges[i] && p <= ranges[i + 1]) return true;
  return false;
}

/** Reads the slices of every typeface that `text` needs. Bytes, not addresses: the page's own rules on fonts don't apply. */
export async function loadFonts(text: string, urlOf: (file: string) => string): Promise<void> {
  const points = new Set<number>([...text, ...text.toUpperCase(), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz '].map((c) => c.codePointAt(0)!));
  const jobs: Promise<void>[] = [];
  for (const [name, face] of Object.entries(FACES)) {
    const basic = /^(?:Grotesk|Anton|Instrument)/.test(name) || (name.startsWith('Serif') && !/KR|JP/.test(name));
    for (const [file, ranges] of face.slices) {
      // A typeface for another script is only read for that script's letters.
      const pts = basic ? points : new Set([...points].filter((p) => p > 0x2ff));
      if (!needs(ranges, pts)) continue;
      let job = loaded.get(file);
      if (!job) {
        job = (async () => {
          const bytes = await (await fetch(urlOf(file))).arrayBuffer();
          const range = [];
          for (let i = 0; i < ranges.length; i += 2) range.push(`U+${ranges[i].toString(16)}-${ranges[i + 1].toString(16)}`);
          const f = new FontFace(PREFIX + name, bytes, { weight: face.weight, ...(face.stretch ? { stretch: face.stretch } : {}), unicodeRange: range.join(',') });
          await f.load();
          document.fonts.add(f);
        })().catch(() => { loaded.delete(file); });
        loaded.set(file, job);
      }
      jobs.push(job);
    }
  }
  await Promise.all(jobs);
}

const fam = (...n: string[]) => n.map((x) => `"${PREFIX}${x}"`).join(', ');

export interface Voice {
  family: string;
  weight: number;
  /** How letters are written, whatever the source has. */
  letters: 'upper' | 'lower' | 'as written';
  /** Width of the letters, where the typeface has an axis for it. */
  stretch: CanvasFontStretch;
  /** Between letters, em. */
  tracking: number;
  /** Between words, em. */
  space: number;
}

const HEAVY = ['BlackHan', 'Dela', 'AnekDeva', 'AnekTamil'], PLAIN = ['SansKR', 'SansJP', 'AnekDeva', 'AnekTamil'], BOOK = ['SerifKR', 'SerifJP', 'AnekDeva', 'AnekTamil'];
const SANS = 'system-ui, sans-serif', ROMAN = 'Georgia, serif';
export const VOICES = {
  /** A poster's capitals: tall, narrow, black. Anton is so by itself; the typefaces of other scripts have to be asked. */
  poster: { family: `${fam('Anton', ...HEAVY)}, Impact, ${SANS}`, weight: 800, letters: 'upper', stretch: 'condensed', tracking: -0.008, space: 0.24 },
  /** The same loudness, drawn out wide. */
  wide: { family: `${fam('Grotesk', ...HEAVY)}, "Arial Black", ${SANS}`, weight: 840, letters: 'upper', stretch: 'expanded', tracking: -0.045, space: 0.33 },
  /** Heavy small letters, set tight. */
  tight: { family: `${fam('Grotesk', ...PLAIN)}, ${SANS}`, weight: 740, letters: 'lower', stretch: 'normal', tracking: -0.058, space: 0.25 },
  /** Quiet and modern: a film's opening titles. */
  hush: { family: `${fam('Grotesk', ...PLAIN)}, ${SANS}`, weight: 480, letters: 'as written', stretch: 'normal', tracking: -0.045, space: 0.23 },
  roman: { family: `${fam('Instrument', ...BOOK)}, ${ROMAN}`, weight: 400, letters: 'as written', stretch: 'normal', tracking: -0.028, space: 0.21 },
  lean: { family: `${fam('InstrumentItalic', ...BOOK)}, ${ROMAN}`, weight: 400, letters: 'as written', stretch: 'normal', tracking: -0.028, space: 0.21 },
  /** High contrast, for large sizes. */
  didone: { family: `${fam('Serif', ...BOOK)}, ${ROMAN}`, weight: 400, letters: 'as written', stretch: 'normal', tracking: -0.035, space: 0.2 },
  didoneLean: { family: `${fam('SerifItalic', ...BOOK)}, ${ROMAN}`, weight: 400, letters: 'as written', stretch: 'normal', tracking: -0.03, space: 0.2 },
  /** How a line is read, beneath it. */
  small: { family: `${fam('Grotesk', ...PLAIN)}, ${SANS}`, weight: 540, letters: 'as written', stretch: 'normal', tracking: -0.005, space: 0.27 },
} satisfies Record<string, Voice>;
export type VoiceName = keyof typeof VOICES;
