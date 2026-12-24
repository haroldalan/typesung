// Fits lyrics timed to a recording onto a video that isn't cut the same: an intro before the
// song, a scene in the middle. The video's own captions say when each line is really sung.
import type { Caption, CaptionTrack } from './video';

export interface Timed { start: number; text: string }

const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
function pairs(s: string): Map<string, number> { const m = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) ?? 0) + 1); } return m; }
/** 0..1: how alike two texts read. */
export function alike(a: string, b: string): number {
  const x = flat(a), y = flat(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const p = pairs(x), q = pairs(y); let n = 0;
  for (const [k, c] of p) n += Math.min(c, q.get(k) ?? 0);
  return (2 * n) / (x.length + y.length - 2);
}

/** Captions that are sung words: no "[Music]", no note signs, no lone names. */
export function sungCaptions(cs: Caption[]): Caption[] {
  return cs.map((c) => ({ ...c, text: c.text.replace(/[\u2669-\u266f]/g, ' ').replace(/\[[^\]]*\]|\([^)]*(?:music|applause|\uc74c\uc545)[^)]*\)/gi, ' ').replace(/\s+/g, ' ').trim() })).filter((c) => flat(c.text).length > 0);
}

/** How far the video runs behind the recording at each line, by lines that read the same in both. Null: too few do. */
function byText(lines: Timed[], caps: Caption[]): (number | null)[] | null {
  const n = lines.length, m = caps.length;
  // Best in-order pairing: each line with one caption (or two captions run together).
  const sim: number[][] = lines.map((l) => caps.map((c, j) => { const one = alike(l.text, c.text); if (one >= 0.6) return one; const two = j + 1 < m ? alike(l.text, `${c.text} ${caps[j + 1].text}`) : 0; const part = flat(c.text).length >= 5 && flat(l.text).startsWith(flat(c.text)) ? 0.7 : 0; return Math.max(one, two * 0.98, part); }));
  const best = Array.from({ length: n + 1 }, () => new Float32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], sim[i][j] >= 0.55 ? sim[i][j] + best[i + 1][j + 1] : 0);
  const got: (number | null)[] = lines.map(() => null);
  let i = 0, j = 0, count = 0;
  while (i < n && j < m) {
    if (sim[i][j] >= 0.55 && Math.abs(best[i][j] - (sim[i][j] + best[i + 1][j + 1])) < 1e-4) { got[i] = caps[j].start - lines[i].start; count++; i++; j++; } else if (best[i + 1][j] >= best[i][j + 1]) i++; else j++;
  }
  return count >= Math.max(4, n * 0.3) ? got : null;
}

interface Letter { a: string; t: number; line: number }
/** Every letter with the moment it is sung, near enough: spread over its line, or over each word where words have times. */
function letters(lines: Timed[], words?: (i: number) => { start: number; text: string }[] | undefined): Letter[] {
  return lines.flatMap((l, line) => {
    const next = lines[line + 1]?.start ?? Infinity, known = words?.(line);
    const spread = (text: string, from: number, until: number): Letter[] => { const f = [...flat(text)]; const to = Math.min(until, from + f.length * (/[\u3040-\u9fff\uac00-\ud7af]/.test(text) ? 0.32 : 0.115) + 0.9); return f.map((a, k) => ({ a, t: from + ((to - from) * k) / f.length, line })); };
    if (!known?.length) return spread(l.text, l.start, Math.max(next, l.start + 0.3));
    return known.flatMap((w, i) => spread(w.text, w.start, Math.max(known[i + 1]?.start ?? next, w.start + 0.1)));
  });
}
/**
 * Captions a machine misheard, where no line reads right but scraps of many do: every scrap found in both
 * says a shift, and by chance they say all sorts. The one that scraps from all over the song agree on is it.
 */
export function byScraps(lines: Timed[], caps: Caption[]): number | null {
  const size = /[\u3040-\u9fff\uac00-\ud7af]/.test(lines.map((l) => l.text).join('')) ? 2 : 4;
  const index = (ls: Letter[]) => { const m = new Map<string, Letter[]>(); for (let i = 0; i + size <= ls.length; i++) { if (ls[i + size - 1].t - ls[i].t > 3) continue; const k = ls.slice(i, i + size).map((x) => x.a).join(''); const at = m.get(k); if (at) at.push(ls[i]); else m.set(k, [ls[i]]); } return m; };
  const ours = index(letters(lines)), theirs = index(letters(caps, (i) => caps[i].words));
  const votes: { d: number; w: number; l: Letter; c: Letter }[] = [];
  // A scrap that comes round often says little.
  for (const [k, ls] of ours) { const cs = theirs.get(k); if (cs && ls.length * cs.length <= 400) for (const l of ls) for (const c of cs) votes.push({ d: c.t - l.t, w: 1 / Math.sqrt(ls.length * cs.length), l, c }); }
  const LOW = -60, STEP = 0.1, score = new Float32Array(2101);
  for (const v of votes) for (let i = Math.max(0, Math.ceil((v.d - 1 - LOW) / STEP)); i < score.length && LOW + i * STEP < v.d + 1; i++) score[i] += v.w * (1 - Math.abs(v.d - (LOW + i * STEP)));
  let top = 0; score.forEach((s, i) => { if (s > score[top]) top = i; });
  let next = 0; score.forEach((s, i) => { if (Math.abs(i - top) * STEP > 3) next = Math.max(next, s); });
  const at = LOW + top * STEP, near = votes.filter((v) => Math.abs(v.d - at) < 1.5);
  const heard = near.map((v) => v.c.t);
  if (score[top] < 5 || score[top] < next * 3 || new Set(near.map((v) => v.l.line)).size < Math.max(5, lines.length * 0.12) || Math.max(...heard) - Math.min(...heard) < 30) return null;
  return median(near.map((v) => v.d));
}

