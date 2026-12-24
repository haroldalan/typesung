// Draws the lyric video over the film: the picture, the words set into it, and the people in front of them.
import { onItsSide, upright } from './lying';
import { GL, type Target } from './gl';
import { DOWN, FINISH, FULL, MATTE, SCENE, UP, WORD_FS, WORD_VS } from './shaders';
import { Ears } from './ears';
import { Eyes, type Face } from './eyes';
import { Looker } from './matte';
import { cards, LEAD, type Card } from './cards';
import { drift, enter, leave, leaving, REST, type Part as Place, type Pose } from './choreo';
import { amiss, compose, inkOf, judge, loose, remedy, onBare, onBody, onFace, onHead, type Put, type Rect, type Setting, type Shot, type Standing, type Type, type Want, settled } from './compose';
import { direct, seeded, units } from './director';
import { VOICES, type VoiceName } from './fonts';
import { dimmed, mix, reads, steady, type Ink, type Place as Under, type RGB } from './ink';
import { kitFor, type Enter, type Kit } from './kits';
import { cast, type Main } from './mainline';
import { apply, back, chain, STILL, type Cam } from './track';
import { forgetInk, measure, setFont, wordsOf, written, type Measured } from './typeset';
import { each, lifting, looksAt, nearer, whose, type Box } from './grid';
import type { Line, Look, Song } from './types';

/** A letter on the sheet: where it was drawn, and its ink there. */
interface Glyph { sx: number; sy: number; sw: number; sh: number; pad: number; em: number }
interface Word { m: Measured; /** Em of a letter whose capitals are 1 high. */ e: number; type: Type | null; glyphs: Glyph[]; at: number; small: boolean; key: boolean; quiet: boolean; luck: number }
interface Scene {
  card: Card; kit: Kit; how: Enter;
  words: Word[]; small: Word[]; sheet: WebGLTexture; sheetW: number; sheetH: number;
  set: Setting | null; smallPuts: Put[]; box: Rect;
  ink: Ink; shot: number; /** The camera as it was when the card was set, undone. */ undo: Cam;
  /** Behind the people (1) or in front of them (0), and which of the two it is going to. */
  depth: number; behind: boolean;
  /** Seconds it has stood in the way, or been hidden. */ bad: number; dip: number; /** When they were last laid. */ laid: number; moves: number;
  /** Seconds it has been hard to read; the ink it had before, and when it changed. */ hard: number; inkWas: Ink | null; turned: number; /** When its letters last went from light to dark or back. */ flipped: number; /** It has an ink of its own. */ seen: boolean;
  /** Song time it was cut short at. */ ended: number;
  /** Share of it that lay on somebody when it was set. */ stood: number; /** Has come to the front of somebody in this shot, and stays there. */ stepped: boolean;
  hitAt: number; hit: boolean;
}
interface Slot { tex: WebGLTexture; id: number; mask: WebGLTexture; hasMask: boolean; /** Film time, s. */ time: number; at: number; cam: Cam; step: Cam; shot: number }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const RING = 5;
/** Seconds the shutter is open: film's half turn at 24 frames. */
const SHUTTER = 1 / 48;
const MANY = 1200;

export interface StageOptions { host: HTMLElement; video: HTMLVideoElement; song: Song; look: Look; main?: Main; second?: boolean; matteUrl: string | null; facesUrl?: string | null; before?: Node | null; onDead?: (why: string) => void }

export class Stage {
  readonly canvas = document.createElement('canvas');
  /** Seconds added to the lyrics' times (the listener's own nudge). */
  offset = 0;
  /** Which writing of a line is large, and whether the other stands beneath. */
  main: Main; second: boolean;
  private lines: Line[] = [];
  private deck: Card[] = [];
  private kit!: Kit;
  stats = { fps: 0, frame: 0, eyes: 0, late: 0, compose: 0, matte: 0, faces: 0, face: 0, depth: 0, scenes: '', tier: 0, res: '' };
  private g: GL;
  private ears: Ears;
  private eyes = new Eyes();
  private matte: Looker<ImageBitmap> | null = null;
  private faces: Looker<Face[]> | null = null;
  private facesAt = 0;
  private W = 0; private H = 0;
  private ring: Slot[] = [];
  private at = 0; private shown = -1; private frameId = 0; private shownFrame = 0;
  private vw = 0; private vh = 0;
  private t!: { back: Target; front: Target; scene: Target; matte: [Target, Target]; chain: Target[]; words: Target[]; wordsUp: Target[]; bloom: Target[]; bloomUp: Target[]; up: Target[] };
  private flip = 0;
  private scenes = new Map<string, Scene>();
  /** The listener has asked their computer for less movement. */
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private raf = 0; private vfc = 0; private dead = false;
  private last = 0; private lastGrid = 0;
  private born = performance.now();
  /** Every song's still scene starts somewhere else in the same sky. */
  private weather = 0;
  private expose = 1; private dim = 0; /** How far the people stand out of the dimmed picture, in their own light. */ private lift = 0; private dark = 0; private lightHere = 0.3; private kick = 0; private kickWay = 1;
  private stuff = { lit: 0.5, skin: 0.4, air: 0.1, shine: 0.1 };
  private field = 0; private slowFrames = 0; private tier = 0;
  private ro: ResizeObserver;
  private leaving = 0;
  private cutFrame = 0; private seenCut = 0; private cutShown = 0;
  /** Where the camera has gone since the film last cut, and how many shots there have been. */
  private cam: Cam = STILL; private shot = 0;
  private lastSet: { x: number; y: number; shot: number } | null = null; private lastInk: Ink | null = null;
  private numbers = new Float32Array(MANY * 24); private count = 0;

  constructor(private o: StageOptions) {
    this.main = o.main ?? 'original'; this.second = o.second ?? true;
    this.g = new GL(this.canvas);
    const g = this.g;
    g.program('down', FULL, DOWN); g.program('up', FULL, UP); g.program('matte', FULL, MATTE);
    g.program('word', WORD_VS, WORD_FS); g.program('scene', FULL, SCENE); g.program('finish', FULL, FINISH);
    this.ears = new Ears(o.video);
    if (o.matteUrl) this.matte = new Looker(o.matteUrl, (d) => d.mask ?? null);
    if (o.facesUrl) this.faces = new Looker(o.facesUrl, (d) => d.faces ?? null);
    this.canvas.className = 'lv-stage';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block;z-index:11';
    o.host.insertBefore(this.canvas, o.before ?? null);
    this.canvas.addEventListener('webglcontextlost', () => this.die('context lost'));
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(o.host);
    this.direct();
    this.weather = Math.floor(seeded(o.song.id + 'sky')() * 9000);
    this.field = o.song.picture === 'film' ? 0 : 1;
    this.resize();
    this.onVideoFrame();
    this.raf = requestAnimationFrame(this.tick);
  }

