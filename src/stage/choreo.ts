// How each line moves: how it comes in, what it does while it is up, and how it goes. Planned for the
// whole song at once, so that verses keep still and the lines the song returns to have somewhere to go.
// Nothing here draws or reads the page, so the rules can be tested as they are (tests/choreo.test.ts).
import { seeded, type Shot } from './director';
import { wordsOf } from './typeset';
import type { Line, Look, Song } from './types';

/** rise, drop: out of its own baseline, or down into it. slam: lands on the picture. slide: in from its own side. gather: spreads from its middle. tip: swings upright. focus: out of a blur. settle: the same, sinking into place. */
export type Enter = 'rise' | 'drop' | 'slam' | 'slide' | 'gather' | 'tip' | 'focus' | 'settle';
/** push: towards us. part: its rows draw apart. track: its rows pass each other. */
export type Hold = 'still' | 'push' | 'part' | 'track';
/** up, down, aside: pushed out the way the next line comes in. knock: struck by it. through: past the camera. */
export type Exit = 'fade' | 'up' | 'down' | 'aside' | 'knock' | 'through' | 'scatter' | 'fall' | 'recede';
export interface Move { enter: Enter; hold: Hold; exit: Exit; /** How far the song has opened up here, 0..1. */ drive: number }

export const CALM: Move = { enter: 'focus', hold: 'still', exit: 'fade', drive: 0 };