/** The one shift that lands most lines on a caption's start, whatever language the captions are in. */
function byRhythm(lines: Timed[], caps: Caption[]): number | null {
  if (lines.length < 8 || caps.length < 8) return null;
  const starts = caps.map((c) => c.start).sort((a, b) => a - b);
  const near = (t: number) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (starts[mid] < t) lo = mid + 1; else hi = mid; } return Math.min(Math.abs(starts[lo] - t), lo ? Math.abs(starts[lo - 1] - t) : 9); };
  const score = (d: number) => lines.reduce((a, l) => a + Math.max(0, 1 - near(l.start + d) / 0.4), 0) / lines.length;
  let best = 0, at = 0; const all: [number, number][] = [];
  for (let d = -60; d <= 150; d += 0.1) { const s = score(d); all.push([d, s]); if (s > best) { best = s; at = d; } }
  const second = Math.max(...all.filter(([d]) => Math.abs(d - at) > 1.2).map(([, s]) => s));
  return best >= 0.5 && best > second * 1.3 ? at : null;
}

export const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

/**
 * A video with a verse cut out: what comes after it moves back, and the verse's own lines would land on top of lines
 * that are sung. Lines come in the song's order or not at all. Between the last line heard before a cut and the first after
 * it, those nearest to either are kept until the two sides meet; the rest was cut, and is null.
 */
export function inOrder(lines: Timed[], shift: number[], read: (number | null)[]): (number | null)[] {
  const out: (number | null)[] = [...shift], heard = read.map((d, i) => d !== null && Math.abs(d - shift[i]) <= 1.2);
  for (let i = 1; i < lines.length; i++) {
    if (shift[i] > shift[i - 1] - 1) continue;
    const early = shift[i - 1], late = shift[i];
    let a = i - 1, b = i;
    while (a > 0 && !heard[a] && shift[a - 1] === early) a--;
    while (b < lines.length - 1 && !heard[b] && shift[b + 1] === late) b++;
    for (let k = a + 1; k < b; k++) out[k] = null;
    let from = a + 1, to = b - 1, begun = lines[a].start + early, until = lines[b].start + late;
    while (from <= to) {
      const x = lines[from].start + early, y = lines[to].start + late, fits = x < until - 1, may = y > begun + 1;
      if (!fits && !may) break;
      if (fits && (!may || x - begun <= until - y)) { out[from++] = early; begun = x; } else { out[to--] = late; until = y; }
    }
  }
  return out;
}

/** Seconds to add to each line, or null when the captions can't say. A line that is null was cut from the video. */
export function fitToCaptions(lines: Timed[], captions: Caption[], wordsOnly = false): (number | null)[] | null {
  const caps = sungCaptions(captions);
  const read = byText(lines, caps);
  const settled = read && settle(read);
  if (settled || wordsOnly) return settled && inOrder(lines, settled, read!);
  // Lines that read right but disagree on the shift: captions that break in the middle of lines. Their scraps still tell.
  const d = byScraps(lines, caps) ?? (read ? null : byRhythm(lines, caps));
  return d === null ? null : lines.map(() => d);
}

/** The offset most of these share, and how many do. */
function shared(ds: number[]): { d: number; n: number } {
  let best = { d: ds[0], n: 0 };
  for (const d of ds) { const near = ds.filter((x) => Math.abs(x - d) <= 0.5); if (near.length > best.n) best = { d: median(near), n: near.length }; }
  return best;
}

/**
 * One offset for the song, and another only where a run of lines agrees on it: a scene in the
 * middle of the video moves everything after it, but a chant paired with its own next round,
 * a few seconds off, moves nothing.
 */
export function settle(read: (number | null)[]): number[] | null {
  const known = read.flatMap((d, i) => (d === null ? [] : [{ i, d }]));
  if (!known.length) return null;
  const all = shared(known.map((k) => k.d));
  const out: (number | null)[] = read.map((_, i) => {
    const close = [...known].sort((a, b) => Math.abs(a.i - i) - Math.abs(b.i - i)).slice(0, 7).map((k) => k.d);
    const here = shared(close);
    return here.n >= 5 ? here.d : null;
  });
  // Lines between two runs go with the nearer one; with no run at all, the whole song's offset.
  const set = out.flatMap((d, i) => (d === null ? [] : [i]));
  const full = out.map((d, i) => d ?? (set.length ? out[set.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))]! : all.d));
  const agree = known.filter((k) => Math.abs(k.d - full[k.i]) <= 1.2).length;
  return agree < known.length * 0.6 ? null : full;
}

const base = (l: string) => l.toLowerCase().split('-')[0];
/** The caption track to read: one in the language sung, written by people, if there is one. `sung`: it is the words themselves. */
export function pickTrack(tracks: CaptionTrack[], title: string): { track: CaptionTrack; sung: boolean } | null {
  if (!tracks.length) return null;
  const auto = tracks.find((t) => t.auto);
  const byTitle = /[\uac00-\ud7af]/.test(title) ? 'ko' : /[\u3040-\u30ff]/.test(title) ? 'ja' : /[\u0900-\u097f]/.test(title) ? 'hi' : null;
  const lang = auto ? base(auto.lang) : byTitle;
  const people = tracks.filter((t) => !t.auto && !/latn/i.test(t.lang));
  const own = lang ? people.find((t) => base(t.lang) === lang) : people.length === 1 ? people[0] : undefined;
  if (own) return { track: own, sung: true };
  if (auto) return { track: auto, sung: true };
  const any = people.find((t) => base(t.lang) === 'en') ?? people[0] ?? tracks[0];
  return { track: any, sung: false };
}
