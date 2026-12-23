// Lyrics the listener said are not this song's, remembered by marks of their running text: enough to
// know the same words again in another site's copy, whatever its timing and wherever it breaks its lines.
export type Marks = number[];

const LONG = 8;
export function marksOf(lines: { text: string }[]): Marks {
  const all = [...lines.map((l) => l.text).join('').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '')];
  const out = new Set<number>();
  for (let i = 0; i + LONG <= all.length; i++) {
    let h = 2166136261;
    for (let k = 0; k < LONG; k++) h = Math.imul(h ^ all[i + k].codePointAt(0)!, 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507); h = (h ^ (h >>> 13)) >>> 0;
    // One in four is enough to tell, and small to keep.
    if (h % 4 === 0) out.add(h);
  }
  return [...out];
}
/** The same words, near enough: sites differ in a line or two. */
export function sameWords(marks: Marks, lines: { text: string }[]): boolean {
  const theirs = marksOf(lines), known = new Set(marks);
  return theirs.length > 0 && theirs.filter((m) => known.has(m)).length > theirs.length * 0.5;
}
