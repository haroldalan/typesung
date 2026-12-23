import { GL, type Target } from './gl';
import { DOWN, FINISH, FULL, MATTE, SCENE, UP, WORD_FS, WORD_VS } from './shaders';
import { Ears } from './ears';
import { Eyes, hsl } from './eyes';
import { MatteLink } from './matte';
import { VOICES, type VoiceName } from './fonts';
import { forgetInk, paragraph, setFont, wordsOf, type Block, type Piece } from './typeset';
import { column, direct, seeded, setLine, strip, units, type Kind, type Shot } from './director';
import type { Line, Look, Song } from './types';

interface Quad { piece: Piece; ax: number; ay: number; aw: number; ah: number; small: boolean; start: number; end: number; timed: boolean; inAt: number; /** 1: behind the people; 0: in front. */ depth: number; depthTo: number; hid: number }
interface Setting { block: Block; quads: Quad[]; note: Block | null; copies: number; copyStep: number; accentRow: number; /** Along the foot of the picture, in front of everyone: for a frame full of people. */ foot: boolean }
interface Scene {
  key: string; kind: Kind; line: Line; in: number; out: number;
  /** The same words set more than one way: wide, and as a column to stand beside somebody. */
  settings: Setting[];
  quads: Quad[]; atlas: WebGLTexture; atlasW: number; atlasH: number; pad: number;
  block: Block; note: Block | null; noteGap: number; copies: number; copyStep: number;
  wantsBehind: boolean; placed: boolean; x: number; y: number;
  /** Of its words, the one furthest behind. */
  depth: number; noteMix: number; noteDark: boolean;
  sung: [number, number, number]; unsung: [number, number, number]; dark: boolean; darkMix: number; accentRow: number; scale: number; noteOn: boolean; latin: boolean;
  serif: boolean; foot: boolean;
  /** Seconds a face has been under its words; when it began to move away from one. */
  onFace: number; dipAt: number; moved: number;
}

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3.2);
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const RING = 5;
/** The share of a word that may be hidden and leave it readable. */
const READS = 0.27;

/** The reading of a line, without the words that were in our letters already. */
function reading(line: Line): string {
  const flat = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const plain = line.text.split(/\s+/).filter((w) => flat(w) && !/[^\u0000-\u024f\u2000-\u206f]/.test(w)).map(flat);
  const words = (line.romanized ?? '').split(/\s+/).filter((w) => { const at = plain.indexOf(flat(w)); if (at < 0) return !!flat(w); plain.splice(at, 1); return false; });
  return words.join(' ').replace(/^[,.\s]+|[,\s]+$/g, '');
}

export interface StageOptions { host: HTMLElement; video: HTMLVideoElement; song: Song; look: Look; matteUrl: string | null; before?: Node | null; onDead?: (why: string) => void }

export class Stage {
  readonly canvas = document.createElement('canvas');
  /** Seconds added to the lyrics' times (the listener's own nudge). */
  offset = 0;
  /** Show how lines are read. */
  readings = true;
  stats = { fps: 0, frame: 0, matte: 0, depth: 0, scenes: '', tier: 0, res: '' };
  private g: GL;
  private ears: Ears;
  private eyes = new Eyes();
  private matte: MatteLink | null = null;
  private W = 0; private H = 0;
  private ring: { tex: WebGLTexture; id: number; mask: WebGLTexture; hasMask: boolean }[] = [];
  private at = 0; private shown = -1; private frameId = 0; private shownFrame = 0;
  private vw = 0; private vh = 0;
  private t!: { back: Target; front: Target; scene: Target; matte: [Target, Target]; chain: Target[]; words: Target[]; wordsUp: Target[]; bloom: Target[]; bloomUp: Target[]; up: Target[] };
  private flip = 0;
  private scenes = new Map<string, Scene>();
  private plan: Shot[] = [];
  private raf = 0; private vfc = 0; private dead = false;
  private last = 0; private lastGrid = 0;
  private born = performance.now();
  private bars = 0;
  /** Every song's still scene starts somewhere else in the same sky. */
  private weather = 0;
  private zoomed = 1; private expose = 1; private scrim = 0;
  private field = 0; private slowFrames = 0; private tier = 0;
  private ro: ResizeObserver;
  private clock = { media: 0, at: 0 };
  private leaving = 0;
  private cutFrame = 0; private seenCut = 0; private placedAt = 0;

  constructor(private o: StageOptions) {
    this.g = new GL(this.canvas);
    const g = this.g;
    g.program('down', FULL, DOWN); g.program('up', FULL, UP); g.program('matte', FULL, MATTE);
    g.program('word', WORD_VS, WORD_FS); g.program('scene', FULL, SCENE); g.program('finish', FULL, FINISH);
    this.ears = new Ears(o.video);
    if (o.matteUrl) this.matte = new MatteLink(o.matteUrl);
    this.canvas.className = 'lv-stage';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block;z-index:11';
    o.host.insertBefore(this.canvas, o.before ?? null);
    this.canvas.addEventListener('webglcontextlost', () => this.die('context lost'));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(o.host);
    this.plan = direct(o.song, o.look);
    this.weather = Math.floor(seeded(o.song.id + 'sky')() * 9000);
    this.field = o.song.picture === 'film' ? 0 : 1;
    this.resize();
    this.onVideoFrame();
    this.raf = requestAnimationFrame(this.tick);
  }

