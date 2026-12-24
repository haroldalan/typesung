// A line of a song is not a caption. It is said a few words at a time, and that is how it is shown: each card
// holds what one breath holds, its words come as they are sung, and the next card takes its place.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/cards.test.ts).
import { follows } from './reading';
import { bare, seeded, units } from './director';
import { light, wordsOf } from './typeset';
import { paced, ours } from './mainline';
import type { Line, Look, Word } from './types';

export interface Said { text: string; start: number; end: number; /** Says little: a, the, ooh, or sung by the others (in brackets). */ light: boolean; /** The word the card is about. */ key: boolean }
export interface Card {
  id: string; line: number; words: Said[]; in: number; out: number;
  loud: boolean; /** Sung this often in the song. */ repeats: number;
  /** The same words in the other writing, small beneath. */
  under: { text: string; at: number }[];
  /** Whose singing is known word by word; else it was guessed. */
  timed: boolean;
  /** Nothing follows for a while. */
  rest: boolean;
  /** It ends on a cut of the film, and is gone with the shot. */
  ends?: boolean;
}

/** Seconds a card's words come before they are sung: the eye needs longer than the ear. */
export const LEAD = 0.09;

const syllables = (w: string) => { const s = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); const dense = [...s].filter((c) => /[\u3040-\u9fff\uac00-\ud7af]/.test(c)).length; return dense || Math.max(1, (s.match(/[aeiouyàâäáãåèéêëìíîïòóôöõùúûüæœаеёиоуыэюя]+/g) ?? []).length) + s.length * 0.08; };

/** A line with a time for every word: the source's own, or a guess from how long each word takes to say. */
export function sung(line: Line, next: Line | undefined): { words: Word[]; timed: boolean } {
  if (line.words?.length) return { words: line.words, timed: true };
  const texts = wordsOf(line.text), sizes = texts.map(syllables), all = sizes.reduce((a, b) => a + b, 0);
  // Hardly anybody sings slower than two syllables a second or so: what is left is a pause. Guessed words run a little ahead: late is worse.
  const room = Math.max(0.5, Math.min(line.end, next?.start ?? Infinity) - line.start), takes = Math.min(room * 0.86, all * 0.42 + 0.25);
  let t = line.start;
  return { words: texts.map((text, i) => { const start = t; t += (takes * sizes[i]) / all; return { text, start, end: t }; }), timed: false };
}

const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
/** The source's times laid on the words as they are set: it may time syllables, or break words elsewhere. */
function laid(words: Word[], texts: string[]): { start: number; end: number }[] {
  const marks: { s: number; e: number }[] = [];
  for (const w of words) { const cs = [...flat(w.text)]; cs.forEach((_, k) => marks.push({ s: w.start + ((w.end - w.start) * k) / cs.length, e: w.start + ((w.end - w.start) * (k + 1)) / cs.length })); }
  const total = texts.reduce((a, w) => a + [...flat(w)].length, 0);
  if (!marks.length || Math.abs(total - marks.length) > Math.max(2, total * 0.15)) return paced(words, texts) ?? texts.map(() => ({ start: words[0]?.start ?? 0, end: words[words.length - 1]?.end ?? 0 }));
  let k = 0;
  return texts.map((w) => { const len = [...flat(w)].length, a = marks[Math.min(k, marks.length - 1)], b = marks[Math.min(Math.max(k, k + len - 1), marks.length - 1)]; k += len; return { start: a.s, end: Math.max(b.e, a.s + 0.08) }; });
}

