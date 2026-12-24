// Words as ink: how far a word's letters reach, measured by what is drawn and not by the boxes type comes in.
import { VOICES, type Voice, type VoiceName } from './fonts';

/** A letter (or, in scripts whose letters join, the whole word), at size 1: its ink, from the word's pen position. */
export interface Letter { text: string; pen: number; left: number; right: number; up: number; down: number }
export interface Measured { text: string; voice: VoiceName; letters: Letter[]; left: number; right: number; up: number; down: number }

let ctx: OffscreenCanvasRenderingContext2D | null = null;
const probe = () => (ctx ??= new OffscreenCanvas(8, 8).getContext('2d')!);
const PROBE = 200;

export function setFont(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, v: Voice, size: number) {
  ctx.font = `${v.weight} ${size}px ${v.family}`;
  ctx.fontStretch = v.stretch;
  ctx.letterSpacing = `${(v.tracking * size).toFixed(2)}px`;
  ctx.fontKerning = 'normal';
  ctx.textBaseline = 'alphabetic';
}

/** Letters that stand apart from their neighbours: they can be drawn, and moved, one by one. */
const APART = /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{N}\p{P}\p{S}ー]+$/u;
const memo = new Map<string, Measured>();
export function measure(text: string, voice: VoiceName): Measured {
  const key = `${voice}|${text}`;
  let m = memo.get(key);
  if (m) return m;
  const c = probe(); setFont(c, VOICES[voice], PROBE);
  const box = (t: string) => { const m = c.measureText(t); return { left: -m.actualBoundingBoxLeft / PROBE, right: m.actualBoundingBoxRight / PROBE, up: m.actualBoundingBoxAscent / PROBE, down: m.actualBoundingBoxDescent / PROBE, pen: m.width / PROBE }; };
  const parts = APART.test(text) ? [...text] : [text];
  let so = '';
  // Where a letter stands is asked of the word up to it, so that kerning counts.
  const letters = parts.map((t): Letter => { const b = box(t), pen = so ? box(so + t).pen - b.pen : 0; so += t; return { text: t, pen, left: b.left, right: b.right, up: b.up, down: b.down }; });
  m = { text, voice, letters, left: Math.min(...letters.map((l) => l.pen + l.left)), right: Math.max(...letters.map((l) => l.pen + l.right)), up: Math.max(...letters.map((l) => l.up)), down: Math.max(0, ...letters.map((l) => l.down)) };
  if (memo.size > 3000) memo.clear();
  memo.set(key, m);
  return m;
}
export const forgetInk = () => memo.clear();

/** A word as this voice writes it. */
export const written = (text: string, voice: VoiceName) => { const how = VOICES[voice].letters; return how === 'upper' ? text.toLocaleUpperCase() : how === 'lower' ? text.toLocaleLowerCase().replace(/(^|[^\p{L}\p{N}\u2019'])i(?=$|[\u2019'?!,.)])/gu, '$1I') : text; };

/** Words that carry no weight: a poster never shouts them. */
const LIGHT = new Set('you we he she they a an and the of to in on at by for from with as is it its it\'s be am are was or but so that this than then if i i\'m i\'ll i\'ve you\'re you\'ll we\'re my your his her our me us him them do don\'t can will just when what how de la el los las un una y o que en del al mi tu te se lo le les et du des je ne pas ka ke ki ko se hai ga wa no ni o de to mo main mein tu tum hum ye yeh wo woh jo na bhi hi toh koi kya mera meri mere tera teri tere si sa hoon hain ho में मैं का की के को से है हैं हूँ हूं हो ने पर तो ही भी ना न जो ये यह वो वह तू तुम हम कि और सा सी इस उस मेरा मेरी मेरे तेरा तेरी तेरे என் நீ நான் ஒரு இந்த அந்த உன் 나 너 난 넌 내 네 그 이 저 は が を に の で と も へ'.split(' '));
/** Sung sounds: ah-oh, ayy, na na, yeah. */
const SOUND = /^(?:a+y*h*|o+h*|u+h+|e+h*|h[ae]*y+|h[ua]+h?|m+|hm+|y+e+a*h*|ya+h*|wo+a*h*|la+|na+|da+|do+|ba+|ooh+|아+|오+|우+|예+|야+)$/;
export const light = (w: string) => {
  const bare = w.toLowerCase().replace(/\u2019/g, "'").replace(/[^\p{L}\p{N}\p{M}'-]/gu, '');
  return LIGHT.has(bare) || bare.split('-').every((p) => !p || SOUND.test(p));
};

/** The words of a line as they may be broken: by spaces, or by dictionary words where a script uses none. */
export function wordsOf(text: string): string[] {
  const out: string[] = [];
  for (const chunk of text.trim().split(/\s+/)) {
    if (/[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/.test(chunk) && [...chunk].length > 4 && 'Segmenter' in Intl) {
      const lang = /[\u3040-\u30ff]/.test(text) ? 'ja' : /[\u0e00-\u0e7f]/.test(chunk) ? 'th' : 'zh';
      let cur = '';
      for (const s of new Intl.Segmenter(lang, { granularity: 'word' }).segment(chunk)) {
        // Particles and marks stay with the word before them.
        // An opening bracket goes with the word after it.
        const opens = /^[\p{Ps}\p{Pi}]/u.test(s.segment), bare = !/[\p{L}\p{N}]/u.test(cur);
        const joins = bare || (!opens && (!s.isWordLike || /^(?:[\u3040-\u309f]{1,2}|ー+)$/.test(s.segment)));
        if (cur && !joins) { out.push(cur); cur = ''; }
        cur += s.segment;
      }
      if (cur) out.push(cur);
    } else if (chunk) out.push(chunk);
  }
  return out;
}