  get song() { return this.o.song; }
  get look() { return this.o.look; }
  setLook(look: Look) { this.o.look = look; this.plan = direct(this.o.song, look); this.dropScenes(); }
  setSong(song: Song) { this.o.song = song; this.plan = direct(song, this.o.look); this.dropScenes(); }
  setPicture(p: Song['picture']) { this.o.song.picture = p; this.plan = direct(this.o.song, this.o.look); for (const [k, s] of this.scenes) if (!s.placed) { this.g.gl.deleteTexture(s.atlas); this.scenes.delete(k); } }
  setReadings(on: boolean) { this.readings = on; this.dropScenes(); }

  /** Fades back to YouTube's own picture, then goes. */
  leave(ms = 350): Promise<void> {
    if (this.dead) return Promise.resolve();
    this.leaving = performance.now();
    return new Promise((r) => setTimeout(() => { this.destroy(); r(); }, ms));
  }
  private die(why: string) { this.destroy(); this.o.onDead?.(why); }
  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    if (this.vfc) this.o.video.cancelVideoFrameCallback(this.vfc);
    this.ro.disconnect();
    this.ears.close();
    this.matte?.close();
    this.canvas.remove();
    this.g.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private dropScenes() { for (const s of this.scenes.values()) this.g.gl.deleteTexture(s.atlas); this.scenes.clear(); }

  private resize() {
    if (this.dead) return;
    const r = this.o.host.getBoundingClientRect();
    if (r.width < 40 || r.height < 40) return;
    const cap = [2560, 1920, 1366][this.tier];
    const k = Math.min(devicePixelRatio || 1, cap / r.width);
    const W = Math.round(r.width * k), H = Math.round(r.height * k);
    if (W === this.W && H === this.H) return;
    this.W = W; this.H = H;
    this.canvas.width = W; this.canvas.height = H;
    const g = this.g;
    if (this.t) { const { back, front, scene, matte, chain, words, wordsUp, bloom, bloomUp, up } = this.t; [back, front, scene, ...matte, ...chain, ...words, ...wordsUp, ...bloom, ...bloomUp, ...up].forEach((x) => g.free(x)); }
    const steps = (n: number, from: number) => Array.from({ length: n }, (_, i) => g.target(W / (from << i), H / (from << i)));
    this.t = { back: g.target(W, H), front: g.target(W, H), scene: g.target(W, H), matte: [g.target(W / 2, H / 2, 'mask'), g.target(W / 2, H / 2, 'mask')], chain: steps(6, 2), up: steps(5, 2), words: steps(6, 2), wordsUp: steps(5, 2), bloom: steps(6, 2), bloomUp: steps(5, 2) };
    forgetInk();
    this.dropScenes();
  }

  /** The part of the video shown: it fills the stage, cut evenly; a tall or square video isn't cut to pieces. */
  private crop(): [number, number, number, number] {
    const va = this.vw / this.vh || 16 / 9, sa = this.W / this.H;
    let w = 1, h = 1;
    // Black bars that are part of the video are left out of the picture.
    const bar = this.bars, va2 = va / (1 - 2 * bar);
    if (bar > 0.004) { if (va2 > sa) { h = 1 - 2 * bar; w = sa / va2; } else { w = 1; h = va / sa; } }
    else if (va > sa) w = sa / va; else h = va / sa;
    const z = this.zoomed; w /= z; h /= z;
    return [(1 - w) / 2, (1 - h) / 2, w, h];
  }

  // ---- the picture ----------------------------------------------------------------------
  private onVideoFrame = () => {
    if (this.dead) return;
    this.vfc = this.o.video.requestVideoFrameCallback((_now, meta) => { this.clock = { media: meta.mediaTime, at: performance.now() }; this.grab(); this.onVideoFrame(); });
  };

