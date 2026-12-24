// Which word of a Japanese line each word of its reading in our letters belongs to. The kana in the line say how they
// are read, and so hold the reading in place; what the characters between them are read as is whatever is left between.
// The words for "of" and "to" that are written one way and said another stand by themselves in a reading.
const ROWS: Record<string, string> = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o', か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'shi', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'ji', ず: 'zu', ぜ: 'ze', ぞ: 'zo', た: 'ta', ち: 'chi', つ: 'tsu', て: 'te', と: 'to',
  だ: 'da', ぢ: 'ji', づ: 'zu', で: 'de', ど: 'do', な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no', は: '(?:ha|(?<= )wa)', ひ: 'hi', ふ: 'fu', へ: '(?:he|(?<= )e)', ほ: 'ho',
  ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo', ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po', ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo', ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro', わ: 'wa', を: '(?<=^| )w?o(?= |$)', ん: '[nm]', ゔ: 'vu',
};
const SMALL: Record<string, string> = { ゃ: 'a', ゅ: 'u', ょ: 'o', ぁ: 'a', ぃ: 'i', ぅ: 'u', ぇ: 'e', ぉ: 'o' };
const hira = (s: string) => s.replace(/[\u30a1-\u30f4]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const plain = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

/** For each word of the reading, the place in the line (counted in letters, marks left out) of what it reads; null if the two don't fit. */
export function follows(line: string, reading: string[]): number[] | null {
  const cs = [...hira(line.normalize('NFKC').toLowerCase()).replace(/[^\p{L}\p{N}\p{M}ー]/gu, '')], all = reading.map(plain), said = all.join(' ');
  if (!cs.some((c) => ROWS[c]) || cs.length > 80 || !said.trim()) return null;
  // Pieces of the line, each with where it begins and what it may be read as.
  const parts: { from: number; as: string }[] = [];
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i], small = SMALL[cs[i + 1]], row = ROWS[c];
    if (row && small) { const head = row.replace(/[aiueo]$/, ''); parts.push({ from: i, as: `${head}y?${small}` }); i++; }
    // A long vowel may be written long, or not at all.
    else if (c === 'う' || c === 'ー' || c === 'い' || c === 'お') parts.push({ from: i, as: parts.length ? (c === 'ー' ? '[aiueo]?' : `${ROWS[c]}?`) : ROWS[c] ?? '' });
    else if (c === 'っ') parts.push({ from: i, as: '[a-z]?' });
    else if (row) parts.push({ from: i, as: row });
    else if (/[a-z0-9]/.test(c)) parts.push({ from: i, as: `${c}?` });
    else { let k = i; while (k + 1 < cs.length && !ROWS[cs[k + 1]] && !/[a-z0-9っー]/.test(cs[k + 1])) k++; parts.push({ from: i, as: `[a-z0-9 ]{${k - i + 1},${(k - i + 1) * 5}}?` }); i = k; }
  }
  if (parts.filter((p) => p.as.startsWith('[a-z0-9 ]')).length > 9) return null;
  const m = new RegExp(`^${parts.map((p) => `(${p.as})`).join(' ?')}$`, 'd').exec(said) as (RegExpExecArray & { indices: [number, number][] }) | null;
  if (!m) return null;
  let at = 0;
  return all.map((w) => { let k = 0; parts.forEach((p, i) => { const [a, b] = m.indices[i + 1]; if (a <= at && b > at) k = i; }); at += w.length + 1; return parts[k].from; });
}