/** Typewriter marks become a typographer's; the comma at the end of a card says nothing the card doesn't. */
export const tidy = (w: string) => w.replace(/(^|[\s(\[])'(?=\p{L})/gu, '$1\u2019').replace(/'/g, '\u2019').replace(/"/g, '');
/** A chant written as one long word is sung beat by beat, and shown so. */
export const beats = (w: string): string[] => { const p = w.split(/(?<=-)(?=[\p{L}\p{N}])/u); return p.length > 2 && units(w) > 9 ? p.map((x, i) => (i < p.length - 1 ? x.replace(/-$/, '') : x)) : [w]; };
const trimmed = (w: string) => w.replace(/[,;:.\u3001\u3002，]+$/u, '');

/** How many letters a card holds at most. */
const ROOM = { loud: 15, bold: 21, cinema: 25 };

const DONE_TO = /^(?:me|him|them|us|it)$/, DOING = /^(?:i|im|ive|ill|id|you|youre|youll|we|were|well|they|theyre|he|hes|she|shes)$/;
/** Where to break a line: evenly, where the singer breathes, and never after a word that leans on the next. */
export function breaks(words: { text: string; start: number; end: number; light: boolean }[], room: number): number[] {
  const n = words.length, cost: number[] = Array(n + 1).fill(Infinity), from: number[] = Array(n + 1).fill(0);
  cost[0] = 0;
  for (let j = 1; j <= n; j++) for (let i = 0; i < j; i++) {
    const u = units(words.slice(i, j).map((w) => w.text).join(' ')), long = (words[j]?.start ?? words[j - 1].end) - words[i].start;
    let c = cost[i] + 1;
    if (u > room) c += j - i === 1 ? 0.2 : (u - room) * 0.7;
    else c += ((room - u) / room) ** 2 * 0.8;
    // Gone before it was read.
    if (long < 0.55 + u * 0.03) c += (0.55 + u * 0.03 - long) * 4;
    if (j < n) {
      const w = words[j - 1], pause = words[j].start - w.end;
      if (/[,.;:!?\u3001\u3002，)]$/.test(w.text)) c -= 0.75; else if (w.light) c += 0.55;
      if (pause > 0.22 && !DONE_TO.test(flat(words[j].text))) c -= 0.6;
      if (/^[(\[]/.test(words[j].text)) c -= 0.5;
      // What is done to somebody stays with the doing of it, and somebody new doing something is a place to begin.
      const next = flat(words[j].text), closed = /[,.;:!?)]$/.test(w.text);
      if (!closed && !w.light && DONE_TO.test(next)) c += 1.9;
      else if (DOING.test(next) && (!w.light || DONE_TO.test(flat(w.text)))) c -= 0.35;
    }
    if (j - i === 1 && words[i].light && n > 1) c += 0.9;
    if (c < cost[j]) { cost[j] = c; from[j] = i; }
  }
  const out: number[] = [];
  for (let j = n; j > 0; j = from[j]) out.unshift(from[j]);
  return out;
}

export function cards(id: string, lines: Line[], loud: boolean[], look: Look): Card[] {
  const out: Card[] = [];
  lines.forEach((line, li) => {
    const next = lines[li + 1], { words: times, timed } = sung(line, next), texts = wordsOf(line.text).flatMap(beats);
    if (!texts.length) return;
    const at = laid(times, texts);
    let inside = false;
    const words = texts.map((raw, i) => {
      if (/[(\[]/.test(raw)) inside = true;
      const others = inside; if (/[)\]]/.test(raw)) inside = false;
      return { raw, text: tidy(raw).replace(/[()\[\]\uff08\uff09]/g, ''), ...at[i], light: light(raw) || others };
    });
    const room = loud[li] ? (look === 'cinema' ? 20 : ROOM.loud) : ROOM[look === 'cinema' ? 'cinema' : 'bold'];
    // Now and then a short, slow line is said word by word, each as large as it goes.
    const slow = (words[words.length - 1].end - words[0].start) / words.length;
    const alone = loud[li] && look !== 'cinema' && words.length >= 2 && words.length <= 5 && slow > 0.38 && line.repeats >= 2 && seeded(id + bare(line) + 'alone')() < 0.5;
    const cuts = alone ? words.map((_, i) => i).filter((i) => !i || !words[i - 1].light) : breaks(words.map((w) => ({ ...w, text: w.raw })), room);
    // The other writing goes with the words it is sung on.
    const small = line.under ? wordsOf(line.under).flatMap(beats) : [];
    // Word for word, where both have as many: a reading's letters say little about how long it takes to say.
    // A reading leaves out what was in our letters already: then it goes with the words that weren't.
    const foreign = at.filter((_, i) => !ours(texts[i]));
    const read = small.length ? follows(texts.join(''), small) : null, owner = texts.flatMap((w, i) => [...flat(w)].map(() => i));
    const smallAt = read ? read.map((c) => at[owner[Math.min(c, owner.length - 1)]]) : small.length === texts.length ? at : small.length === foreign.length ? foreign : small.length ? paced(line.underWords ?? times, small) ?? small.map(() => ({ start: line.start, end: line.end })) : [];
    cuts.forEach((from, k) => {
      const to = cuts[k + 1] ?? words.length, mine = words.slice(from, to), start = mine[0].start, until = to < words.length ? words[to].start : Infinity;
      const heavy = mine.map((w, i) => ({ i, weight: w.light ? -10 : units(w.text) * 0.5 + (i === mine.length - 1 ? 2 : 0) + (w.end - w.start) * 2 })).sort((a, b) => b.weight - a.weight)[0];
      // Each comes with a word of the large writing, never by itself.
      const beside = (at: number) => mine.reduce((a, b) => (Math.abs(b.start - at) < Math.abs(a.start - at) ? b : a)).start;
      const under = small.map((text, i) => ({ text, at: smallAt[i].start })).filter((s) => (k === 0 || s.at >= start - 0.02) && s.at < until - 0.02).map((s) => ({ text: s.text.replace(/[,;]+$/, ''), at: beside(s.at) }));
      out.push({
        id: `${li}.${k}`, line: li, in: start - LEAD, out: mine[mine.length - 1].end, loud: loud[li], repeats: line.repeats, under, timed, rest: false,
        words: mine.map((w, i) => ({ text: i === mine.length - 1 || /[,.]$/.test(w.text) ? trimmed(w.text) || w.text : w.text, start: w.start, end: w.end, light: w.light, key: i === heavy.i })),
      });
    });
  });
  out.forEach((c, i) => {
    const next = out[i + 1];
    // It stays while nothing else is sung, though not for long, and is gone when the next one comes.
    c.out = Math.min(next?.in ?? Infinity, c.out + (c.loud ? 1.3 : 1));
    if (c.out < c.in + 0.2) c.out = c.in + 0.2;
    // Time to go slowly, without lying over the one that follows.
    c.rest = (next?.in ?? Infinity) - c.out > 0.5;
  });
  return out;
}

/** A card in two, as an editor cuts a line: the words before number `k` end at `t`, with the shot; the rest come after it, in a place of their own. */
export function parted(c: Card, k: number, t: number, ends = true): [Card, Card] {
  const from = c.words[k].start - 0.01, late = (at: number) => Math.max(at, t + LEAD), rest = c.words.slice(k).map((w) => ({ ...w, start: late(w.start), end: Math.max(w.end, late(w.start) + 0.1) }));
  return [
    { ...c, words: c.words.slice(0, k), under: c.under.filter((u) => u.at < from), out: t, rest: false, ends },
    { ...c, id: `${c.id}/${k}`, words: rest, under: c.under.filter((u) => u.at >= from).map((u) => ({ ...u, at: late(u.at) })), in: rest[0].start - LEAD, out: Math.max(c.out, rest[rest.length - 1].start + 0.3) },
  ];
}