  private grab() {
    const v = this.o.video, gl = this.g.gl;
    if (!v.videoWidth || document.hidden) return;
    if (v.videoWidth !== this.vw || v.videoHeight !== this.vh) {
      this.vw = v.videoWidth; this.vh = v.videoHeight;
      this.ring.forEach((r) => { gl.deleteTexture(r.tex); gl.deleteTexture(r.mask); });
      this.ring = Array.from({ length: RING }, () => ({ tex: this.g.texture(gl.LINEAR), id: 0, mask: this.g.texture(gl.LINEAR), hasMask: false }));
      this.shown = -1; this.at = 0;
    }
    const slot = this.ring[this.at];
    const index = this.at;
    this.at = (this.at + 1) % RING;
    slot.id = ++this.frameId; slot.hasMask = false;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, slot.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, v); } catch { this.die('video not readable'); return; }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const now = performance.now() / 1000;
    if (now - this.lastGrid > 0.066) {
      if (this.eyes.frame(v, now, Math.min(0.5, now - this.lastGrid))) this.cutFrame = slot.id;
      this.lastGrid = now;
    }
    const id = slot.id;
    const wants = this.matte?.ready && this.o.song.picture === 'film' && this.tier < 2;
    if (!wants) { this.shown = index; this.shownFrame = id; return; }
    // A slow machine shows the newest frame with the last outline it has.
    if (this.matte!.inFlight >= 3 || this.matte!.took > 70) { this.shown = index; this.shownFrame = id; if (this.matte!.inFlight >= 3) return; }
    void createImageBitmap(v, { resizeWidth: 256, resizeHeight: 144, resizeQuality: 'low' }).then((b) => this.matte?.find(b)).then((m) => {
      if (this.dead) { m?.close(); return; }
      if (m && slot.id === id) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, slot.mask);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m);
        slot.hasMask = true;
        this.eyes.mask(m);
      }
      m?.close();
      if (slot.id === id && id > this.shownFrame) { this.shown = index; this.shownFrame = id; }
    }).catch(() => { if (slot.id === id && id > this.shownFrame) { this.shown = index; this.shownFrame = id; } });
  }

  /** The song's time now, running smoothly between the video's frames. */
  private now(): number {
    const v = this.o.video;
    if (v.paused || v.seeking) return v.currentTime - this.offset;
    const run = this.clock.media + ((performance.now() - this.clock.at) / 1000) * v.playbackRate;
    return (Math.abs(run - v.currentTime) < 0.12 ? run : v.currentTime) - this.offset;
  }

  // ---- the words ------------------------------------------------------------------------
  private window(i: number): { in: number; out: number } {
    const L = this.o.song.lines, l = L[i], next = L[i + 1];
    const lead = l.words ? 0.3 : 0.1;
    const hold = l.end + (l.words ? 0.7 : 0.5);
    const out = next ? Math.min(Math.max(hold, l.start + 1), next.start - (next.words ? 0.2 : 0.02)) : hold + 0.8;
    return { in: l.start - lead, out: Math.max(out, l.start + 0.35) };
  }

  private want(t: number): { key: string; i: number; in: number; out: number }[] {
    const L = this.o.song.lines;
    const out: { key: string; i: number; in: number; out: number }[] = [];
    const first = L[0]?.start ?? 1e9;
    if (first > 4.2) out.push({ key: 'title', i: -1, in: 0.9, out: Math.min(first - 0.7, 5.6) });
    // Binary search isn't worth it: songs have under two hundred lines.
    for (let i = 0; i < L.length; i++) { if (L[i].start > t + 4) break; const w = this.window(i); if (w.out + 0.5 > t) out.push({ key: `${i}`, i, ...w }); }
    return out.filter((w) => t > w.in - 2.5 && t < w.out + 0.5);
  }

  private build(key: string, i: number, tin: number, tout: number): Scene {
    const { W, H } = this, song = this.o.song, look = this.o.look;
    const title = i < 0;
    const line: Line = title ? { start: tin, end: tout, text: song.title, words: null, repeats: 1 } : song.lines[i];
    const shot: Shot = title ? { kind: 'title', behind: true } : this.plan[i];
    const rnd = seeded(song.id + key + look);
    const beside = title && song.picture === 'still';
    const latin = !/[^\u0000-\u024f\u2000-\u206f\s]/.test(line.text);
    // Beneath: the artist on the title card, the reading of a line in another script.
    const under = title ? song.artist : !latin ? (this.readings ? reading(line) : '') : '';
    const left = shot.kind === 'lockup' || beside || (shot.kind === 'whisper' && look !== 'cinema');
    const sets = [setLine(line.text, shot, look, beside ? W * 0.5 : W, beside ? H * 0.8 : H, rnd)];
    if (song.picture === 'film' && (shot.kind === 'lockup' || shot.kind === 'hero')) { const c = column(line.text, look, W, H); if (c) sets.push(c); }
    const foot = song.picture === 'film' && (shot.kind === 'lockup' || shot.kind === 'hero' || shot.kind === 'echo') ? strip(line.text, look, W, H) : null;
    if (foot) sets.push(foot);
    const accent = shot.kind === 'lockup' && rnd() < 0.55 ? rnd() : -1;
    const pad = Math.round(H * 0.03);
    const SW = Math.min(4096, Math.max(W + pad * 2, 1024));
    // Letters into one sheet.
    let sx = 0, sy = 0, sh = 0;
    const laid = sets.map((set) => {
      const note = under ? paragraph(wordsOf(under), 'small', H * (title ? 0.042 : shot.kind === 'whisper' ? 0.036 : set === foot ? 0.04 : 0.046), Math.min(W * 0.82, Math.max(set.block.w, W * (set === sets[0] || set === foot ? 0.62 : 0.38))), (left || set !== sets[0]) && set !== foot ? 'left' : 'center', 1.35, set === sets[0] ? 2 : 3) : null;
      const items: { p: Piece; small: boolean }[] = [...set.block.pieces.map((p) => ({ p, small: false })), ...(note?.pieces.map((p) => ({ p, small: true })) ?? [])];
      const spots = items.map(({ p, small }) => {
        const pd = small ? Math.round(pad * 0.7) : pad;
        const w = Math.ceil(p.w + pd * 2), h = Math.ceil(p.h + pd * 2);
        if (sx + w > SW) { sx = 0; sy += sh; sh = 0; }
        const at = { x: sx, y: sy, w, h, pd }; sx += w; sh = Math.max(sh, h); return at;
      });
      return { set, note, items, spots };
    });
    const SH = Math.max(1, sy + sh);
    const sheet = new OffscreenCanvas(SW, SH);
    const c = sheet.getContext('2d')!;
    c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH); c.fillStyle = '#fff';
    for (const { items, spots } of laid) items.forEach(({ p }, k) => { const at = spots[k]; setFont(c, VOICES[p.voice], p.size, p.stretch); c.save(); c.beginPath(); c.rect(at.x, at.y, at.w, at.h); c.clip(); c.fillText(p.text, at.x + at.pd + p.penX, at.y + at.pd + p.penY); c.restore(); });
    const gl = this.g.gl;
    const atlas = this.g.texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet);
    gl.generateMipmap(gl.TEXTURE_2D);

    // When each word is sung.
    const settings: Setting[] = laid.map(({ set, note, items, spots }) => {
      const n = set.words.length;
      const times = this.times(line, set.words);
      const noteTimes = note && !title ? (latin ? times : times && this.spread(times, wordsOf(under))) : null;
      const step = Math.min(0.075, (0.3 * (line.end - line.start)) / Math.max(1, n));
      const quads: Quad[] = items.map(({ p, small }, k) => {
        const at = spots[k];
        const tm = small ? noteTimes?.[p.index] ?? null : times?.[p.index] ?? null;
        const order = small ? n * step * 0.6 + 0.12 : shot.kind === 'single' ? 0 : p.index * step;
        return { piece: p, ax: at.x, ay: at.y, aw: at.w, ah: at.h, small, start: tm?.start ?? tin + order, end: tm?.end ?? tin + order + 0.2, timed: !!tm, inAt: small && tm ? tin + 0.1 : tm ? tin + Math.min(0.2, p.row * 0.05 + k * 0.014) : tin + order, depth: 0, depthTo: 0, hid: 0 };
      });
      if (shot.kind === 'single') quads.forEach((q) => { if (!q.small && !times) { const d = (line.end - line.start) / n; q.start = line.start + q.piece.index * d; q.end = q.start + d; q.inAt = q.start - 0.03; } else if (!q.small) q.inAt = q.start - 0.05; });
      return { block: set.block, quads, note, copies: set.copies, copyStep: set.copyStep, accentRow: accent >= 0 && set.block.rows > 1 ? Math.floor(accent * set.block.rows) : -1, foot: set === foot };
    });
    return { key, kind: shot.kind, line, in: tin, out: tout, settings, ...settings[0], atlas, atlasW: SW, atlasH: SH, pad, noteGap: H * (title ? 0.045 : 0.032), wantsBehind: shot.behind, placed: false, x: 0, y: 0, depth: 0, noteMix: 0, noteDark: false, sung: [1, 1, 1], unsung: [1, 1, 1], dark: false, darkMix: 0, serif: settings[0].block.pieces[0]?.voice !== 'loud', scale: 1, noteOn: title || !latin, latin, onFace: 0, dipAt: 0, moved: 0 };
  }

  /** The line's timed words laid on the words as set (a source may time syllables, or break words elsewhere). */
  private times(line: Line, words: string[]): { start: number; end: number }[] | null {
    if (!line.words?.length) return null;
    const flat = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');
    const marks: { s: number; e: number }[] = [];
    for (const w of line.words) { const cs = [...flat(w.text)]; cs.forEach((_, k) => marks.push({ s: w.start + ((w.end - w.start) * k) / cs.length, e: w.start + ((w.end - w.start) * (k + 1)) / cs.length })); }
    const total = words.reduce((a, w) => a + [...flat(w)].length, 0);
    if (!marks.length || Math.abs(total - marks.length) > Math.max(2, total * 0.15)) return null;
    let k = 0;
    return words.map((w) => { const len = [...flat(w)].length; const a = marks[Math.min(k, marks.length - 1)]; const b = marks[Math.min(Math.max(k, k + len - 1), marks.length - 1)]; k += len; return { start: a.s, end: Math.max(b.e, a.s + 0.08) }; });
  }

  /** The reading's words over the same stretch of time: word for word where they pair up, by length where they don't. */
  private spread(times: { start: number; end: number }[], words: string[]): { start: number; end: number }[] {
    if (words.length === times.length) return times;
    const from = times[0].start, to = times[times.length - 1].end, all = words.reduce((a, w) => a + w.length, 0) || 1;
    let at = 0;
    return words.map((w) => { const start = from + ((to - from) * at) / all; at += w.length; return { start, end: from + ((to - from) * at) / all }; });
  }

  /** Stage box to picture box, both 0..1, y down. */
  private inPicture(x: number, y: number, w: number, h: number): [number, number, number, number] {
    const c = this.crop();
    return [c[0] + (x / this.W) * c[2], c[1] + (y / this.H) * c[3], (w / this.W) * c[2], (h / this.H) * c[3]];
  }

  /** How much of a word the people hide, and how much of it lies on a face. */
  private under(x: number, y: number, k: number, p: Piece): { hid: number; face: number } {
    const b = this.inPicture(x + p.x * k, y + p.y * k, p.w * k, p.h * k);
    return { hid: this.eyes.over(this.eyes.person, ...b), face: this.eyes.over(this.eyes.face, ...b) };
  }

  /**
   * Finds the line its place, at the moment it comes in, as a magazine's cover is laid out:
   * a word may stand behind somebody while it can still be read; one that could not is set in
   * front of them, on a coat and never on a face.
   */
  private place(s: Scene) {
    const { W, H, eyes } = this;
    const film = this.o.song.picture === 'film';
    const good = film && s.wantsBehind && !!this.matte?.ready && eyes.people > 0.035 && eyes.people < 0.85 && eyes.sure > 0.25;
    const mx = Math.max(W * 0.05, (W - H * 2.2) / 2), my = H * 0.08;
    const cinema = this.o.look === 'cinema';
    const rnd = seeded(this.o.song.id + s.key + 'place');
    const free = s.kind === 'whisper' || !film;
    let best = { score: -1e9, x: 0, y: 0, scale: 1, set: s.settings[0] };
    for (const set of s.settings) for (const scale of free || s.kind === 'echo' || set.foot ? [1] : [1, 0.8, 0.62]) {
      const noteH = set.note && !s.latin ? s.noteGap + set.note.h : 0;
      const w = set.block.w * scale, h = (set.block.h + set.copies * 2 * set.copyStep) * scale;
      const side = !set.foot && (s.kind === 'lockup' || (s.kind === 'title' && film) || scale < 1 || set !== s.settings[0] || (s.kind === 'whisper' && !cinema));
      const xs = s.kind === 'title' && this.o.song.picture === 'still' ? [W * 0.535] : side ? [mx, (W - w) / 2, W - mx - w] : [(W - w) / 2];
      const mids = set.foot ? [0.84, 0.76, 0.16] : s.kind === 'whisper' ? (cinema ? [0.78, 0.5, 0.24] : [0.8, 0.66, 0.2]) : [0.28, 0.36, 0.44, 0.52, 0.6, 0.7];
      const words = set.block.pieces, all = words.reduce((a, p) => a + p.w * p.h, 0) || 1;
      for (const x of xs) for (const mid of mids) {
        const y = clamp(mid * H - (h + noteH) / 2, my, Math.max(my, H - my * 1.3 - h - noteH));
        let lost = 0, face = 0, coat = 0, kiss = 0;
        for (const p of words) {
          const u = this.under(x, y + set.copies * set.copyStep * scale, scale, p), part = (p.w * p.h) / all;
          if (good && !set.foot && u.hid < READS) kiss += Math.min(1, u.hid / 0.2) * part;
          else if (good && !set.foot && u.face > 0.22) lost = Math.max(lost, u.hid);
          else { face += u.face * part; coat += u.hid * part; }
        }
        const b = this.inPicture(x, y, w, h);
        let score = rnd() * 0.08 + Math.min(1, (w * h) / (W * H * 0.34)) * 0.75 + kiss * 0.8 - lost * 5 - face * 6 - coat * 1.3;
        if (set.foot) score += (y > H / 2 ? 0.12 : 0) - 0.3 + coat * 1.1;
        score -= eyes.busy(...b) * (s.kind === 'whisper' ? 3.2 : 1.1);
        if (set.note && !s.latin) score -= eyes.over(eyes.face, ...this.inPicture(x, y + h + s.noteGap, set.note.w, set.note.h)) * 1.4;
        if (s.kind !== 'whisper' && !set.foot) score -= (Math.abs(y + h / 2 - H * 0.47) / H) * 0.5;
        else if (!set.foot && !cinema && x > mx && x < W - mx - w) score -= 0.35;
        if (s.kind === 'whisper') score += y > H / 2 ? 0.3 : 0;
        if (score > best.score) best = { score, x, y, scale, set };
      }
    }
    Object.assign(s, best.set);
    s.x = best.x; s.y = best.y; s.scale = best.scale;
    for (const q of s.quads) {
      if (q.small) continue;
      const u = this.under(s.x, s.y + s.copies * s.copyStep * s.scale, s.scale, q.piece);
      q.hid = u.hid;
      q.depth = q.depthTo = good && !s.foot && (u.hid < READS || u.face > 0.22) ? 1 : 0;
    }
    s.placed = true;
  }

  /** Light letters, unless they stand on a bright picture: then ink. `cut`: a new shot, decided afresh. */
  private tone(s: Scene, cut: boolean) {
    const film = this.o.song.picture === 'film', K = s.scale;
    const lum = film ? this.eyes.over(this.eyes.light, ...this.inPicture(s.x, s.y, s.block.w * K, s.block.h * K)) : 0.2;
    if (cut) { s.dark = lum > 0.66; s.darkMix = s.dark ? 1 : 0; } else if (s.dark ? lum < 0.42 : lum > 0.84) s.dark = !s.dark;
    if (s.note) {
      const nl = film ? this.eyes.over(this.eyes.light, ...this.inPicture(s.x + this.noteX(s), s.y + (s.block.h + s.copies * 2 * s.copyStep) * K + s.noteGap, s.note.w, s.note.h)) : 0.2;
      if (cut) { s.noteDark = nl > 0.62; s.noteMix = s.noteDark ? 1 : 0; } else if (s.noteDark ? nl < 0.42 : nl > 0.8) s.noteDark = !s.noteDark;
    }
    const [r, g, b] = this.eyes.hue;
    const k = s.darkMix, m = (l: number, d: number) => l * (1 - k) + d * k;
    s.sung = [m(0.93 + 0.07 * r, r * 0.09), m(0.917 + 0.07 * g, g * 0.07), m(0.888 + 0.07 * b, b * 0.09)];
    s.unsung = [m(0.72 + 0.2 * r, r * 0.25), m(0.72 + 0.2 * g, g * 0.25), m(0.72 + 0.2 * b, b * 0.25)];
  }

  private drawScene(s: Scene, t: number, layer: 'back' | 'front') {
    const g = this.g, { W, H } = this;
    const life = clamp((t - s.in) / Math.max(0.1, s.out - s.in));
    const gone = clamp((t - s.out) / (s.serif ? 0.32 : 0.14));
    const big = s.kind === 'hero' || s.kind === 'title' || s.kind === 'single' || s.kind === 'echo';
    const push = 1 + life * (big ? 0.035 : 0.018) + ease(gone) * (big ? 0.05 : 0.02) + this.ears.pulse * (big ? 0.012 : 0.005);
    const S = s.scale;
    const since = this.last - s.dipAt, dip = !s.dipAt ? 1 : since < 0.12 ? 1 - since / 0.12 : clamp((since - 0.12) / 0.2);
    const cx = s.x + (s.block.w * S) / 2, cy = s.y + (s.copies * s.copyStep + s.block.h / 2) * S;
    g.use('word').t('atlas', 0, s.atlas).t('world', 1, this.t.up[3].tex).f('stage', W, H).f('atlasPx', s.atlasW, s.atlasH).f('turn', push, 0, 0).f('pivot', cx, cy).f('soft', 0.035).f('line', 0).f('sheen', s.dark ? 0 : 1);
    const y0 = s.y + s.copies * s.copyStep * S;
    for (let copy = -s.copies; copy <= s.copies; copy++) {
      for (const q of s.quads) {
        const p = q.piece;
        if (q.small && (copy || layer === 'back' || !s.noteOn)) continue; // the reading is always in front
        const layerAlpha = layer === 'back' ? (q.depth > 0.004 ? 1 : 0) : 1 - q.depth;
        if (!q.small && layerAlpha < 0.004) continue;
        const enter = q.inAt + Math.abs(copy) * 0.07;
        const k = (t - enter) / (s.serif || q.small ? 0.62 : 0.42);
        if (k <= 0) continue;
        const a = ease(k);
        let alpha = (q.small ? clamp(k * 1.6) * 0.92 : s.serif ? clamp(k * 1.5) : clamp(k * 5)) * (1 - ease(gone)) * (q.small ? 1 : layerAlpha);
        let fill = q.timed ? clamp((t - q.start) / (q.end - q.start)) : 1;
        if (t < q.start && q.timed) fill = 0;
        let rise = q.small || s.serif || s.kind === 'single' ? 0 : 1 - a;
        let blur = (s.serif || q.small ? (1 - a) * H * 0.012 : 0) + ease(gone) * H * (big ? 0.014 : 0.008);
        let sx = 0, sy = 0, zoom = push;
        if (s.kind === 'single' && !q.small) {
          const next = s.quads.find((z) => !z.small && z.piece.index === p.index + 1);
          const over = next ? clamp((t - next.start + 0.05) / 0.1) : 0;
          alpha = clamp(k * 6) * (1 - over) * (1 - ease(gone)) * layerAlpha; fill = 1; zoom = push * (1.16 - 0.16 * a) ; blur += (1 - a) * H * 0.006;
          if (alpha < 0.01) continue;
        }
        if (s.kind === 'lockup' && !s.serif) sx = (p.row % 2 ? 1 : -1) * (0.5 - life) * W * 0.006;
        const heat = q.timed ? Math.exp(-Math.max(0, t - q.start) / 0.5) * (t >= q.start ? 1 : 0) : Math.exp(-Math.max(0, k) * 1.6) * 0.5;
        const ox = q.small ? s.x + (this.noteX(s)) : s.x, oy = q.small ? s.y + (s.block.h + s.copies * 2 * s.copyStep) * S + s.noteGap : y0 + copy * s.copyStep * S;
        const Z = q.small ? 1 : S;
        const pd = (q.aw - p.w) / 2, pdy = (q.ah - p.h) / 2;
        const accent = !q.small && (p.row === s.accentRow) && !s.dark;
        const nm = s.noteMix, col = q.small ? ([1 - 0.94 * nm, 0.99 - 0.94 * nm, 0.97 - 0.9 * nm] as const) : accent ? this.eyes.hue : s.sung;
        const faint = copy ? 0.2 : 1;
        g.f('at', q.ax / s.atlasW, q.ay / s.atlasH, q.aw / s.atlasW, q.ah / s.atlasH)
          .f('rect', ox + (p.x - pd) * Z, oy + (p.y - pdy) * Z, q.aw * Z, q.ah * Z)
          .f('inkBox', pd / q.aw, pdy / q.ah, p.w / q.aw, p.h / q.ah)
          .f('turn', q.small ? 1 : zoom, 0, 0).f('shift', sx, sy)
          .f('sung', col[0], col[1], col[2]).f('unsung', ...(q.small ? ([0.93 - 0.8 * nm, 0.92 - 0.8 * nm, 0.9 - 0.76 * nm] as [number, number, number]) : s.unsung)).f('halo', q.small ? 0.7 * (1 - nm) : s.kind === 'whisper' ? 0.55 * (1 - s.darkMix) : 0)
            .f('unsungAlpha', q.small ? 0.66 : copy ? 0.5 : s.kind === 'whisper' ? 0.55 : s.dark ? 0.4 : 0.62).f('glass', s.dark || q.small || s.kind === 'whisper' ? 0 : this.o.song.picture === 'film' ? 0.85 : 0.3)
          .f('fill', copy ? 1 : fill).f('alpha', alpha * faint * dip).f('blur', blur).f('rise', rise).f('heat', s.dark ? 0 : heat * (q.small ? 0 : 1));
        g.draw();
      }
    }
  }
  private noteX(s: Scene): number {
    if (!s.note) return 0;
    const lean = s.kind === 'whisper' && this.o.look !== 'cinema' || s.kind === 'lockup' || (s.block !== s.settings[0].block && !s.foot) || (s.kind === 'title' && this.o.song.picture === 'still') ? 0 : (s.block.w * s.scale - s.note.w) / 2;
    return clamp(s.x + lean, this.W * 0.03, this.W * 0.97 - s.note.w) - s.x;
  }

  private blurChain(src: WebGLTexture, w: number, h: number, downs: Target[], ups: Target[], keep: number, crop: [number, number, number, number] = [0, 0, 1, 1]) {
    const g = this.g; let tex = src, sw = w, sh = h;
    downs.forEach((d, i) => { g.to(d).use('down').t('s', 0, tex).f('px', 1 / sw, 1 / sh).f('crop', ...(i ? [0, 0, 1, 1] : crop) as [number, number, number, number]).draw(); tex = d.tex; sw = d.w; sh = d.h; });
    for (let i = ups.length - 1; i >= 0; i--) { const s = i === ups.length - 1 ? downs[downs.length - 1] : ups[i + 1]; g.to(ups[i]).use('up').t('s', 0, s.tex).t('fine', 1, downs[i].tex).f('px', 1 / s.w, 1 / s.h).f('keep', keep).draw(); }
  }

  private tick = (ts: number) => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.tick);
    const now = ts / 1000; const dt = Math.min(0.1, Math.max(0.001, now - this.last)); this.last = now;
    if (!this.W || this.shown < 0) return;
    const t0 = performance.now();
    this.stats.fps += (1 / dt - this.stats.fps) * 0.05;
    this.ears.attach(); this.ears.tick(now, dt);
    const g = this.g, gl = g.gl, song = this.o.song;
    const t = this.now();
    const slot = this.ring[this.shown];

    // Which lines are on, and soon.
    const wants = this.want(t);
    for (const [k, s] of this.scenes) if (!wants.some((w) => w.key === k)) { gl.deleteTexture(s.atlas); this.scenes.delete(k); }
    let built = false;
    for (const w of wants) if (!this.scenes.has(w.key) && !built) { this.scenes.set(w.key, this.build(w.key, w.i, w.in, w.out)); built = true; }
    const live = [...this.scenes.values()].filter((s) => t >= s.in && t < s.out + 0.34);
    let depth = 0, dark = 0;
    const freshCut = this.cutFrame > this.seenCut && this.shownFrame >= this.cutFrame;
    if (freshCut) this.seenCut = this.cutFrame;
    for (const s of live) {
      if (!s.placed) { this.place(s); this.tone(s, true); }
      else if (freshCut && t < s.out - 0.25) {
        // A new shot: the line is staged again if this one puts somebody's face under it, or hides it.
        const K = s.scale, y0 = s.y + s.copies * s.copyStep * K;
        const bad = s.quads.some((q) => { if (q.small) return false; const u = this.under(s.x, y0, K, q.piece); return u.face > 0.22 && (u.hid > READS + 0.08 || !q.depthTo); });
        if (bad) this.place(s);
        this.tone(s, true);
      }
      this.tone(s, false);
      s.darkMix += clamp((s.dark ? 1 : 0) - s.darkMix, -dt / 0.2, dt / 0.2); s.noteMix += clamp((s.noteDark ? 1 : 0) - s.noteMix, -dt / 0.2, dt / 0.2);
      s.depth = 0;
      const ok = song.picture === 'film' && s.wantsBehind && !!this.matte?.ready && this.eyes.sure > 0.2 && slot.hasMask;
      for (const q of s.quads) {
        if (q.small) continue;
        const u = this.under(s.x, s.y + s.copies * s.copyStep * s.scale, s.scale, q.piece);
        q.hid += (u.hid - q.hid) * Math.min(1, dt / 0.12);
        // Somebody walks across it: it steps in front of them, and goes back only on a new shot.
        if (q.depthTo && (!ok || (q.hid > READS + 0.14 && u.face < 0.22))) q.depthTo = 0;
        else if (freshCut && ok && !s.foot && u.hid < READS) q.depthTo = 1;
        q.depth = freshCut ? q.depthTo : q.depth + clamp(q.depthTo - q.depth, -dt / 0.22, dt / 0.22);
        s.depth = Math.max(s.depth, q.depth);
      }
      // Somebody has drifted under it within the shot: it goes, and comes back where there is room.
      if (song.picture === 'film' && !s.dipAt && t < s.out - 0.7 && s.moved < 2) {
        const y0 = s.y + s.copies * s.copyStep * s.scale; let on = 0, all = 0;
        for (const q of s.quads) if (!q.small) { const a = q.piece.w * q.piece.h; all += a; const u = this.under(s.x, y0, s.scale, q.piece); if (u.face > 0.3 && (q.depth < 0.5 || u.hid > 0.5)) on += a; }
        s.onFace = on > all * 0.12 ? s.onFace + dt : 0;
        if (s.onFace > 0.4) { s.dipAt = now; s.onFace = 0; s.moved++; }
      }
      if (s.dipAt && now - s.dipAt > 0.12 && s.onFace >= 0) { this.place(s); this.tone(s, true); s.onFace = -1; }
      if (s.dipAt && now - s.dipAt > 0.34) { s.dipAt = 0; s.onFace = 0; }
      depth = Math.max(depth, s.depth); dark = Math.max(dark, s.darkMix);
    }
    const on = live.some((s) => t < s.out);
    const lerp = (a: number, b: number, s: number) => a + (b - a) * Math.min(1, dt / s);
    this.expose = lerp(this.expose, on ? (song.picture === 'film' ? 0.8 + 0.2 * dark : 0.68) : 0.97, 0.45);
    this.scrim = lerp(this.scrim, on ? (song.picture === 'film' ? 0.62 : 0.12) : 0, 0.25);
    this.zoomed = 1.012 + 0.006 * this.ears.pulse;
    this.bars = freshCut || this.born + 1500 > performance.now() ? this.eyes.bars : lerp(this.bars, this.eyes.bars, 0.35);
    this.field = lerp(this.field, song.picture === 'film' ? 0 : 1, 0.6);

    gl.disable(gl.BLEND);
    const crop = this.crop();
    const maskCrop: [number, number, number, number] = [crop[0], 1 - crop[1], crop[2], -crop[3]];
    this.blurChain(slot.tex, this.vw, this.vh, this.t.chain, this.t.up, 0.0, this.field > 0.5 ? this.stillCrop() : crop);
    if (depth > 0 && slot.hasMask) {
      const cur = this.t.matte[this.flip], prev = this.t.matte[1 - this.flip];
      g.to(cur).use('matte').t('mask', 0, slot.mask).t('vid', 1, slot.tex).t('prev', 2, prev.tex).f('px', 1 / 256, 1 / 144).f('carry', now - this.eyes.cutAt < 0.12 ? 0 : 0.25).f('crop', ...crop).draw();
      this.flip = 1 - this.flip;
    }
    // Words.
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const [layer, target] of [['back', this.t.back], ['front', this.t.front]] as const) {
      g.to(target); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      for (const s of live) this.drawScene(s, t, layer);
    }
    // The letters' light and shade come from both layers together.
    g.to(this.t.words[0]); gl.clear(gl.COLOR_BUFFER_BIT);
    for (const src of [this.t.back, this.t.front]) g.use('down').t('s', 0, src.tex).f('px', 1 / src.w, 1 / src.h).f('crop', 0, 0, 1, 1).draw();
    gl.disable(gl.BLEND);
    this.blurChain(this.t.words[0].tex, this.t.words[0].w, this.t.words[0].h, this.t.words.slice(1), this.t.wordsUp.slice(1), 0.25);

    const cover = this.coverCard(t, dt);
    const mean = this.eyes.light.reduce((a, b) => a + b, 0) / this.eyes.light.length;
    this.gain += (clamp(0.42 / Math.max(0.08, mean), 0.8, 2.8) - this.gain) * Math.min(1, dt / 1);
    g.to(this.t.scene).use('scene').t('vid', 0, slot.tex).t('near', 1, this.t.up[1].tex).t('far', 2, this.t.up[4].tex).t('matte', 3, this.t.matte[1 - this.flip].tex).t('rough', 4, slot.mask).t('back', 5, this.t.back.tex).t('front', 6, this.t.front.tex).t('glow', 7, this.t.wordsUp[2].tex).t('shade', 8, this.t.wordsUp[3].tex)
      .f('crop', ...crop).f('maskCrop', ...maskCrop).f('expose', this.expose).f('scrim', this.scrim).f('depth', slot.hasMask ? depth : 0).f('field', this.field).f('time', (now % 3600) + this.weather).f('aspect', this.W / this.H).f('accent', ...this.eyes.hue).f('pulse', this.ears.pulse).f('dark', dark).f('level', this.ears.level)
      .f('cover', ...cover.box).f('coverCrop', ...cover.crop).f('coverOn', cover.on).f('gain', this.gain).draw();
    this.blurChain(this.t.scene.tex, this.W, this.H, this.t.bloom, this.t.bloomUp, 0.35);
    const fade = this.leaving ? 1 - clamp((performance.now() - this.leaving) / 300) : clamp((performance.now() - this.born) / 900);
    g.to(null, this.W, this.H).use('finish').t('scene', 0, this.t.scene.tex).t('bloom', 1, this.t.bloomUp[0].tex).t('raw', 2, slot.tex).f('crop', ...crop).f('time', now % 97).f('res', this.W, this.H).f('pulse', this.ears.pulse).f('grain', 1).f('bars', 0).f('fade', fade).draw();

    const cost = performance.now() - t0;
    this.stats.frame += (cost - this.stats.frame) * 0.05;
    this.stats.matte = this.matte?.took ?? 0; this.stats.depth = depth; this.stats.tier = this.tier; this.stats.res = `${this.W}x${this.H}`;
    this.stats.scenes = live.map((s) => `${s.key}:${s.kind}:x${s.scale}${s.block === s.settings[0].block ? '' : s.foot ? 'foot' : 'col'}:${s.quads.filter((q) => !q.small).map((q) => (q.depth > 0.5 ? 'b' : 'f') + Math.round(q.hid * 100)).join(',')}`).join(' ');
    // Falling behind for three seconds: a smaller stage.
    if (!this.o.video.paused && performance.now() - this.born > 4000) {
      this.slowFrames = dt > 0.03 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1.5);
      if (this.slowFrames > 90 && this.tier < 2) { this.tier++; this.slowFrames = 0; this.resize(); }
    }
  };

  /** A static upload is a square cover between bars, as often as not: the middle square of the picture. */
  private stillCrop(): [number, number, number, number] {
    const w = Math.min(1, this.vh / this.vw || 0.5625);
    return [(1 - w) / 2, 0, w, 1];
  }
  private sleeve = 0;
  private gain = 1;
  /** The cover stands on the stage while nobody sings: at the start, and in the breaks. */
  private coverCard(t: number, dt: number): { box: [number, number, number, number]; crop: [number, number, number, number]; on: number } {
    const L = this.o.song.lines;
    let show = this.o.song.picture === 'still';
    if (show) {
      const i = L.findIndex((l) => l.start > t);
      const next = i < 0 ? Infinity : L[i].start, before = i < 0 ? L[L.length - 1] : L[i - 1];
      const free = before ? this.window(L.indexOf(before)).out + 0.3 : -1;
      show = t > free && t < next - 1 && next - 1 - Math.max(free, 0) > 2.6;
    }
    this.sleeve += clamp((show ? 1 : 0) - this.sleeve, -dt / 0.7, dt / 1.1);
    const k = this.sleeve * this.sleeve * (3 - 2 * this.sleeve);
    const opening = (L[0]?.start ?? 0) > 4.2 && t < (L[0]?.start ?? 0);
    const h = 0.58 * (0.94 + 0.06 * k) * (1 + 0.004 * this.ears.pulse), w = (h * this.H) / this.W;
    // Beside the title while there is one, else in the middle.
    const x = opening ? 0.5 - w - 0.035 : 0.5 - w / 2;
    return { box: [x, 0.5 - h / 2, w, h], crop: this.stillCrop(), on: k };
  }
  get quiet() { return this.eyes.quiet; }
  get moving() { return this.eyes.moving; }
  /** For the test bench. */
  peek() { return { ...this.stats, t: this.now(), people: this.eyes.people, sure: this.eyes.sure, hue: this.eyes.hue.map((x) => +x.toFixed(2)), quiet: +this.eyes.quiet.toFixed(1), moving: +this.eyes.moving.toFixed(1), pulse: this.ears.pulse, level: this.ears.level, plan: this.plan.map((p) => p.kind).join(','), units: this.o.song.lines.slice(0, 3).map((l) => units(l.text)) }; }
}
void hsl; export type { VoiceName };
