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
    const basic = name === 'Grotesk' || name.startsWith('Serif') && !/KR|JP/.test(name);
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
  /** Letters in capitals (scripts that have them). */
  caps: boolean;
  /** Has a width axis: rows are fitted by drawing the letters wider or narrower, not by stretching them. */
  elastic: boolean;
  tracking: number;
  /** Space between words, in em. */
  space: number;
}

export const VOICES = {
  loud: { family: `${fam('Grotesk', 'BlackHan', 'Dela', 'AnekDeva', 'AnekTamil')}, "Arial Black", system-ui, sans-serif`, weight: 860, caps: true, elastic: true, tracking: -0.03, space: 0.27 },
  /** The same hand, speaking: verses. */
  plain: { family: `${fam('Grotesk', 'SansKR', 'SansJP', 'AnekDeva', 'AnekTamil')}, system-ui, sans-serif`, weight: 700, caps: false, elastic: false, tracking: -0.022, space: 0.25 },
  serif: { family: `${fam('Serif', 'SerifKR', 'SerifJP', 'AnekDeva', 'AnekTamil')}, Georgia, serif`, weight: 480, caps: false, elastic: false, tracking: -0.03, space: 0.22 },
  italic: { family: `${fam('SerifItalic', 'SerifKR', 'SerifJP', 'AnekDeva', 'AnekTamil')}, Georgia, serif`, weight: 470, caps: false, elastic: false, tracking: -0.025, space: 0.22 },
  small: { family: `${fam('Grotesk', 'SansKR', 'SansJP', 'AnekDeva', 'AnekTamil')}, system-ui, sans-serif`, weight: 560, caps: false, elastic: false, tracking: 0.005, space: 0.28 },
} satisfies Record<string, Voice>;
export type VoiceName = keyof typeof VOICES;