const key = (l: Line) => l.text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// ---- what the words say -------------------------------------------------------------------
type Sense = 'fall' | 'rise' | 'break' | 'stop' | 'run' | 'leave' | 'turn';
const SAID: [Sense, RegExp][] = [
  ['fall', /^(?:fall(?:s|ing|en|in)?|fell|down|drop(?:s|ped|ping)?|sink(?:s|ing)?|drown(?:s|ed|ing)?|ca(?:er|igo|e|es|yendo)|abajo)$|떨어|내려|落ち|沈/],
  ['rise', /^(?:ris(?:e|es|ing)|fly(?:ing)?|flies|high(?:er)?|climb(?:s|ing)?|lift(?:s|ed)?|jump(?:s|ing)?|vol(?:ar|ando)|vuel[ao]|sub(?:e|ir|iendo)|arriba)$|날아|올라|飛[ぶべん]|昇/],
  ['break', /^(?:break(?:s|ing)?|broken?|shatter(?:s|ed|ing)?|crash(?:es|ed|ing)?|smash(?:ed)?|explo(?:de|des|ding|ta|tar)|burst|bombs?|boom|bang|romp(?:e|er|ió))$|터[져지뜨]|폭발|부서|깨[져지]|壊|爆/],
  ['stop', /^(?:stop(?:s|ped)?|freeze|frozen|halt|para)$|멈[춰추]|止ま/],
  ['run', /^(?:run(?:s|ning|nin)?|driv(?:e|es|ing)|rid(?:e|es|ing)|rac(?:e|ing)|faster|chas(?:e|ing)|corr(?:e|er|iendo))$|달려|走[るりれっ]/],
  ['leave', /^(?:away|gone|leav(?:e|es|ing)|goodbye|vanish(?:ed|ing)?|disappear(?:s|ed)?|adi[oó]s|lejos)$|떠나|사라[져지]|消え|さよなら/],
  ['turn', /^(?:turn(?:s|ing|ed)?|spin(?:s|ning)?|around|twist(?:s|ed|ing)?|gira(?:r|ndo)?|vueltas?)$|돌아|回[るりっ]/],
];
const NOT = /^(?:not|no|never|don'?t|can'?t|cannot|won'?t|ain'?t|didn'?t|isn'?t|without|nunca|sin|안|못)$/;
/** What the line says that a movement could say too. "Can't stop" does not stop. */
export function sense(text: string): Sense | null {
  const words = wordsOf(text).map((w) => w.toLowerCase().replace(/\u2019/g, "'").replace(/[^\p{L}\p{N}\p{M}']/gu, ''));
  for (let i = words.length - 1; i >= 0; i--) {
    if (NOT.test(words[i - 1] ?? '') || NOT.test(words[i - 2] ?? '')) continue;
    for (const [s, r] of SAID) if (r.test(words[i])) return s;
  }
  return null;
}
const SAYS: Record<Sense, { enter?: Enter; exit?: Exit; hold?: Hold }> = {
  fall: { enter: 'drop', exit: 'fall' }, rise: { enter: 'rise', exit: 'up' }, break: { enter: 'slam', exit: 'scatter' }, stop: { enter: 'slam', hold: 'still' },
  run: { enter: 'slide', exit: 'aside' }, leave: { exit: 'recede' }, turn: { enter: 'tip' },
};
const QUIETLY: Record<Sense, { enter?: Enter; exit?: Exit; hold?: Hold }> = {
  fall: { enter: 'settle' }, rise: { enter: 'gather' }, break: { exit: 'recede' }, stop: { hold: 'still' }, run: { hold: 'track' }, leave: { exit: 'recede' }, turn: { hold: 'track' },
};

// ---- the plan ----------------------------------------------------------------------------
/** Lines this close follow one another without a breath: one pushes the other out. */
const CLOSE = 0.7;

/** One plan for the whole song. The same words always come in the same way; the song opens up as it returns to them. */
export function choreograph(song: Song, shots: Shot[], look: Look, calm = false): Move[] {
  const L = song.lines, soft = look === 'cinema';
  if (calm) return L.map(() => CALM);
  const large = shots.map((s) => s.kind !== 'verse');
  const total = new Map<string, number>(), seen = new Map<string, number>();
  L.forEach((l) => total.set(key(l), (total.get(key(l)) ?? 0) + 1));

  // How open the song is here: how much around this line is sung large, and how often it has come back by now.
  const drive = L.map((l, i) => {
    const k = key(l), nth = (seen.get(k) ?? 0) + 1; seen.set(k, nth);
    if (!large[i]) return 0;
    const near = large.slice(Math.max(0, i - 2), i + 3);
    const all = total.get(k)!;
    return Math.min(1, 0.5 * (near.filter(Boolean).length / near.length) + 0.5 * (all > 1 ? (nth - 1) / (all - 1) : 0.3));
  });

  // Every different large line gets an entrance of its own: what it says, or else one its neighbours don't have.
  const enters: Enter[] = soft ? ['focus', 'gather', 'settle'] : ['rise', 'slam', 'slide', 'drop', 'gather', 'tip'];
  const beside = new Map<string, Set<string>>();
  L.forEach((l, i) => { if (!large[i]) return; const k = key(l); if (!beside.has(k)) beside.set(k, new Set()); for (const j of [i - 1, i + 1]) if (large[j] && key(L[j]) !== k) beside.get(k)!.add(key(L[j])); });
  const given = new Map<string, { enter: Enter; hold: Hold; exit?: Exit }>();
  const used = new Map<Enter, number>();
  L.forEach((l, i) => {
    const k = key(l);
    if (!large[i] || given.has(k)) return;
    const said = sense(l.said ?? l.text), means = said ? (soft ? QUIETLY : SAYS)[said] : {};
    const rnd = seeded(song.id + k + 'move');
    let enter = means.enter;
    if (!enter) {
      const taken = [...(beside.get(k) ?? [])].map((n) => given.get(n)?.enter);
      // Fewest neighbours alike, then the one the song has used least.
      enter = enters.map((e) => ({ e, cost: taken.filter((x) => x === e).length * 10 + (used.get(e) ?? 0) + rnd() * 0.9 })).sort((a, b) => a.cost - b.cost)[0].e;
    }
    used.set(enter, (used.get(enter) ?? 0) + 1);
    const holds: Hold[] = soft ? ['push', 'track'] : ['push', 'part', 'track'];
    given.set(k, { enter, hold: means.hold ?? holds[Math.floor(rnd() * holds.length)], exit: means.exit });
  });

  return L.map((l, i): Move => {
    const next = L[i + 1], gap = next ? next.start - l.end : Infinity;
    if (!large[i]) {
      // A verse is read, not performed. Only the line that leads into a large one leans towards it.
      return large[i + 1] && gap < 2 ? { ...CALM, hold: 'push', drive: 0.1 } : CALM;
    }
    const g = given.get(key(l))!;
    return { enter: g.enter, hold: g.hold, exit: g.exit ?? leaving(soft, g.enter, large[i + 1] && gap < CLOSE ? given.get(key(next))!.enter : null, gap, drive[i]), drive: drive[i] };
  });
}

/** How a line makes room: the next one, if it is close behind, decides; else it goes back the way it came. */
function leaving(soft: boolean, own: Enter, next: Enter | null, gap: number, drive: number): Exit {
  if (soft) return gap > 1.5 ? 'recede' : 'fade';
  if (next === 'rise') return 'up';
  if (next === 'drop') return 'down';
  if (next === 'slide') return 'aside';
  if (next === 'slam') return 'knock';
  if (next) return 'recede';
  if (gap > 1.2 && drive > 0.45) return 'through';
  return own === 'rise' ? 'up' : own === 'drop' ? 'down' : own === 'slide' ? 'aside' : own === 'slam' ? 'knock' : 'recede';
}

// ---- the movement ------------------------------------------------------------------------
/** Where a word is just now, against where it was set. Lengths in stage heights. */
export interface Pose { x: number; y: number; /** size */ z: number; /** turned, radians */ r: number; /** Sunk below its baseline (1) or raised above its cap line (-1), and cut off there. */ rise: number; blur: number; a: number }
export interface Part {
  /** When this word comes in, and when the line goes. */
  in: number; out: number;
  /** Its place in the line, 0..1, and its row. */
  order: number; row: number;
  /** From the middle of the line to the middle of the word, in stage heights. */
  cx: number; cy: number;
  /** The side of the picture the line stands on: -1 left, 1 right, 0 across the middle. */
  side: number;
}

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out = (x: number, p = 4) => 1 - Math.pow(1 - clamp(x), p);
/** Seconds from the line's end until nothing of it is left. */
export const LEAVE = 0.32;
/** Seconds until a word stands still where it was set. */
export const ARRIVE: Record<Enter, number> = { rise: 0.44, drop: 0.44, slam: 0.5, slide: 0.46, gather: 0.6, tip: 0.5, focus: 0.62, settle: 0.8 };

export function pose(m: Move, p: Part, t: number, soft = false): Pose {
  const o: Pose = { x: 0, y: 0, z: 1, r: 0, rise: 0, blur: 0, a: 1 };
  const s = t - p.in, way = p.side || (p.row % 2 ? 1 : -1);
  if (s <= 0) return { ...o, a: 0 };

  // In. The further the song has opened up, the further it comes from.
  const far = 0.7 + 0.6 * m.drive, k = s / ARRIVE[m.enter], left = 1 - out(k);
  if (k < 1) switch (m.enter) {
    case 'rise': o.rise = left; o.a = clamp(s / 0.05); break;
    case 'drop': o.rise = -left; o.a = clamp(s / 0.05); break;
    case 'slam': {
      // It gathers speed until it hits, and rings a little.
      const fall = s / 0.17;
      if (fall < 1) { o.z = 1 + 0.5 * far * (1 - fall * fall); o.a = clamp(fall * 1.8); o.blur = 0.008 * (1 - fall); }
      else { const u = s - 0.17; o.z = 1 - 0.05 * far * Math.exp(-u / 0.07) * Math.sin(u * 32) * (1 - k); }
      break;
    }
    case 'slide': o.x = way * 0.5 * far * left; o.a = clamp(s / 0.12); break;
    case 'gather': { const l = soft ? 1 - out(k, 3) : left; o.x = -p.cx * (soft ? 0.12 : 0.6) * l; o.y = -p.cy * (soft ? 0 : 0.6) * l; o.z = soft ? 1 : 1 - 0.18 * l; o.a = clamp(k * (soft ? 1.6 : 4)); o.blur = soft ? 0.01 * l : 0; break; }
    case 'tip': o.r = -way * 0.2 * far * left; o.rise = left * 0.9; o.a = clamp(s / 0.06); break;
    case 'focus': o.blur = 0.012 * left; o.a = clamp(k * 1.5); break;
    case 'settle': o.y = -0.035 * (1 - out(k, 3)); o.blur = 0.009 * left; o.a = clamp(k * 1.7); break;
  }

  // Out.
  const late = m.exit === 'fall' || m.exit === 'scatter' ? p.order * 0.09 : m.exit === 'up' || m.exit === 'down' ? p.row * 0.03 : 0;
  const e = (t - p.out - late) / (m.exit === 'fade' ? (soft ? 0.24 : 0.2) : LEAVE - Math.min(late, 0.12));
  if (e > 0) {
    const u = clamp(e), q = u * u, wild = way * (p.order > 0.5 ? 1 : -1);
    switch (m.exit) {
      case 'fade': o.a *= 1 - out(u, 3); o.blur += 0.008 * out(u, 3); break;
      case 'up': o.rise -= u * u * (2 - u); break;
      case 'down': o.rise += u * u * (2 - u); break;
      case 'aside': o.x += way * 0.55 * far * q; o.a *= 1 - u * q; break;
      case 'knock': { const h = out(u, 3); o.z *= 1 - 0.16 * h; o.y += 0.05 * h; o.r += wild * 0.05 * h; o.x -= p.cx * 0.16 * h; o.a *= 1 - h; o.blur += 0.006 * h; break; }
      case 'through': { const g = 1.1 * far * q; o.z *= 1 + g; o.x += p.cx * g; o.y += p.cy * g; o.a *= 1 - u; o.blur += 0.012 * q; break; }
      case 'scatter': o.x += (p.cx * 1.1 + wild * 0.05) * far * q; o.y += (p.cy * 1.2 - 0.03) * far * q + 0.12 * q * u; o.r += wild * 0.5 * q; o.a *= 1 - u * q; break;
      case 'fall': o.y += 0.42 * far * q; o.r += wild * 0.22 * q; o.a *= 1 - u * q; break;
      case 'recede': o.z *= 1 - 0.3 * q; o.x -= p.cx * 0.3 * q; o.y -= p.cy * 0.3 * q; o.a *= 1 - u; o.blur += 0.008 * q; break;
    }
    if (u >= 1) o.a = 0;
  }
  return o;
}

/** What the line does while it is up: `life` runs from 0 to 1. Slow enough to read through, and never still in a chorus. */
export function held(m: Move, life: number, row: number, cy: number): { z: number; x: number; y: number } {
  const l = clamp(life);
  if (m.hold === 'still') return { z: 1, x: 0, y: 0 };
  if (m.hold === 'push') return { z: 1 + (0.012 + 0.043 * m.drive) * l, x: 0, y: 0 };
  if (m.hold === 'part') return { z: 1 + 0.018 * m.drive * l, x: 0, y: cy * (0.03 + 0.06 * m.drive) * l };
  return { z: 1 + 0.012 * l, x: (row % 2 ? 1 : -1) * (0.005 + 0.012 * m.drive) * (2 * l - 1), y: 0 };
}