  get song() { return this.o.song; }
  get look() { return this.o.look; }
  private get film() { return this.o.song.picture === 'film'; }
  private direct() {
    this.lines = this.o.song.lines.map((l) => cast(l, this.main, this.second));
    const song = { ...this.o.song, lines: this.lines };
    this.kit = kitFor(this.o.song, this.o.look);
    this.deck = cards(song.id, this.lines, direct(song, this.o.look), this.o.look);
    const first = this.deck[0]?.in ?? 1e9;
    if (first > 3.6) {
      // The song's name, before anybody sings.
      const start = 0.9, words = wordsOf(song.title), key = words.reduce((b, w, i) => (units(w) > units(words[b]) ? i : b), 0);
      this.deck.unshift({ id: 'title', line: -1, loud: true, repeats: 1, timed: false, rest: true, in: start, out: Math.min(first - 0.7, 5.2), under: [{ text: song.artist, at: start + 0.5 }], words: words.map((text, i) => ({ text, start: start + LEAD + i * 0.11, end: start + LEAD + (i + 1) * 0.11, light: false, key: i === key && words.length > 1 })) });
    }
  }
  setLook(look: Look) { this.o.look = look; this.lastInk = null; this.direct(); this.dropScenes(); }
  setSong(song: Song) { this.o.song = song; this.direct(); this.dropScenes(); }
  setPicture(p: Song['picture']) { this.o.song.picture = p; this.dropScenes(); }
  setMain(main: Main, second: boolean) { if (main === this.main && second === this.second) return; this.main = main; this.second = second; this.direct(); this.dropScenes(); }

  /** Fades back to YouTube's own picture, then goes. */
  leave(ms = 350): Promise<void> {
    if (this.dead) return Promise.resolve();
    this.leaving = performance.now();
    return new Promise((r) => setTimeout(() => { this.destroy(); r(); }, ms));
  }
  /** Taken down on purpose, the context is lost too, a moment later: that is no failure. */
  private die(why: string) { if (this.dead) return; this.destroy(); this.o.onDead?.(why); }
  destroy() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    if (this.vfc) this.o.video.cancelVideoFrameCallback(this.vfc);
    this.ro.disconnect();
    this.ears.close();
    this.matte?.close(); this.faces?.close();
    this.canvas.remove();
    this.g.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private dropScenes() { this.lastSet = null; for (const s of this.scenes.values()) this.g.gl.deleteTexture(s.sheet); this.scenes.clear(); }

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

  /** The part of the picture the stage shows, 0..1 of it: all of it, with black where the shapes differ, as YouTube has it. */
  private crop(): [number, number, number, number] {
    const va = this.vw / this.vh || 16 / 9, sa = this.W / this.H;
    // A hair's difference is a rounding of the player's, not a shape.
    if (Math.abs(va / sa - 1) < 0.012) return [0, 0, 1, 1];
    const w = va > sa ? 1 : sa / va, h = va > sa ? va / sa : 1;
    return [(1 - w) / 2, (1 - h) / 2, w, h];
  }
  /** Where the picture is on the stage, px; `bare`: without its own black bars. */
  private frame(bare: boolean | 'words' = true): Rect {
    if (!this.film) return { x: 0, y: 0, w: this.W, h: this.H };
    const c = this.crop(), x = (-c[0] / c[2]) * this.W, y = (-c[1] / c[3]) * this.H, w = this.W / c[2], h = this.H / c[3], b = bare === 'words' ? Math.max(this.eyes.bars, this.eyes.keepOut) : bare ? this.eyes.bars : 0, s = bare ? this.eyes.sides : 0;
    return { x: x + w * s, y: y + h * b, w: w * (1 - 2 * s), h: h * (1 - 2 * b) };
  }

  // ---- the picture ----------------------------------------------------------------------
  /** The last outline there is, and the shot it is from: a frame that got none of its own is shown with it. */
  private outline: WebGLTexture | null = null; private outlineOf = -1; private outlined = 0;
  /** Which side the picture is laid on for the face finder, and how often it has looked in vain. */
  private tilt = 0; private looks = 0;
  private onVideoFrame = () => {
    if (this.dead) return;
    this.vfc = this.o.video.requestVideoFrameCallback((_now, meta) => { this.grab(meta.mediaTime); this.onVideoFrame(); });
  };

