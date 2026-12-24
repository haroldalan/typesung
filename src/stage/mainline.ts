// Which way a line is written large: as it is sung, or as it is read. The other may stand small beneath.
// Word times belong to the words sung. The other writing follows them as Singable's does: when two
// fifths of the line has been sung, two fifths of either is filled in, whatever words they fall on.
import type { Line, Word } from './types';

export type Main = 'original' | 'romanized';

const letters = (s: string) => [...s.normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}]/gu, '')].length;
/** Written in our letters already. */
export const ours = (w: string) => !/[^\u0000-\u024f\u2000-\u206f]/.test(w);

/** When each of these texts is sung, by the share of the line it takes up. */
export function paced(words: Word[] | null | undefined, texts: string[]): { start: number; end: number }[] | null {
  const said = (words ?? []).map((w) => ({ ...w, n: letters(w.text) })).filter((w) => w.n);
  const all = said.reduce((a, w) => a + w.n, 0), total = texts.reduce((a, t) => a + letters(t), 0);
  if (!all || !total) return null;
  // Between two words, a text that begins there begins with the later one, and one that ends there ends with the earlier.
  const at = (share: number, ends: boolean) => {
    let done = 0;
    for (const w of said) {
      const to = done + w.n, p = share * all;
      if (ends ? p <= to + 1e-6 : p < to - 1e-6) return w.start + ((w.end - w.start) * Math.max(0, p - done)) / w.n;
      done = to;
    }
    return said[said.length - 1].end;
  };
  let k = 0;
  return texts.map((t) => { const start = at(k / total, false); k += letters(t); return { start, end: Math.max(at(k / total, true), start + 0.08) }; });
}

/** The reading of a line, without the words that were in our letters already. */
export function reading(line: Line): string {
  const flat = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const plain = line.text.split(/\s+/).filter((w) => flat(w) && ours(w)).map(flat);
  const words = (line.romanized ?? '').split(/\s+/).filter((w) => { const at = plain.indexOf(flat(w)); if (at < 0) return !!flat(w); plain.splice(at, 1); return false; });
  return words.join(' ').replace(/^[,.\s]+|[,\s]+$/g, '');
}

/** The line as it goes on the stage. One already in our letters is the same either way. */
export function cast(line: Line, main: Main, second: boolean): Line {
  const read = line.romanized?.trim();
  if (!read || ours(line.text)) return { ...line, under: '' };
  if (main === 'original') {
    const under = second ? reading(line) : '';
    // The words left out of the reading take their time with them.
    const foreign = line.words?.filter((w) => !ours(w.text)) ?? null;
    return { ...line, under, underWords: foreign?.length ? foreign : line.words };
  }
  const texts = read.split(/\s+/), times = paced(line.words, texts);
  return { ...line, text: read, said: line.text, words: times && texts.map((text, i) => ({ text, ...times[i] })), under: second ? line.text : '', underWords: line.words };
}