  private grab(time: number) {
    const v = this.o.video, gl = this.g.gl;
    if (!v.videoWidth || document.hidden) return;
    if (v.videoWidth !== this.vw || v.videoHeight !== this.vh) {
      this.vw = v.videoWidth; this.vh = v.videoHeight;
      this.ring.forEach((r) => { gl.deleteTexture(r.tex); gl.deleteTexture(r.mask); });
      this.ring = Array.from({ length: RING }, () => ({ tex: this.g.texture(gl.LINEAR), id: 0, mask: this.g.texture(gl.LINEAR), hasMask: false, time: 0, at: 0, cam: STILL, step: STILL, shot: 0 }));
      this.shown = -1; this.at = 0; this.outline = null;
    }
    const slot = this.ring[this.at];
    const index = this.at;
    this.at = (this.at + 1) % RING;
    slot.id = ++this.frameId; slot.hasMask = false; slot.time = time; slot.at = performance.now();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, slot.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, v); } catch { this.die('video not readable'); return; }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    const now = performance.now() / 1000, dt = Math.min(0.5, now - this.lastGrid);
    const cut = this.eyes.frame(v, now, dt);
    this.stats.eyes += (performance.now() - now * 1000 - this.stats.eyes) * 0.05;
    if (cut) { this.cutFrame = slot.id; this.eyes.forget(); this.cam = STILL; this.shot++; } else this.cam = chain(this.cam, this.eyes.camera);
    this.eyes.remember(dt);
    this.lastGrid = now;
    slot.cam = this.cam; slot.step = this.eyes.camera; slot.shot = this.shot;
    const id = slot.id;
    const wants = this.matte?.ready && this.film && this.tier < 2;
    if (!wants) { this.shown = index; this.shownFrame = id; return; }
    // Faces are looked for eight times a second, and at once in a new shot: that frame waits for them,
    // so that a card is never first seen lying on one.
    let faces: Promise<unknown> | null = null;
    if (this.faces?.ready && !this.faces.inFlight && (cut || now - this.facesAt > (this.glance < 2 ? 0.04 : 0.12))) {
      this.facesAt = now;
      // Nobody upright: they may be lying down. Every other look is at the picture on its side, and stays so while that finds them.
      if (cut) { this.tilt = 0; this.looks = 0; } else if (this.eyes.found.length) this.looks = 0;
      else { this.looks++; this.tilt = this.looks > 2 && this.looks % 2 ? (this.looks % 4 === 1 ? 1 : -1) : 0; }
      const tall = Math.max(16, Math.round((256 * this.vh) / this.vw)), tilt = this.tilt;
      const look = (tilt ? this.faces.find(onItsSide(v, 256, tall, tilt)).then((f) => f && f.map((b) => upright(b, 256, tall, tilt)).filter((b) => b.h > 0.12)) : this.facesIn(v, cut)).then((f) => { if (f && !this.dead && this.cutFrame <= id) this.eyes.faces(f, performance.now() / 1000, cut); }).catch(() => {});
      if (cut) faces = Promise.race([look, new Promise((done) => setTimeout(done, 45))]);
    }
    // A slow machine shows the newest frame with the last outline it has.
    if (this.matte!.inFlight >= 3 || this.matte!.took > 70) { this.shown = index; this.shownFrame = id; if (this.matte!.inFlight >= 3) return; }
    void this.seen(v, this.matte!, this.looksFor(cut), 'medium').then(async (m) => {
      if (faces) await faces;
      if (this.dead) { m?.close(); return; }
      if (m && slot.id === id && this.eyes.mask(m, performance.now() / 1000, slot.shot)) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, slot.mask);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m);
        slot.hasMask = true; this.outline = slot.mask; this.outlineOf = slot.shot;
      }
      m?.close();
      if (slot.id === id && id > this.shownFrame) { this.shown = index; this.shownFrame = id; }
    }).catch(() => { if (slot.id === id && id > this.shownFrame) { this.shown = index; this.shownFrame = id; } });
  }

  /** From where to where the words on the stage reach across the picture, 0..1. */
  private reach: [number, number] | null = null;
  private turns = 0;
  /** What the finder of people looks at in this frame: of a wide film, the part with the words in it, and every fourth time the rest. A new shot is looked at whole. */
  private looksFor(cut: boolean): Box[] {
    const parts = looksAt(this.vw / this.vh, this.eyes.bars), n = this.turns++;
    if (cut || parts.length < 2) return parts;
    const { w, y, h } = parts[0], [a, b] = this.reach ?? [0, 1];
    if (b - a > w * 0.96) return [parts[n % 2]];
    const x = clamp((a + b) / 2 - w / 2, 0, 1 - w);
    return [n % 4 === 3 ? parts[x > (1 - w) / 2 ? 0 : 1] : { x, y, w, h }];
  }
  /** The frame shown to one of the finders, small, part by part. A dark one is lit for them, and coloured light paled: they learnt from photographs. */
  private seen<T>(v: HTMLVideoElement, finder: Looker<T>, parts: Box[], q: 'low' | 'medium'): Promise<T | null> {
    const c = new OffscreenCanvas(256, 144 * parts.length), x = c.getContext('2d')!, k = lifting(this.eyes.light.data);
    x.imageSmoothingQuality = q; x.filter = `saturate(0.4)${k > 1.1 ? ` brightness(${k.toFixed(2)})` : ''}`;
    parts.forEach((p, i) => x.drawImage(v, p.x * this.vw, p.y * this.vh, p.w * this.vw, p.h * this.vh, 0, i * 144, 256, 144));
    return finder.find(c.transferToImageBitmap(), parts);
  }
  /** Faces, one look at a time: those found in the others the time before are still there. */
  private glances: Box[][] = []; private glance = 0;
  private async facesIn(v: HTMLVideoElement, cut: boolean): Promise<Box[] | null> {
    const shape = this.vw / this.vh, parts = looksAt(shape, this.eyes.bars);
    if (cut) this.glance = 0;
    const one = cut ? -1 : whose(this.glance++, parts.length), all = [...parts, ...nearer(shape, this.eyes.bars)];
    const f = await this.seen(v, this.faces!, cut ? parts : [all[one]], 'low');
    if (!f) return f;
    if (cut || this.glances.length !== all.length) this.glances = all.map((p, i) => (cut && i < parts.length ? f.filter((b) => Math.abs(b.x + b.w / 2 - p.x - p.w / 2) < p.w / 2) : []));
    // From nearer by only the small are new; the large ones are cut off by its edges.
    if (!cut) this.glances[one] = one < parts.length ? f : f.filter((b) => b.h < 0.16);
    return each(this.glances.flat());
  }

  /** The song's time: that of the frame on the stage, so that the words move with the film and not over it. */
  private now(slot: Slot): number {
    const v = this.o.video, on = slot.time + (v.paused ? 0 : ((performance.now() - slot.at) / 1000) * v.playbackRate);
    if (this.film && (v.paused || performance.now() - slot.at < 140) && Math.abs(on - v.currentTime) < 0.25) return slot.time - this.offset;
    // A still picture has hardly any frames of its own: a film's are counted for it.
    const t = Math.abs(on - v.currentTime) < 0.25 && performance.now() - slot.at < 2000 ? on : v.currentTime;
    return Math.floor(t * 24) / 24 - this.offset;
  }

  // ---- the words ------------------------------------------------------------------------
  private build(card: Card): Scene {
    const { H } = this, kit = this.kit, rnd = seeded(this.o.song.id + card.id), gl = this.g.gl;
    const cap = (text: string, voice: VoiceName) => (/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]/u.test(text) ? measure('H', voice).up * (VOICES[voice].letters === 'lower' ? 0.86 : 1) : measure(text, voice).up);
    const make = (text: string, voice: VoiceName, tall: number, at: number, o: Partial<Word>): Word => {
      const m = measure(written(text, voice), voice), e = 1 / Math.max(0.2, cap(m.text, voice));
      return { m, e, type: null, glyphs: m.letters.map(() => ({ sx: 0, sy: 0, sw: 0, sh: 0, pad: 0, em: tall * e })), at, small: false, key: false, quiet: false, luck: rnd(), ...o };
    };
    const one = card.words.length === 1, most = (card.loud ? kit.tall : kit.mid) * H;
    const words = card.words.map((w) => {
      const lightly = w.light && !one, key = w.key && !one, voice = lightly ? kit.light : w.key ? kit.key : kit.voice, rel = lightly ? kit.lightSize : key ? kit.keySize : 1;
      const x = make(w.text, voice, Math.min(most * rel * 0.8, H * 0.42), w.start - LEAD, { key: w.key, quiet: lightly });
      const k = x.e, m = x.m;
      x.type = { left: m.left * k, right: m.right * k, up: m.up * k, down: m.down * k, n: Math.max(1, [...m.text].length), light: w.light, key, rel, space: VOICES[voice].space * k };
      return x;
    });
    const small = card.under.map((u) => make(u.text, 'small', H * 0.027, u.at - LEAD, { small: true, quiet: true }));
    // Every letter once, on one sheet.
    let sheetW = 0, sheetH = 0;
    for (let shrink = 1; ; shrink *= 0.75) {
      const SW = Math.min(4096, Math.max(1024, this.W)); let x = 0, y = 0, row = 0;
      for (const w of [...words, ...small]) w.m.letters.forEach((l, i) => {
        const g = w.glyphs[i]; g.em *= shrink === 1 ? 1 : 0.75; g.pad = 9;
        g.sw = Math.ceil((l.right - l.left) * g.em + g.pad * 2); g.sh = Math.ceil((l.up + l.down) * g.em + g.pad * 2);
        if (x + g.sw > SW) { x = 0; y += row; row = 0; }
        g.sx = x; g.sy = y; x += g.sw; row = Math.max(row, g.sh);
      });
      sheetW = SW; sheetH = Math.max(1, y + row);
      if (sheetH <= 3072 || shrink < 0.2) break;
    }
    const paper = new OffscreenCanvas(sheetW, sheetH), c = paper.getContext('2d')!;
    c.fillStyle = '#000'; c.fillRect(0, 0, sheetW, sheetH); c.fillStyle = '#fff';
    for (const w of [...words, ...small]) w.m.letters.forEach((l, i) => { const g = w.glyphs[i]; setFont(c, VOICES[w.m.voice], g.em); c.save(); c.beginPath(); c.rect(g.sx, g.sy, g.sw, g.sh); c.clip(); c.fillText(l.text, g.sx + g.pad - l.left * g.em, g.sy + g.pad + l.up * g.em); c.restore(); });
    const sheet = this.g.texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, paper);
    gl.generateMipmap(gl.TEXTURE_2D);
    const bone: Ink = { main: [1, 1, 1], quiet: [1, 1, 1], dark: false, paint: 'bone' };
    const key = card.words.find((w) => w.key) ?? card.words[0];
    return { card, kit, how: this.calm ? 'develop' : card.loud ? kit.hit : kit.enter, words, small, sheet, sheetW, sheetH, set: null, smallPuts: [], box: { x: 0, y: 0, w: 0, h: 0 }, ink: bone, shot: 0, undo: STILL, depth: 0, behind: false, bad: 0, dip: 0, laid: -10, moves: 0, hard: 0, inkWas: null, turned: 0, ended: Infinity, stood: 0, stepped: false, flipped: -10, seen: false, hitAt: key.start - LEAD, hit: false };
  }

  /** Stage box to picture box, both 0..1, y down. */
  private inPicture = (x: number, y: number, w: number, h: number): [number, number, number, number] => {
    const c = this.crop();
    return [c[0] + (x / this.W) * c[2], c[1] + (y / this.H) * c[3], (w / this.W) * c[2], (h / this.H) * c[3]];
  };
  private look_(): Shot { const e = this.eyes; return { person: e.person, faces: e.found, heads: e.guessed, usual: e.usual, busy: (...b) => e.busy(...b), toPicture: this.inPicture }; }

  private wants(s: Scene): Want {
    const { H, eyes } = this, { card, kit } = s, frame = this.frame('words'), scale = Math.min(1, (frame.w / frame.h) / 1.5), title = card.line < 0;
    return {
      W: this.W, H, frame, words: s.words.map((w) => w.type!), tall: (card.loud ? kit.tall : kit.mid) * H * (0.4 + 0.6 * scale), least: H * (card.loud ? 0.07 : 0.055) * scale,
      lead: kit.lead, hang: kit.hang, step: kit.step, loud: card.loud, known: card.repeats >= 4 && card.loud,
      mayHide: this.film && !!this.matte?.ready && this.tier < 2 && !eyes.missed && (eyes.sure > 0.25 || eyes.people < 0.01),
      beneath: s.small.length ? H * (0.075 + 0.045 * Math.min(1, Math.floor(card.under.reduce((n, u) => n + u.text.length, 0) / 38))) : 0,
      before: this.lastSet && this.lastSet.shot === this.shot ? this.lastSet : null, whim: seeded(this.o.song.id + card.line)(),
      alone: !this.film, beside: title && this.o.song.picture === 'still',
    };
  }

  /** Sets a card into the shot that is on now. */
  private place(s: Scene, slot: Slot, again = false) {
    const t0 = performance.now(), want = this.wants(s), set = compose(this.look_(), want);
    s.set = set; s.behind = set.behind; s.depth = set.behind ? 1 : 0; s.shot = slot.shot; s.undo = back(slot.cam); s.bad = 0; s.laid = this.last; if (again) s.moves++;
    const boxes = set.puts.map((p, i) => inkOf(want.words[i], p)), x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    s.box = { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
    s.stood = onBody(this.look_(), boxes); s.stepped = false;
    this.lastSet = { x: x + s.box.w / 2, y: y + s.box.h / 2, shot: slot.shot };
    this.placeSmall(s, want);
    this.paint(s);
    this.stats.compose += (performance.now() - t0 - this.stats.compose) * 0.3;
  }
  /** The other writing, beneath the words it belongs to. */
  private placeSmall(s: Scene, want: Want) {
    const { H } = this, k = H * 0.0255, f = want.frame, parts = s.set!.parts;
    s.smallPuts = [];
    let from = 0;
    parts.forEach((part, pi) => {
      const until = pi < parts.length - 1 ? s.words[part.to].at - 0.02 : Infinity;
      let to = from; while (to < s.small.length && (s.small[to].at < until)) to++;
      const mine = s.small.slice(from, to), wide = Math.max(part.w, f.w * (parts.length > 1 ? 0.2 : 0.34)), rows: { i: number; x: number }[][] = [[]], widths: number[] = [0];
      let x = 0;
      mine.forEach((w, i) => {
        const e = w.e * k, a = (w.m.right - w.m.left) * e, gap = VOICES.small.space * e;
        if (x && x + gap + a > wide) { rows.push([]); widths.push(0); x = 0; }
        if (x) x += gap; rows[rows.length - 1].push({ i: from + i, x: x - w.m.left * e }); x += a; widths[widths.length - 1] = x;
      });
      const top = part.y + part.h + H * 0.03 + k;
      // Two rows, one after the other: above them it is close to the first from the start.
      const ys = s.set!.puts.slice(pi ? parts[pi - 1].to : 0, part.to).map((p) => p.y), deep = Math.max(...ys) - Math.min(...ys) > k * 2;
      rows.forEach((r, ri) => {
        const free = part.w - widths[ri], within = (x: number) => clamp(x, f.x + f.w * 0.03, f.x + f.w * 0.97 - widths[ri]), below = top + ri * k * 1.75, above = part.y - H * 0.024;
        // Where nobody is: beneath the words, or above them where that is free and beneath is not.
        const own = part.align === 'left' ? 0 : part.align === 'right' ? 1 : 0.5, spots = [own, 0, 1, 0.5].flatMap((a, i) => [{ a, y: below, i: i + (deep ? 3 : 0) }, ...(rows.length === 1 && above - k > f.y + f.h * 0.02 ? [{ a, y: above, i: i + (deep ? 0 : 3) }] : [])]).map(({ a, y, i }) => { const x = within(part.x + free * a), b = { x, y: y - k, w: widths[ri], h: k * 1.3 }; return { x, y, bad: this.film ? this.eyes.over(this.eyes.person, ...this.inPicture(b.x, b.y, b.w, b.h)) + onFace(this.look_(), [b], 0.1) * 6 + i * 0.12 : i }; }), spot = spots.reduce((a, b) => (b.bad < a.bad ? b : a)); for (const w of r) s.smallPuts[w.i] = { x: spot.x + w.x, y: spot.y, k };
      });
      from = to;
    });
  }
  private paint(s: Scene, slot?: Slot) {
    if (!this.film) { s.ink = mix({ light: 0.22, colour: [0.2, 0.2, 0.2], busy: 0, palette: [] }, 'bone', false, null); this.lastInk = s.ink; return; }
    const ink = steady(s.ink, mix(this.under(s, slot), s.kit.paint, s.kit.duo, this.lastInk), this.last - s.flipped);
    if (ink.dark !== s.ink.dark && s.seen) s.flipped = this.last;
    s.ink = this.lastInk = ink; s.seen = true;
  }
  /** What a card stands on. */
  private under(s: Scene, slot?: Slot): Under {
    const cx = s.box.x + s.box.w / 2, cy = s.box.y + s.box.h / 2, [ox, oy] = slot ? this.carry(s, slot)(cx, cy) : [cx, cy], mx = ox - cx, my = oy - cy;
    const at = this.inPicture(s.box.x + mx, s.box.y + my, s.box.w, s.box.h), e = this.eyes;
    // Behind somebody, what is bright there may be them.
    const peak = s.behind || !s.set ? 0 : Math.max(...s.set.puts.map((p, i) => { const b = inkOf(s.words[i].type!, p); return e.over(e.light, ...this.inPicture(b.x + mx, b.y + my, b.w, b.h)); }));
    return { light: e.over(e.light, ...at), peak, colour: e.colour(...at), busy: e.busy(...at), palette: e.palette() };
  }

  /** The card is up: what may still happen to it. On a cut it is set anew where it would hide a face or be hidden; within a shot, only for good reason. */
  private keep(s: Scene, slot: Slot, t: number, dt: number, cut: boolean) {
    // The eyes see a frame or two ahead of the stage: what they know of the next shot must wait for its cut.
    if (slot.shot !== this.shot || this.eyes.flashing) return;
    const want = this.wants(s), view = this.look_(), left = s.card.out - t;
    if (slot.shot !== s.shot) { s.shot = slot.shot; s.undo = STILL; }
    if (this.film) {
      const at = this.carry(s, slot), puts = s.set!.puts.map((p) => { const [x, y] = at(p.x, p.y); return { x, y, k: p.k }; });
      const j = judge(view, want, puts, { front: !s.behind }), boxes = puts.map((p, i) => inkOf(want.words[i], p)), face = onFace(view, boxes), head = onHead(view, boxes), foot = s.set!.how === 'foot';
      this.stats.face = Math.round((s.behind ? 0 : face) * 100);
      const body = onBody(view, boxes);
      // After a cut they stand on whoever is there now by chance, not by choice.
      if (cut) { s.stood = Math.min(body, 0.08); s.stepped = false; }
      // Somebody has walked into words that stood free: the words let them by in front.
      if (!s.behind && want.mayHide && !foot && (face > 0.02 || head > 0.15 || (!s.stepped && body > s.stood + 0.05)) && judge(view, want, puts).behind) { s.behind = true; s.bad = 0; }
      // In a new shot it is set anew for less than it is within one, and there with less patience once than twice.
      const fresh = cut || (this.last - this.cutShown < 0.2 && settled(this.last, s.laid));
      const st: Standing = { behind: s.behind, mayHide: want.mayHide, lost: j.lost, worst: j.worst, face, bare: onBare(view, boxes), head, body, stood: s.stood, near: onFace(view, boxes, 0.6) > 0.01 };
      const bad = amiss(st, fresh) || (cut && !s.behind && !foot && head > 0.15) || (cut && s.set!.how === 'flank' && loose(view, boxes, s.set!.parts[0].to));
      s.bad = bad ? s.bad + dt : Math.max(0, s.bad - dt * 2);
      if (bad && fresh && left > 0.2) this.place(s, slot, true);
      else if (bad && !fresh) {
        const does = remedy(st, s.bad, s.moves, left, s.stepped);
        if (does === 'front') { s.behind = false; s.stepped = true; s.stood = body; s.bad = 0; }
        else if (does === 'move' && !s.dip) s.dip = this.last;
      }
      // The camera may turn from a bright sky to a dark street, and leave dark letters on it.
      const on = this.under(s, slot), lost = !reads(s.ink, on);
      s.hard = lost ? s.hard + dt : 0;
      // Dark letters when the lights go out are gone altogether, and turn at once.
      if (lost && (cut || (s.ink.dark && on.light < 0.36 ? s.hard > 0.06 && left > 0.1 : s.hard > (s.ink.dark ? 0.45 : 0.2) && left > 0.35))) {
        const was = s.ink, last = this.lastInk, flipped = s.flipped; this.paint(s, slot);
        // From light to dark only for a change that lasts: a lamp that flashes is over before the letters have turned.
        if (!cut && s.ink.dark && !was.dark && s.hard < 0.6) { s.ink = was; this.lastInk = last; s.flipped = flipped; }
        else { if (s.ink !== was && !cut) { s.inkWas = was; s.turned = this.last; } s.hard = 0; }
      }
      // Once for each time they go out: laid anew with every frame of it, they would flicker from place to place.
      if (s.dip && this.last - s.dip > 0.1 && s.bad && s.laid < s.dip) this.place(s, slot, true);
      if (s.dip && this.last - s.dip > 0.26) s.dip = 0;
    }
    s.depth += clamp((s.behind ? 1 : 0) - s.depth, -dt / 0.15, dt / 0.15);
  }

  /** Moves a point as the camera has moved the scene since the card was set, but never quite out of the picture. */
  private carry(s: Scene, slot: Slot, part = 1): (x: number, y: number) => [number, number] {
    const b = s.box, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (!this.film || this.calm || slot.shot !== s.shot) return (x, y) => [x, y];
    const f = this.frame(false), P = f.h, X = f.x + f.w / 2, Y = f.y + f.h / 2, m = chain(s.undo, part === 1 ? slot.cam : chain(slot.cam, { x: -slot.step.x * (1 - part), y: -slot.step.y * (1 - part), s: 1, r: 0 }));
    const [u, v] = apply(m, (cx - X) / P, (cy - Y) / P), dx = u * P + X - cx, dy = v * P + Y - cy, bare = this.frame('words');
    // No nearer to the camera than it still fits, and never out over the edge of the picture; it grows a little while it stands, too.
    const z = Math.min(Math.exp(0.42 * Math.tanh(Math.log(m.s) / 0.42)), Math.max(1, (bare.w * 0.94) / b.w)), r = 0.16 * Math.tanh(m.r / 0.16), c = Math.cos(r) * z, n = Math.sin(r) * z;
    const w = (b.w / 2) * z * 1.04 + this.W * 0.01, h = (b.h / 2) * z * 1.04;
    // Easy at first, then ever stiffer towards the edge; what grows beside the edge is pushed in by it.
    const held = (d: number, less: number, more: number) => { const room = Math.max(this.H * 0.012, d > 0 ? more : less); return less + more < 0 ? (more - less) / 2 : Math.max(-less, Math.min(more, room * Math.tanh(d / room))); };
    const hx = held(dx, cx - w - bare.x, bare.x + bare.w - cx - w), hy = held(dy, cy - h - bare.y, bare.y + bare.h - cy - h);
    return (x, y) => [cx + hx + c * (x - cx) - n * (y - cy), cy + hy + n * (x - cx) + c * (y - cy)];
  }

  private drawScene(s: Scene, slot: Slot, t: number, layer: 'back' | 'front') {
    const g = this.g, { W, H } = this, { card, kit } = s, set = s.set!;
    const share = layer === 'back' ? (s.depth > 0.004 ? 1 : 0) : 1 - s.depth;
    const since = this.last - s.dip, dip = !s.dip ? 1 : since < 0.1 ? 1 - since / 0.1 : clamp((since - 0.1) / 0.14);
    const beat = this.calm || !card.loud ? 1 : 1 + this.ears.pulse * 0.012, grow = (when: number) => (this.calm ? 1 : drift(when - card.in, card.loud)) * beat;
    const cx = s.box.x + s.box.w / 2, cy = s.box.y + s.box.h / 2, now = this.carry(s, slot), was = this.carry(s, slot, 0.5);
    const [ox, oy] = now(cx, cy), [px, py] = now(cx + 100, cy), turn = Math.atan2(py - oy, px - ox), size = Math.hypot(px - ox, py - oy) / 100;
    const way = cx < W * 0.5 ? -1 : 1, out = card.out;
    this.count = 0;
    const put = (w: Word, p: Put, i: number, color: RGB, alpha: number, shadow = false) => {
      // A word that joins others in their row comes from the open side, not across them.
      let side = way;
      if (!w.small) for (let k = i - 1; k >= 0; k--) if (Math.abs(set.puts[k].y - p.y) < H * 0.02) { side = set.puts[k].x < p.x ? 1 : -1; break; }
      const e = w.e * p.k, mid = p.x + ((w.m.left + w.m.right) / 2) * e, tall = (w.m.up * e) / H, luck = w.luck;
      if (t < w.at) return;
      w.m.letters.forEach((l, j) => {
        if (this.count >= MANY) return;
        const gx = p.x + (l.pen + (l.left + l.right) / 2) * e, gy = p.y + ((l.down - l.up) / 2) * e, part: Place = { j, n: w.m.letters.length, dx: (gx - mid) / H, tall, way, luck };
        const how: Enter = w.small || this.calm ? 'develop' : s.how;
        const at = (when: number, place: typeof now): Pose & { X: number; Y: number; Z: number } => {
          const a = w.small ? { ...REST, a: clamp((when - w.at) / 0.18) } : this.calm ? { ...REST, a: clamp((when - w.at) / 0.25) } : enter(how, side === way ? part : { ...part, way: side }, when - w.at), b = leave(how, card.rest, part, when - out), z = grow(when);
          const x = cx + (gx - cx) * z + (a.x + b.x) * H, y = cy + (gy - cy) * z + (a.y + b.y) * H, [X, Y] = place(x, y);
          return { x: 0, y: 0, z: a.z * b.z, r: a.r + b.r, a: a.a * b.a, blur: Math.max(a.blur, b.blur), heat: a.heat + b.heat, sunk: a.sunk + b.sunk, X, Y, Z: a.z * b.z * z };
        };
        const A = at(t, now);
        const al = A.a * alpha;
        if (al < 0.004 || Math.abs(A.sunk) >= 0.995) return;
        // Half a film frame of shutter: what moves fast is drawn along its way, and so is what the camera sweeps past.
        const B = t - SHUTTER > w.at ? at(t - SHUTTER, was) : A;
        const G = w.glyphs[j], k = e / G.em, hw = (G.sw / 2) * k, hh = (G.sh / 2) * k, Z = A.Z * size, r = turn + A.r, c = Math.cos(r), n = Math.sin(r);
        const vx = A.X - B.X, vy = A.Y - B.Y, lx = (c * vx + n * vy) / (hw * Z), ly = (-n * vx + c * vy) / (hh * Z);
        const N = this.numbers, q = this.count++ * 24, y0 = G.pad / G.sh;
        N[q] = A.X; N[q + 1] = A.Y; N[q + 2] = hw; N[q + 3] = hh;
        N[q + 4] = G.sx / s.sheetW; N[q + 5] = G.sy / s.sheetH; N[q + 6] = G.sw / s.sheetW; N[q + 7] = G.sh / s.sheetH;
        N[q + 8] = Z; N[q + 9] = c; N[q + 10] = n; N[q + 11] = al;
        N[q + 12] = color[0]; N[q + 13] = color[1]; N[q + 14] = color[2]; N[q + 15] = s.ink.dark ? 0 : A.heat;
        N[q + 16] = lx; N[q + 17] = ly; N[q + 18] = A.Z / B.Z; N[q + 19] = A.blur * H + (shadow ? H * 0.006 : 0);
        // Letters of a word sink behind one line, whatever their own height.
        N[q + 20] = A.sunk; N[q + 21] = y0; N[q + 22] = 1 - y0; N[q + 23] = 1 / k;
      });
    };
    // From one ink to another, not at a stroke.
    const q = s.inkWas ? clamp((this.last - s.turned) / 0.28) : 1, tone = (k: 'main' | 'quiet'): RGB => (q < 1 && s.inkWas ? (s.inkWas[k].map((c, i) => c + (s.ink[k][i] - c) * q) as RGB) : s.ink[k]), main = tone('main'), quiet = tone('quiet');
    if (share > 0.004) s.words.forEach((w, i) => put(w, set.puts[i], i, w.quiet || (kit.duo && !w.key) ? quiet : main, share * dip));
    // The other writing stands where its words stand: whoever hides them hides it, and it is never seen without them.
    if (share > 0.004) {
      const veil: RGB = s.ink.dark ? [1, 1, 1] : [0, 0, 0];
      s.small.forEach((w, i) => { if (s.smallPuts[i]) { put(w, s.smallPuts[i], i, veil, 0.34 * share * dip, true); } });
      s.small.forEach((w, i) => { if (s.smallPuts[i]) put(w, s.smallPuts[i], i, quiet, 0.96 * share * dip); });
    }
    if (this.count) g.use('word').t('sheet', 0, s.sheet).f('stage', W, H).drawMany(this.numbers, this.count);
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
    const g = this.g, gl = g.gl, film = this.film;
    const slot = this.ring[this.shown];
    const t = this.now(slot);
    if (!this.o.video.paused) this.stats.late += (this.o.video.currentTime - slot.time - this.stats.late) * 0.05;

    // Which cards are on, and soon: songs have a few hundred, a search isn't worth it.
    const goes = (c: Card) => c.out + (this.calm ? 0.2 : leaving(this.calm ? 'develop' : c.loud ? this.kit.hit : this.kit.enter, c.rest));
    const soon = this.deck.filter((c) => t > c.in - 2.2 && t < goes(c));
    for (const [k, s] of this.scenes) if (!soon.includes(s.card)) { gl.deleteTexture(s.sheet); this.scenes.delete(k); }
    let built = false;
    for (const c of soon) if (!this.scenes.has(c.id) && (!built || t >= c.in)) { this.scenes.set(c.id, this.build(c)); built = true; }
    const freshCut = this.cutFrame > this.seenCut && this.shownFrame >= this.cutFrame;
    if (freshCut) { this.seenCut = this.cutFrame; this.cutShown = now; }
    for (const s of this.scenes.values()) {
      // All but over when the film cuts: it ends on the cut, as an editor would have it, and is not carried into the next shot.
      if (freshCut && film && s.set && s.card.out - t < 0.3 && t > s.words[s.words.length - 1].at + 0.12) s.ended = t;
      if (t < s.ended - 0.05) s.ended = Infinity;
    }
    const live = [...this.scenes.values()].filter((s) => t >= s.card.in && t < s.ended);
    const spans = live.filter((s) => s.set).map((s) => { const [x, , w] = this.inPicture(s.box.x, 0, s.box.w, 0); return [x, x + w]; });
    this.reach = spans.length ? [clamp(Math.min(...spans.map((b) => b[0]))), clamp(Math.max(...spans.map((b) => b[1])))] : null;
    let depth = 0;
    for (const s of live) {
      if (!s.set) { if ((slot.shot === this.shot && !this.eyes.flashing) || t > s.card.in + 0.2) this.place(s, slot); else continue; } else this.keep(s, slot, t, dt, freshCut);
      depth = Math.max(depth, s.depth);
      if (!s.hit && t >= s.hitAt) { s.hit = true; if (s.card.loud && this.o.look !== 'cinema' && !this.calm && t - s.hitAt < 0.2) { this.kick = 1; this.kickWay = -this.kickWay; } }
    }
    const lead = live.filter((s) => s.set && t < s.card.out).pop() ?? live.filter((s) => s.set).pop() ?? null, on = !!lead && t < lead.card.out;
    const lerp = (a: number, b: number, s: number) => a + (b - a) * Math.min(1, dt / s);
    this.expose = lerp(this.expose, film ? 1 : on ? 0.72 : 0.97, 0.45);
    if (lead) {
      const { ink } = lead, cinema = this.o.look === 'cinema', f = this.eyes, seen = slot.shot === this.shot && !f.flashing, at = this.inPicture(lead.box.x, lead.box.y, lead.box.w, lead.box.h);
      if (seen) this.lightHere = lerp(this.lightHere, film ? f.over(f.light, ...at) : 0.25, freshCut ? 0.001 : 0.3);
      const to = ink.dark ? { lit: 0.25, skin: 0.25, air: 0.05, shine: 0 } : ink.paint === 'glow' ? { lit: 0.12, skin: 0.12, air: 0, shine: cinema ? 0.55 : 0.85 } : ink.paint === 'tint' ? { lit: 0.45, skin: 0.22, air: 0.05, shine: 0.2 } : { lit: 0.35, skin: 0.16, air: 0.05, shine: 0.1 };
      this.stuff = to; this.dark = lerp(this.dark, ink.dark ? 1 : 0, lead.turned ? 0.08 : 0.001);
      if (seen || !on) this.dim = lerp(this.dim, !on ? 0 : !film ? 0.14 : ink.dark ? 0.25 : Math.max(ink.paint === 'glow' ? 0.4 : 0, dimmed(ink, this.under(lead, slot))) * (cinema ? 0.9 : 1), freshCut ? 0.001 : on ? 0.16 : 0.45);
    } else this.dim = lerp(this.dim, 0, freshCut ? 0.001 : 0.3);
    this.lift = lerp(this.lift, depth > 0.5 ? 1 : 0, freshCut ? 0.001 : 0.16);
    this.kick *= Math.exp(-dt / 0.085);
    this.field = lerp(this.field, film ? 0 : 1, 0.6);

    gl.disable(gl.BLEND);
    const crop = this.crop();
    const maskCrop: [number, number, number, number] = [crop[0], 1 - crop[1], crop[2], -crop[3]];
    this.blurChain(slot.tex, this.vw, this.vh, this.t.chain, this.t.up, 0.0, this.field > 0.5 ? this.stillCrop() : crop);
    const outline = slot.hasMask ? slot.mask : this.outlineOf === slot.shot ? this.outline : null;
    if (depth + this.lift > 0.004 && outline) {
      const cur = this.t.matte[this.flip], prev = this.t.matte[1 - this.flip];
      const to = g.to(cur).use('matte'); (slot.shot === this.shot ? this.eyes.whole() : [0, 1, 2, 3].map(() => [0, 0, 0, 0])).forEach((f, i) => to.f(`face[${i}]`, ...f));
      to.t('mask', 0, outline).t('vid', 1, slot.tex).t('prev', 2, prev.tex).f('px', 1 / 256, 1 / 144).f('carry', now - this.eyes.cutAt < 0.12 || now - this.outlined > 0.1 ? 0 : 0.25).f('crop', ...crop).draw();
      this.flip = 1 - this.flip; this.outlined = now;
    }
    // Words.
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const [layer, target] of [['back', this.t.back], ['front', this.t.front]] as const) {
      g.to(target); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      for (const s of live) if (s.set) this.drawScene(s, slot, t, layer);
    }
    // The letters' light and shade come from both layers together.
    g.to(this.t.words[0]); gl.clear(gl.COLOR_BUFFER_BIT);
    for (const src of [this.t.back, this.t.front]) g.use('down').t('s', 0, src.tex).f('px', 1 / src.w, 1 / src.h).f('crop', 0, 0, 1, 1).draw();
    gl.disable(gl.BLEND);
    this.blurChain(this.t.words[0].tex, this.t.words[0].w, this.t.words[0].h, this.t.words.slice(1), this.t.wordsUp.slice(1), 0.25);

    const cover = this.coverCard(t, dt);
    const lights = this.eyes.light.data, mean = lights.reduce((a, b) => a + b, 0) / lights.length;
    this.gain += (clamp(0.42 / Math.max(0.08, mean), 0.8, 2.8) - this.gain) * Math.min(1, dt / 1);
    const f = this.frame(), px1080 = this.H / 1080, blown = Math.max(0, (this.frame(false).h / Math.max(1, this.vh)) * 0.6 - 0.35), beat = this.calm ? 0 : this.ears.pulse, { lit, skin, air, shine } = this.stuff;
    g.to(this.t.scene).use('scene').t('vid', 0, slot.tex).t('near', 1, this.t.up[1].tex).t('far', 2, this.t.up[4].tex).t('matte', 3, this.t.matte[1 - this.flip].tex).t('rough', 4, outline ?? slot.mask).t('back', 5, this.t.back.tex).t('front', 6, this.t.front.tex).t('glow', 7, this.t.wordsUp[3].tex).t('shade', 8, this.t.wordsUp[4].tex)
      .f('crop', ...crop).f('maskCrop', ...maskCrop).f('expose', this.expose).f('dim', this.dim).f('dark', this.dark).f('depth', outline ? depth : 0).f('lift', outline && this.lift > 0.004 ? this.lift : 0).f('field', this.field).f('time', (now % 3600) + this.weather).f('aspect', this.W / this.H).f('accent', ...this.eyes.hue).f('pulse', this.ears.pulse).f('level', this.ears.level)
      .f('px', 1 / this.W, 1 / this.H).f('softness', film ? blown + 0.75 * px1080 : 0, film ? blown + 0.3 * px1080 : 0).f('light', this.lightHere).f('lit', film ? lit : 0).f('skin', film ? skin : 0).f('air', film ? air : 0).f('shine', shine * (1 + beat * 0.5)).f('frame', this.shownFrame % 997)
      .f('pic', f.x / this.W, 1 - (f.y + f.h) / this.H, f.w / this.W, f.h / this.H).f('cover', ...cover.box).f('coverCrop', ...cover.crop).f('coverOn', cover.on).f('gain', this.gain).draw();
    this.blurChain(this.t.scene.tex, this.W, this.H, this.t.bloom, this.t.bloomUp, 0.35);
    const fade = this.leaving ? 1 - clamp((performance.now() - this.leaving) / 300) : clamp((performance.now() - this.born) / 900);
    g.to(null, this.W, this.H).use('finish').t('scene', 0, this.t.scene.tex).t('bloom', 1, this.t.bloomUp[0].tex).t('raw', 2, slot.tex).f('crop', ...crop).f('time', now % 97).f('res', this.W, this.H).f('pulse', this.ears.pulse).f('grain', 1).f('own', this.field).f('fade', fade)
      .f('punch', 0.03 * this.kick, 0.0035 * this.kick * this.kickWay, 0.002 * this.kick).f('frame', f.x / this.W, 1 - (f.y + f.h) / this.H, f.w / this.W, f.h / this.H).draw();

    const cost = performance.now() - t0;
    this.stats.frame += (cost - this.stats.frame) * 0.05;
    this.stats.matte = this.matte?.took ?? 0; this.stats.faces = this.faces?.ready ? this.faces.took : -1; this.stats.depth = depth; this.stats.tier = this.tier; this.stats.res = `${this.W}x${this.H}`;
    this.stats.scenes = live.filter((s) => s.set).map((s) => `${s.card.id}:${s.card.loud ? 'loud' : 'spoken'}:${s.set!.how}x${Math.round(s.set!.size)}@${Math.round(s.box.x)},${Math.round(s.box.y)}:${s.behind ? 'b' : 'f'}:${s.ink.dark ? 'ink' : s.ink.paint}:${this.stats.face}:${s.how}:${s.card.words.map((w) => w.text).join('_')}`).join(' ');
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
    const L = this.deck.filter((c) => c.line >= 0);
    let show = this.o.song.picture === 'still';
    if (show) {
      const i = L.findIndex((c) => c.in > t);
      const next = i < 0 ? Infinity : L[i].in, before = i < 0 ? L[L.length - 1] : L[i - 1];
      const free = before ? before.out + 0.3 : -1;
      show = t > free && t < next - 1 && next - 1 - Math.max(free, 0) > 2.6;
    }
    this.sleeve += clamp((show ? 1 : 0) - this.sleeve, -dt / 0.7, dt / 1.1);
    const k = this.sleeve * this.sleeve * (3 - 2 * this.sleeve);
    const opening = this.deck[0]?.line === -1 && t < (L[0]?.in ?? 0);
    const h = 0.58 * (0.94 + 0.06 * k) * (1 + 0.004 * this.ears.pulse), w = (h * this.H) / this.W;
    // Beside the title while there is one, else in the middle.
    const x = opening ? 0.5 - w - 0.035 : 0.5 - w / 2;
    return { box: [x, 0.5 - h / 2, w, h], crop: this.stillCrop(), on: k };
  }
  get quiet() { return this.eyes.quiet; }
  get moving() { return this.eyes.moving; }
  /** For the test bench. */
  peek() { const c = this.cam; return { ...this.stats, t: this.shown < 0 ? 0 : this.now(this.ring[this.shown]), kit: `${this.kit.name} ${this.kit.paint}${this.kit.duo ? ' duo' : ''}`, cards: this.deck.length, cam: [c.x, c.y, c.s, c.r].map((x) => +x.toFixed(3)), people: this.eyes.people, sure: this.eyes.sure, bars: this.eyes.bars, hue: this.eyes.hue.map((x) => +x.toFixed(2)), quiet: +this.eyes.quiet.toFixed(1), moving: +this.eyes.moving.toFixed(1), pulse: this.ears.pulse, level: this.ears.level }; }
}
export type { VoiceName };
