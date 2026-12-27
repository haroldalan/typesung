// Draws the lyric video over the film: the picture, the words set into it, and the people in front of them.
import { onItsSide, upright } from './lying';
import { GL, type Target } from './gl';
import { DOWN, FINISH, FULL, MATTE, SCENE, UP, WORD_FS, WORD_VS } from './shaders';
import { Ears } from './ears';
import { Eyes, type Face } from './eyes';
import { Looker } from './matte';
import { cards, LEAD, moment, parted, type Card } from './cards';
import { drift, enter, leave, leaving, REST, type Part as Place, type Pose } from './choreo';
import { amiss, compose, inkOf, judge, loose, remedy, onBare, onBody, onFace, onHead, type Put, type Rect, type Setting, type Shot, type Standing, type Type, type Want } from './compose';
import { fit, onCuts, plan, type Fit, type Moment, type Planned, type Work } from './plan';
import { asGrid, BITS, COLOUR, Film, LIGHT, opened, PEOPLE, sight, type Seen } from './record';
import { Scout } from './scout';
import { FLASH } from './flash';
import { direct, nextGreat, roles, seeded, units, type Role } from './director';
import { VOICES, type VoiceName } from './fonts';
import { dimmed, mix, reads, steady, type Ink, type Place as Under, type RGB } from './ink';
import { kitFor, type Enter, type Kit, type Paint } from './kits';
import { strongest } from './colour';
import { cast, type Main } from './mainline';
import { back, carried, chain, Steady, STILL, type Cam } from './track';
import { forgetInk, measure, setFont, wordsOf, written, type Measured } from './typeset';
import { boxed, busyIn, each, grid, lifting, looksAt, nearer, whose, type Box } from './grid';
import type { Line, Look, Song } from './types';

/** A letter on the sheet: where it was drawn, and its ink there. */
interface Glyph { sx: number; sy: number; sw: number; sh: number; pad: number; em: number }
interface Word { m: Measured; /** Em of a letter whose capitals are 1 high. */ e: number; type: Type | null; glyphs: Glyph[]; at: number; small: boolean; key: boolean; quiet: boolean; luck: number }
interface Scene {
  card: Card; kit: Kit; how: Enter;
  words: Word[]; small: Word[]; sheet: WebGLTexture; sheetW: number; sheetH: number;
  set: Setting | null; /** Share of it hidden now. */ lost: number; smallPuts: Put[]; box: Rect;
  ink: Ink; shot: number; /** The camera as it was when the card was set, undone. */ undo: Cam;
  /** Behind the people (1) or in front of them (0), and which of the two it is going to. */
  depth: number; behind: boolean;
  /** Seconds it has stood in the way, or been hidden. */ bad: number; /** When they were laid. */ laid: number; /** The place was chosen from the record of the film. */ planned: boolean; /** The camera, when the card was last seen in its shot. */ cam: Cam;
  /** Seconds it has been hard to read; the ink it had before, and when it changed. */ hard: number; inkWas: Ink | null; turned: number; /** When its letters last went from light to dark or back. */ flipped: number; /** It has an ink of its own. */ seen: boolean;
  /** Song time it was cut short at. */ ended: number;
  /** Share of it that lay on somebody when it was set. */ stood: number; /** Has come to the front of somebody in this shot, and stays there. */ stepped: boolean;
  hitAt: number; hit: boolean;
}
interface Slot { tex: WebGLTexture; id: number; mask: WebGLTexture; hasMask: boolean; fine: boolean; /** Film time, s. */ time: number; at: number; /** Where the camera has gone since the cut; the way words follow it, and their last step on it. */ went: Cam; cam: Cam; step: Cam; shot: number; leg: number }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const RING = 5;
/** Seconds the shutter is open: film's half turn at 24 frames. */
const SHUTTER = 1 / 48;
const MANY = 1200;

export interface StageOptions { host: HTMLElement; video: HTMLVideoElement; song: Song; look: Look; main?: Main; second?: boolean; /** The words keep clear of people, and never stand behind them. */ clear?: boolean; matteUrl: string | null; facesUrl?: string | null; before?: Node | null; /** What was seen of this video the last time. */ record?: Film | null; /** The film can be looked at before its time (src/page/ahead.ts). */ ahead?: boolean; onDead?: (why: string) => void }

export class Stage {
  readonly canvas = document.createElement('canvas');
  /** Seconds added to the lyrics' times (the listener's own nudge). */
  offset = 0;
  /** Which writing of a line is large, and whether the other stands beneath. */
  main: Main; second: boolean;
  private clear: boolean;
  private lines: Line[] = [];
  private deck: Card[] = [];
  /** The cards as the song has them, before they are cut to the film. */
  private uncut: Card[] = [];
  /** What is known of the film, from this watching and those before it, and the places chosen by it. */
  readonly record: Film;
  private plans = new Map<string, Fit>(); private tried = new Set<string>(); private plannedFor = 0; private lastPlan: { x: number; y: number; out: number } | null = null;
  /** Places for a film that cuts quickly and is not known yet: free in all of its last shots, and so likely in the next. */
  private guesses = new Map<string, Fit>();
  /** The card a place is being looked for. */
  private job: { card: Card; work: Work<Planned[] | null>; guess: boolean } | null = null;
  private filmAt = -10; private leg = 0; private flashFrom = 0;
  private kit!: Kit;
  stats = { fps: 0, frame: 0, eyes: 0, late: 0, compose: 0, plan: 0, planned: 0, guessed: 0, matte: 0, faces: 0, face: 0, depth: 0, scenes: '', tier: 0, res: '', film: '' };
  private g: GL;
  private ears: Ears;
  private eyes = new Eyes();
  private matte: Looker<{ mask: ImageBitmap; fine: boolean }> | null = null;
  private faces: Looker<Face[]> | null = null;
  private facesAt = 0;
  /** Watches what comes next, where the film isn't known. */
  private scout: Scout | null = null;
  /** Cards that already begin and end with the film's cuts. */
  private onFilm = new Set<string>();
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
  /** The song's one colour, a hue: the film's strongest, as far as it is known when the first coloured word comes. */
  private accent: number | null = null;
  private parts: Role[] = [];
  /** In a great moment: how much of the picture's colour is gone, and how far it has come towards us, 0..1. */
  private drain = 0; private push = 0;
  private field = 0; private slowFrames = 0; private tier = 0;
  private ro: ResizeObserver;
  private leaving = 0;
  private cutFrame = 0; private seenCut = 0; private cutShown = 0;
  /** Where the camera has gone since the film last cut, and how many shots there have been. */
  private cam: Cam = STILL; private shot = 0;
  private steady = new Steady(); private follows: Cam = STILL;
  private lastSet: { x: number; y: number; shot: number } | null = null; private lastInk: Ink | null = null;
  private numbers = new Float32Array(MANY * 24); private count = 0;

  constructor(private o: StageOptions) {
    this.main = o.main ?? 'original'; this.second = o.second ?? true; this.clear = o.clear ?? false;
    this.record = o.record ?? new Film();
    this.g = new GL(this.canvas);
    const g = this.g;
    g.program('down', FULL, DOWN); g.program('up', FULL, UP); g.program('matte', FULL, MATTE);
    g.program('word', WORD_VS, WORD_FS); g.program('scene', FULL, SCENE); g.program('finish', FULL, FINISH);
    this.ears = new Ears(o.video);
    if (o.matteUrl) this.matte = new Looker(o.matteUrl, (d) => (d.mask ? { mask: d.mask, fine: !!d.fine } : null));
    if (o.facesUrl) this.faces = new Looker(o.facesUrl, (d) => d.faces ?? null);
    if (o.ahead && this.matte && !this.calm) this.scout = new Scout(o.video, this.record, this.matte, this.faces);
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
    this.kit = kitFor(this.o.song, this.o.look); this.accent = null; this.hueOf = -10;
    const loud = direct(song, this.o.look), parts = this.parts = roles(song, loud);
    this.uncut = cards(song.id, this.lines, loud.map((l, i) => l || parts[i].great), this.o.look, parts, song.title);
    this.recut();
  }
  /** The deck anew, its lines beginning and ending with the shots where the film is known; places are chosen as each comes near. */
  private recut() {
    const by = this.plannedFor = this.offset, r = this.record;
    this.plans.clear(); this.guesses.clear(); this.tried.clear(); this.lastPlan = null; this.job = null;
    this.onFilm = new Set(this.uncut.filter((c) => r.covers(c.in + by, c.out + by)).map((c) => c.id));
    this.deck = this.film && r.seen.length ? onCuts(this.uncut, (a, b) => r.between(a + by, b + by).map((c) => c - by), (a, b) => r.covers(a + by, b + by)) : [...this.uncut];
  }
  setLook(look: Look) { this.o.look = look; this.lastInk = null; this.direct(); this.dropScenes('look'); }
  setSong(song: Song) { this.o.song = song; this.direct(); this.dropScenes('song'); }
  setPicture(p: Song['picture']) { this.o.song.picture = p; this.dropScenes('picture'); this.recut(); }
  /** Whether the words may stand behind people, or keep clear of them. */
  setClear(clear: boolean) { if (clear === this.clear) return; this.clear = clear; this.direct(); this.dropScenes('clear'); }
  setMain(main: Main, second: boolean) { if (main === this.main && second === this.second) return; this.main = main; this.second = second; this.direct(); this.dropScenes('main'); }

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
    this.scout?.close(); this.matte?.close(); this.faces?.close();
    this.canvas.remove();
    this.g.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private dropScenes(why: string) { if ([...this.scenes.values()].some((x) => x.set)) this.dropped = `${why} at ${this.o.video.currentTime.toFixed(2)}`; this.lastSet = null; for (const s of this.scenes.values()) this.g.gl.deleteTexture(s.sheet); this.scenes.clear(); }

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
    this.dropScenes('size'); this.recut();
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
  private frame(bare: boolean | 'words' = true, known: { bars: number; sides: number } | null = null): Rect {
    if (!this.film) return { x: 0, y: 0, w: this.W, h: this.H };
    const c = this.crop(), x = (-c[0] / c[2]) * this.W, y = (-c[1] / c[3]) * this.H, w = this.W / c[2], h = this.H / c[3], b = known ? known.bars : bare === 'words' ? Math.max(this.eyes.bars, this.eyes.keepOut) : bare ? this.eyes.bars : 0, s = known ? known.sides : bare ? this.eyes.sides : 0;
    return { x: x + w * s, y: y + h * b, w: w * (1 - 2 * s), h: h * (1 - 2 * b) };
  }

  // ---- the picture ----------------------------------------------------------------------
  /** The last outline there is, and the shot it is from: a frame that got none of its own is shown with it. */
  private outline: WebGLTexture | null = null; private outlineOf = -1; private outlined = 0;
  /** It is the better finder's. */
  private fine = false;
  /** The film has gone elsewhere since the finder was last shown it. */
  private fresh = true;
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
      this.ring = Array.from({ length: RING }, () => ({ tex: this.g.texture(gl.LINEAR), id: 0, mask: this.g.texture(gl.LINEAR), hasMask: false, fine: false, time: 0, at: 0, went: STILL, cam: STILL, step: STILL, shot: 0, leg: 0 }));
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
    const jump = time - this.filmAt, sought = jump < -0.05 || jump > 0.6, lit = this.eyes.flashing;
    this.filmAt = time;
    const cut = this.eyes.frame(v, now, dt);
    if (this.eyes.flashing && !lit) this.flashFrom = time;
    // The listener's jump is no cut of the film's. A light believed only after a while came on at its beginning.
    if (cut && !sought) this.record.cut(lit && time - this.flashFrom >= FLASH ? this.flashFrom : time);
    if (cut || sought) this.leg = this.record.leg();
    // Back to what has been seen: the lines may be cut to it now.
    if (jump < -1 && this.film) { this.dropScenes('back'); this.recut(); }
    this.stats.eyes += (performance.now() - now * 1000 - this.stats.eyes) * 0.05;
    if (cut) { this.cutFrame = slot.id; this.eyes.forget(); this.cam = STILL; this.steady.forget(); this.shot++; } else this.cam = chain(this.cam, this.eyes.camera);
    this.eyes.remember(dt);
    this.lastGrid = now;
    const was = this.follows; this.follows = cut ? STILL : this.steady.step(this.cam, jump);
    slot.went = this.cam; slot.cam = this.follows; slot.step = cut ? STILL : chain(back(was), this.follows); slot.shot = this.shot; slot.leg = this.leg;
    const id = slot.id;
    if (cut || sought) this.fresh = true;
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
    const look = this.matte!.film ? this.whole(v) : this.seen(v, this.matte!, this.looksFor(cut), 'medium');
    void look.then(async (got) => {
      const m = got?.mask;
      if (faces) await faces;
      if (this.dead) { m?.close(); return; }
      if (m && slot.id === id && this.eyes.mask(m, performance.now() / 1000, slot.shot)) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, slot.mask);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m);
        slot.hasMask = true; this.outline = slot.mask; this.outlineOf = slot.shot; slot.fine = this.fine = got!.fine;
        if (slot.shot === this.shot && !this.eyes.flashing && this.record.wants(slot.time)) this.record.add(sight(this.eyes, { t: slot.time, leg: slot.leg, cam: slot.went, bars: Math.max(this.eyes.bars, this.eyes.keepOut), sides: this.eyes.sides }));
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
  /** The frame as the better finder wants it: whole, unsqueezed, and as it is. */
  private whole(v: HTMLVideoElement) {
    const c = new OffscreenCanvas(512, 288), x = c.getContext('2d', { alpha: false })!, box = boxed(this.vw / this.vh), fresh = this.fresh;
    x.imageSmoothingQuality = 'medium'; x.drawImage(v, box[0] * 512, box[1] * 288, box[2] * 512, box[3] * 288); this.fresh = false;
    return this.matte!.find(c.transferToImageBitmap(), undefined, { box, fresh });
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
  /** The words of a card, measured. */
  private letter(card: Card): { words: Word[]; small: Word[] } {
    const { H } = this, kit = this.kit, rnd = seeded(this.o.song.id + card.id);
    const cap = (text: string, voice: VoiceName) => (/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{N}]/u.test(text) ? measure('H', voice).up * (VOICES[voice].letters === 'lower' ? 0.86 : 1) : measure(text, voice).up);
    const make = (text: string, voice: VoiceName, tall: number, at: number, o: Partial<Word>): Word => {
      const m = measure(written(text, voice), voice), e = 1 / Math.max(0.2, cap(m.text, voice));
      return { m, e, type: null, glyphs: m.letters.map(() => ({ sx: 0, sy: 0, sw: 0, sh: 0, pad: 0, em: tall * e })), at, small: false, key: false, quiet: false, luck: rnd(), ...o };
    };
    const one = card.words.length === 1, most = this.tall(card) * H;
    const words = card.words.map((w) => {
      const lightly = w.light && !one, key = w.key && !one, voice = lightly ? kit.light : w.key ? kit.key : kit.voice, rel = lightly ? kit.lightSize : key ? kit.keySize : 1;
      const x = make(w.text, voice, Math.min(most * rel * 0.8, H * 0.42), w.start - LEAD, { key: w.key, quiet: lightly });
      const k = x.e, m = x.m;
      x.type = { left: m.left * k, right: m.right * k, up: m.up * k, down: m.down * k, n: Math.max(1, [...m.text].length), light: w.light, key, rel, space: VOICES[voice].space * k };
      return x;
    });
    const small = card.under.map((u) => make(u.text, 'small', H * 0.027, u.at - LEAD, { small: true, quiet: true }));
    return { words, small };
  }
  /** Tallest capitals of a card, in stage heights: held back until the song opens. */
  private tall(c: Card) { const { kit } = this; return c.great ? kit.tall * 1.3 : (c.loud ? kit.tall : kit.mid) * (c.force < 0.4 ? 0.86 : 1); }
  /** Colour belongs to the refrains and what comes after the last verse: the rest is said in the white of the film. */
  private paintOf(c: Card): Paint { return c.force < 0.6 && !c.great ? 'bone' : this.kit.paint; }
  /** How a card comes: held back at first, however hard the song hits later. */
  private howOf(c: Card): Enter { const { kit } = this, how = c.loud ? kit.hit : kit.enter; return this.calm ? 'develop' : c.force < 0.35 && how === 'punch' ? 'rise' : how; }
  private hueOf = -1;
  private hue(): number | null {
    const l = this.record.seen; if (l.length < this.hueOf + 10) return null; this.hueOf = l.length;
    const every = Math.max(1, Math.floor(l.length / 60)), all: number[] = [];
    for (let i = 0; i < l.length; i += every) all.push(...opened(l[i].colours, BITS.colours));
    const best = strongest(all)[0]; return best && best.much > 0.01 ? best.h : null;
  }
  private build(card: Card): Scene {
    const kit = this.kit, gl = this.g.gl, { words, small } = this.letter(card);
    // Every letter once, on one sheet.
    let sheetW = 0, sheetH = 0;
    for (let shrink = 1; ; shrink *= 0.75) {
      let x = 0, y = 0, row = 0;
      // Where letters join, a whole word is one of them, and may be wider than the stage.
      const by = shrink === 1 ? 1 : 0.75, widest = Math.max(0, ...[...words, ...small].flatMap((w) => w.m.letters.map((l, i) => Math.ceil((l.right - l.left) * w.glyphs[i].em * by) + 20))), SW = Math.min(4096, Math.max(1024, this.W, widest));
      for (const w of [...words, ...small]) w.m.letters.forEach((l, i) => {
        const g = w.glyphs[i]; g.em *= by; g.pad = 9;
        g.sw = Math.ceil((l.right - l.left) * g.em + g.pad * 2); g.sh = Math.ceil((l.up + l.down) * g.em + g.pad * 2);
        if (x + g.sw > SW) { x = 0; y += row; row = 0; }
        g.sx = x; g.sy = y; x += g.sw; row = Math.max(row, g.sh);
      });
      sheetW = SW; sheetH = Math.max(1, y + row);
      if ((sheetH <= 3072 && widest <= SW) || shrink < 0.2) break;
    }
    const paper = new OffscreenCanvas(sheetW, sheetH), c = paper.getContext('2d')!;
    c.fillStyle = '#000'; c.fillRect(0, 0, sheetW, sheetH); c.fillStyle = '#fff';
    for (const w of [...words, ...small]) w.m.letters.forEach((l, i) => { const g = w.glyphs[i]; setFont(c, VOICES[w.m.voice], g.em); c.save(); c.beginPath(); c.rect(g.sx, g.sy, g.sw, g.sh); c.clip(); c.fillText(l.text, g.sx + g.pad - l.left * g.em, g.sy + g.pad + l.up * g.em); c.restore(); });
    const sheet = this.g.texture(gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, paper);
    gl.generateMipmap(gl.TEXTURE_2D);
    const bone: Ink = { main: [1, 1, 1], quiet: [1, 1, 1], dark: false, paint: 'bone' };
    const key = card.words.find((w) => w.key) ?? card.words[0];
    return { card, kit, how: this.howOf(card), words, small, sheet, sheetW, sheetH, set: null, lost: 0, smallPuts: [], box: { x: 0, y: 0, w: 0, h: 0 }, ink: bone, shot: 0, undo: STILL, depth: 0, behind: false, bad: 0, laid: -10, planned: false, cam: STILL, hard: 0, inkWas: null, turned: 0, ended: Infinity, stood: 0, stepped: false, flipped: -10, seen: false, hitAt: key.start - LEAD, hit: false };
  }

  /** Stage box to picture box, both 0..1, y down. */
  private inPicture = (x: number, y: number, w: number, h: number): [number, number, number, number] => {
    const c = this.crop();
    return [c[0] + (x / this.W) * c[2], c[1] + (y / this.H) * c[3], (w / this.W) * c[2], (h / this.H) * c[3]];
  };
  private look_(): Shot { const e = this.eyes; return { person: e.person, faces: e.found, heads: e.guessed, usual: e.usual, busy: (...b) => e.busy(...b), toPicture: this.inPicture }; }

  private wants(s: { card: Card; words: Word[]; small: Word[] }, frame = this.frame('words')): Want {
    const { H, eyes, kit } = this, { card } = s, scale = Math.min(1, (frame.w / frame.h) / 1.5);
    return {
      W: this.W, H, frame, words: s.words.map((w) => w.type!), tall: this.tall(card) * H * (0.4 + 0.6 * scale), least: H * (card.loud ? 0.07 : 0.055) * scale,
      lead: kit.lead, hang: kit.hang, step: kit.step, loud: card.loud, great: card.great, known: card.loud && (card.repeats >= 4 || !!card.named),
      clear: this.clear, mayHide: !this.clear && this.film && !!this.matte?.ready && this.tier < 2 && !eyes.missed && (eyes.sure > 0.25 || eyes.people < 0.01),
      beneath: s.small.length ? H * (0.075 + 0.045 * Math.min(1, Math.floor(card.under.reduce((n, u) => n + u.text.length, 0) / 38))) : 0,
      before: this.lastSet && this.lastSet.shot === this.shot ? this.lastSet : null, whim: seeded(this.o.song.id + card.line)(),
      alone: !this.film,
    };
  }

  /** Sets a card into the shot that is on now: where it was planned, or as well as can be told from this moment. */
  private place(s: Scene, slot: Slot) {
    const t0 = performance.now(), want = this.wants(s), known = this.plans.get(s.card.id), guess = known ? undefined : this.guesses.get(s.card.id)?.set, now = known?.set ?? compose(this.look_(), want);
    // A safe place is worth some of their size, not most of it.
    const calm = !!guess && guess.size > now.size * 0.6 && this.free(guess, want), set = calm ? guess : now; if (calm) this.stats.guessed++;
    s.set = set; s.behind = set.behind; s.depth = set.behind ? 1 : 0; s.shot = slot.shot; s.cam = slot.cam; s.bad = 0; s.laid = this.last; s.planned = !!known;
    // Come to in the middle of it, a planned card is where the camera has taken it by now.
    s.undo = known && slot.time > s.card.in + this.offset + 0.15 ? chain(this.record.moved(s.card.in + this.offset, slot.time), back(slot.cam)) : back(slot.cam);
    const boxes = set.puts.map((p, i) => inkOf(want.words[i], p)), x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    s.box = { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
    s.stood = onBody(this.look_(), boxes); s.stepped = false;
    this.lastSet = { x: x + s.box.w / 2, y: y + s.box.h / 2, shot: slot.shot };
    this.placeSmall(s, want);
    this.paint(s, undefined, known?.under);
    this.stats.compose += (performance.now() - t0 - this.stats.compose) * 0.3;
  }
  /** Nobody is there now. */
  private free(set: Setting, want: Want) { const view = this.look_(), boxes = set.puts.map((p, i) => inkOf(want.words[i], p)); return set.puts.length === want.words.length && onFace(view, boxes) < 0.03 && onHead(view, boxes) < 0.15 && onBody(view, boxes) < 0.25; }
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
  private paint(s: Scene, slot?: Slot, on = this.film ? this.under(s, slot) : undefined) {
    if (!on) { s.ink = mix({ light: 0.22, colour: [0.2, 0.2, 0.2], busy: 0, palette: [] }, 'bone', false, null); this.lastInk = s.ink; return; }
    const ink = steady(s.ink, mix(on, this.paintOf(s.card), s.kit.duo, this.lastInk, this.accent ??= this.paintOf(s.card) === 'bone' ? null : this.hue()), this.last - s.flipped);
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

  /** Chooses the place of the next card nobody has looked at yet, from what is known of the film: one at a time, well before it comes, and a few milliseconds of it with every frame. */
  private ahead(t: number) {
    if (!this.film || this.calm || !this.record.seen.length || !this.matte?.ready || this.tier > 1) return;
    const t0 = performance.now(), by = this.offset, r = this.record, up = (c: Card) => !!this.scenes.get(c.id)?.set;
    if (!this.job) {
      let c = this.deck.find((c) => c.out > t && c.in < t + 8 && !this.tried.has(c.id) && !up(c) && (r.covers(c.in + by, c.out + by) || !this.scout?.expects(c.in + by)));
      if (!c) {
        const near = this.deck.find((c) => c.in > t && c.in < t + 3 && !this.plans.has(c.id) && !this.guesses.has(c.id));
        if (!near || r.between(t + by - 6, t + by).length < 3) return;
        const lately = this.lately(t + by), fits = (card: Card) => this.fits(card, lately);
        this.job = { card: near, guess: true, work: (function* () { const f = yield* fits(near); return f && [{ card: near, fit: f }]; })() };
        return;
      }
      this.tried.add(c.id);
      if (!r.covers(c.in + by, c.out + by)) return;
      // Known only since a moment ago: it begins and ends with the shots now.
      if (!this.onFilm.has(c.id)) { const i = this.deck.indexOf(c); this.onFilm.add(c.id); this.deck[i] = c = onCuts(this.deck.slice(i, i + 2), (a, b) => r.between(a + by, b + by).map((x) => x - by), (a, b) => r.covers(a + by, b + by))[0]; }
      this.job = { guess: false, card: c, work: plan(c, c.great ? [] : r.between(c.in + by, c.out + by).map((x) => x - by), (card) => this.fits(card)) };
    }
    // Too late: it has come, and stands as well as could be told then.
    if (up(this.job.card)) { this.job = null; return; }
    let step = this.job.work.next(); while (!step.done && performance.now() - t0 < 4) step = this.job.work.next();
    this.stats.plan = Math.max(this.stats.plan, performance.now() - t0);
    if (!step.done) return;
    const { card: c, guess } = this.job, got = step.value; this.job = null;
    if (guess && got) { this.guesses.set(c.id, got[0].fit); return; }
    if (!got || !this.deck.includes(c)) return;
    // It has to be large, whole, and seen all the time; else it is a line like the others, and is planned as one.
    if (c.great && (this.room(got[0].fit.set, c) < 0.5 || got[0].fit.bad > 0.15 || (got[0].fit.set.behind && got[0].fit.set.lost > 0.1))) { this.pass(c); this.tried.delete(c.id); return; }
    this.deck.splice(this.deck.indexOf(c), 1, ...got.map((p) => p.card));
    const old = this.scenes.get(c.id); if (old) { this.g.gl.deleteTexture(old.sheet); this.scenes.delete(c.id); }
    for (const { card, fit } of got) {
      this.tried.add(card.id); this.plans.set(card.id, fit); this.stats.planned++;
      const p = fit.set.parts, x = Math.min(...p.map((q) => q.x)), y = Math.min(...p.map((q) => q.y));
      this.lastPlan = { x: (x + Math.max(...p.map((q) => q.x + q.w))) / 2, y: (y + Math.max(...p.map((q) => q.y + q.h))) / 2, out: card.out };
    }
  }
  /** There is no room in this shot for a great moment: a face fills it. It is kept for a later line. */
  private pass(c: Card) {
    const same = (l: number) => (x: Card) => x.line === l, all = [...this.deck, ...this.uncut], L = this.lines;
    all.filter(same(c.line)).forEach((x) => { x.great = false; });
    const others = [...new Set(this.uncut.filter((x) => x.great).map((x) => x.line))], i = nextGreat(L, this.parts.map((p) => p.worth), others, L[c.line].start + 12);
    if (i === null) return;
    const mine = this.deck.filter(same(i)); if (!mine.length || mine.some((x) => this.tried.has(x.id))) return;
    const id = moment(mine, L[i], this.o.song.title).id; all.filter((x) => x.id === id).forEach((x) => { x.great = x.loud = true; });
  }
  /** One look at each of the last shots. */
  private lately(t: number): Seen[] { const l = this.record.looks(t - 9, t); return l.filter((s, i) => i === l.length - 1 || s.leg !== l[i + 1].leg).slice(-6); }
  /** How well a card can stand, over all the time it is up; or among these looks at other shots, if it is not known what comes. */
  private *fits(card: Card, others: Seen[] | null = null): Work<Fit | null> {
    const r = this.record, a = card.in + this.offset, b = card.out + this.offset, all = others ?? r.looks(a - 0.1, b + 0.1);
    if (!all.length) return null;
    // The first look at every shot, and enough of the rest.
    const every = Math.max(1, all.length / 7), looks = all.filter((s, i) => !i || i === all.length - 1 || s.leg !== all[i - 1].leg || Math.floor(i / every) !== Math.floor((i - 1) / every));
    const usual = grid(PEOPLE.w, PEOPLE.h), ms: Moment[] = looks.map((s) => { const light = asGrid(s.light, BITS.light, LIGHT); return { shot: { person: asGrid(s.person, BITS.person, PEOPLE), faces: s.faces, heads: s.heads, usual, busy: (...q) => busyIn(light, ...q), toPicture: this.inPicture }, hides: s.hides && !others, m: others ? STILL : r.moved(a, s.t), light, colours: { data: opened(s.colours, BITS.colours), ...COLOUR } }; });
    const frame = this.frame('words', { bars: Math.max(...looks.map((s) => s.bars)), sides: Math.max(...looks.map((s) => s.sides)) }), whole = this.frame(false), last = this.lastPlan;
    const want: Want = { ...this.wants({ card, ...this.letter(card) }, frame), mayHide: !this.clear, before: last && card.in - last.out < 1.5 && !r.between(last.out + this.offset - 0.05, a).length ? last : null };
    return yield* fit(ms, want, (box, m) => carried(box, m, whole, frame, this.W, this.H), !!others);
  }

  /** The words sung so far have no good place any more. They are never moved: they end here, `at` once with the shot or going as words go, and those still to come get a place of their own. */
  private part(s: Scene, slot: Slot, t: number, cut: boolean) {
    // On its way out already.
    if (t >= s.card.out) return;
    let k = s.words.findIndex((w) => w.at > (cut ? t - 0.2 : t + 0.02)); if (k < 0) k = s.words.length;
    // Come a blink before the cut, nobody has seen them yet.
    if (!k) { if (cut && s.laid < this.cutShown) this.place(s, slot); return; }
    const i = this.deck.indexOf(s.card), up = t - s.words[k - 1].at;
    // What can't have been read stays, wherever it is; and a line is parted once, not crumbled, and never before or after a mere "the".
    if (i < 0 || up < (k < s.words.length ? 0.45 : 0.5) || (k < s.words.length && (s.card.id.includes('/') || s.card.words.slice(0, k).every((w) => w.light) || s.card.words.slice(k).every((w) => w.light)))) return;
    const two = k < s.words.length ? parted(s.card, k, t, cut) : [{ ...s.card, out: t, rest: false, ends: cut }];
    this.deck.splice(i, 1, ...two); two.forEach((c) => this.tried.add(c.id));
    const small = s.small.map((w, n) => ({ w, p: s.smallPuts[n] })).filter(({ w }) => two.length < 2 || w.at < two[1].in);
    s.card = two[0]; s.words = s.words.slice(0, k); s.set = { ...s.set!, puts: s.set!.puts.slice(0, k) }; s.small = small.map((x) => x.w); s.smallPuts = small.map((x) => x.p);
    if (cut) s.ended = t;
  }

  /** The card is up, and stays where it is: people pass in front of it or behind, and its ink may change. Where that won't do, it ends. */
  private keep(s: Scene, slot: Slot, t: number, dt: number, cut: boolean) {
    // Over a cut the words keep the place they have on the screen.
    if (slot.shot !== s.shot) { s.shot = slot.shot; s.undo = chain(s.undo, s.cam); }
    s.cam = slot.cam;
    // The eyes see a frame or two ahead of the stage: what they know of the next shot must wait for its cut.
    if (slot.shot !== this.shot || this.eyes.flashing) return;
    const want = this.wants(s), view = this.look_(), left = s.card.out - t;
    if (this.film) {
      const at = this.carry(s, slot), puts = s.set!.puts.map((p) => { const [x, y] = at(p.x, p.y); return { x, y, k: p.k }; });
      const j = judge(view, want, puts, { front: !s.behind }), boxes = puts.map((p, i) => inkOf(want.words[i], p)), face = onFace(view, boxes), head = onHead(view, boxes), foot = s.set!.how === 'foot'; s.lost = s.behind ? j.lost : 0;
      this.stats.face = Math.round((s.behind ? 0 : face) * 100);
      const body = onBody(view, boxes);
      // After a cut they stand on whoever is there now by chance, not by choice.
      if (cut) { s.stood = Math.min(body, 0.08); s.stepped = false; }
      // Somebody has walked into words that stood free: the words let them by in front.
      if (!s.behind && want.mayHide && !foot && (face > 0.02 || head > 0.15 || (!s.stepped && body > s.stood + 0.05)) && judge(view, want, puts).behind) { s.behind = true; s.bad = 0; }
      // A new shot is judged more strictly than one that goes on.
      const fresh = cut || this.last - this.cutShown < 0.2;
      const st: Standing = { behind: s.behind, mayHide: want.mayHide, lost: j.lost, worst: j.worst, face, bare: onBare(view, boxes), head, body, stood: s.stood, near: onFace(view, boxes, 0.6) > 0.01 };
      const bad = amiss(st, fresh) || (cut && !s.behind && !foot && head > 0.15) || (cut && s.set!.how === 'flank' && s.set!.puts.length === want.words.length && loose(view, boxes, s.set!.parts[0].to));
      s.bad = bad ? s.bad + dt : Math.max(0, s.bad - dt * 2);
      if (bad) {
        // At a cut a line ends only for a face, or if it can't be read any more: one in pieces is worse than one that lies on a shoulder.
        const large = { ...view, faces: view.faces.filter((f) => f.h > 0.14) }, grave = (!s.behind && onFace(large, boxes) > 0.12) || (s.behind && onBare(large, boxes) > 0.12) || st.lost > 0.6, does = fresh && !s.planned ? (grave ? 'part' : s.behind && face < 0.03 ? 'front' : 'stay') : remedy(st, s.bad, s.stepped);
        if (does === 'front') { s.behind = false; s.stepped = true; s.stood = body; s.bad = 0; }
        // Who planned it knew of this, and found nothing better.
        else if (does === 'part' && !s.planned) this.part(s, slot, t, fresh);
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
    }
    s.depth += clamp((s.behind ? 1 : 0) - s.depth, -dt / 0.15, dt / 0.15);
  }

  /** 0..1: how much a great moment may make of itself: nothing where its words had to be set small. */
  private grand(s: Scene) { return this.room(s.set!, s.card) * clamp((0.5 - s.lost) / 0.2); }
  private room(set: Setting, c: Card) { return set.how === 'foot' ? 0 : clamp((set.size / (this.tall(c) * this.H) - 0.18) / 0.27); }

  /** Moves a point as the camera has moved the scene since the card was set, but never quite out of the picture. */
  private carry(s: Scene, slot: Slot, part = 1): (x: number, y: number) => [number, number] {
    if (!this.film || this.calm || slot.shot !== s.shot) return (x, y) => [x, y];
    return carried(s.box, chain(s.undo, part === 1 ? slot.cam : chain(slot.cam, { x: -slot.step.x * (1 - part), y: -slot.step.y * (1 - part), s: 1, r: 0 })), this.frame(false), this.frame('words'), this.W, this.H);
  }

  private drawScene(s: Scene, slot: Slot, t: number, layer: 'back' | 'front') {
    const g = this.g, { W, H } = this, { card, kit } = s, set = s.set!;
    const share = layer === 'back' ? (s.depth > 0.004 ? 1 : 0) : 1 - s.depth;
    const grow = (when: number) => (this.calm ? 1 : drift(when - card.in, card.loud));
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
    if (share > 0.004) s.words.forEach((w, i) => put(w, set.puts[i], i, w.quiet || (kit.duo && !w.key) ? quiet : main, share));
    // The other writing stands where its words stand: whoever hides them hides it, and it is never seen without them.
    if (share > 0.004) {
      const veil: RGB = s.ink.dark ? [1, 1, 1] : [0, 0, 0];
      s.small.forEach((w, i) => { if (s.smallPuts[i]) { put(w, s.smallPuts[i], i, veil, 0.34 * share, true); } });
      s.small.forEach((w, i) => { if (s.smallPuts[i]) put(w, s.smallPuts[i], i, quiet, 0.96 * share); });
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
    const goes = (c: Card) => c.out + (this.calm ? 0.2 : leaving(this.howOf(c), c.rest));
    if (this.offset !== this.plannedFor) { this.dropScenes('timing'); this.recut(); }
    if (film && this.tier < 2) this.scout?.tick(this.deck.filter((c) => c.out > t).map((c) => ({ from: c.in + this.offset, to: c.out + this.offset })), this.slowFrames > 30);
    this.ahead(t);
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
    const live = [...this.scenes.values()].filter((s) => t >= s.card.in && t < s.ended && !(s.card.ends && t >= s.card.out));
    const spans = live.filter((s) => s.set).map((s) => { const [x, , w] = this.inPicture(s.box.x, 0, s.box.w, 0); return [x, x + w]; });
    this.reach = spans.length ? [clamp(Math.min(...spans.map((b) => b[0]))), clamp(Math.max(...spans.map((b) => b[1])))] : null;
    let depth = 0;
    for (const s of live) {
      if (!s.set) { if ((slot.shot === this.shot && !this.eyes.flashing) || t > s.card.in + 0.2) this.place(s, slot); else continue; } else this.keep(s, slot, t, dt, freshCut);
      depth = Math.max(depth, s.depth);
      if (!s.hit && t >= s.hitAt) { s.hit = true; if (this.o.look !== 'cinema' && !this.calm && t - s.hitAt < 0.2) { const k = s.card.great ? (s.card.id.includes('/') ? 0 : 1.5 * this.grand(s)) : s.card.loud && s.card.force > 0.65 ? 0.3 : 0; if (k) { this.kick = k; this.kickWay = -this.kickWay; } } }
    }
    const lead = live.filter((s) => s.set && t < s.card.out).pop() ?? live.filter((s) => s.set).pop() ?? null, on = !!lead && t < lead.card.out;
    const lerp = (a: number, b: number, s: number) => a + (b - a) * Math.min(1, dt / s);
    this.expose = lerp(this.expose, film ? 1 : on ? 0.72 : 0.97, 0.45);
    if (lead) {
      const { ink } = lead, cinema = this.o.look === 'cinema', f = this.eyes, seen = slot.shot === this.shot && !f.flashing, at = this.inPicture(lead.box.x, lead.box.y, lead.box.w, lead.box.h);
      if (seen) this.lightHere = lerp(this.lightHere, film ? f.over(f.light, ...at) : 0.25, freshCut ? 0.001 : 0.3);
      const to = ink.dark ? { lit: 0.25, skin: 0.25, air: 0.05, shine: 0 } : ink.paint === 'glow' ? { lit: 0.12, skin: 0.12, air: 0, shine: cinema ? 0.55 : 0.85 } : ink.paint === 'tint' ? { lit: 0.45, skin: 0.22, air: 0.05, shine: 0.2 } : { lit: 0.35, skin: 0.16, air: 0.05, shine: 0.1 };
      this.stuff = to; this.dark = lerp(this.dark, ink.dark ? 1 : 0, lead.turned ? 0.08 : 0.001);
      if (seen || !on) this.dim = lerp(this.dim, !on ? 0 : !film ? 0.14 : ink.dark ? 0.25 : lead.card.great ? Math.max(0.3 + 0.2 * this.grand(lead), dimmed(ink, this.under(lead, slot))) : Math.max(ink.paint === 'glow' ? 0.4 : 0, dimmed(ink, this.under(lead, slot))) * (cinema ? 0.9 : 1), freshCut ? 0.001 : on ? 0.16 : 0.45);
    } else this.dim = lerp(this.dim, 0, freshCut ? 0.001 : 0.3);
    const grand = on && lead!.card.great && t >= lead!.words[0].at ? this.grand(lead!) : 0;
    // The one coloured thing in a picture without colours. White words need no such stage: there the light goes down instead.
    const bright = lead?.ink.paint !== 'bone' && this.o.look !== 'cinema';
    this.drain = lerp(this.drain, grand * (bright ? 0.85 : 0.3), grand ? 0.06 : freshCut ? 0.001 : 0.3);
    this.push = lerp(this.push, this.calm ? 0 : grand, grand ? 1.3 : freshCut ? 0.001 : 0.3);
    this.lift = lerp(this.lift, depth > 0.5 ? 1 : 0, freshCut ? 0.001 : 0.16);
    this.kick *= Math.exp(-dt / 0.085);
    this.field = lerp(this.field, film ? 0 : 1, 0.6);

    gl.disable(gl.BLEND);
    const crop = this.crop();
    const maskCrop: [number, number, number, number] = [crop[0], 1 - crop[1], crop[2], -crop[3]];
    this.blurChain(slot.tex, this.vw, this.vh, this.t.chain, this.t.up, 0.0, this.field > 0.5 ? this.stillCrop() : crop);
    const outline = slot.hasMask ? slot.mask : this.outlineOf === slot.shot ? this.outline : null, fine = slot.hasMask ? slot.fine : this.fine;
    if (depth + this.lift > 0.004 && outline) {
      const cur = this.t.matte[this.flip], prev = this.t.matte[1 - this.flip];
      const to = g.to(cur).use('matte'); (slot.shot === this.shot ? this.eyes.whole() : [0, 1, 2, 3].map(() => [0, 0, 0, 0])).forEach((f, i) => to.f(`face[${i}]`, ...f));
      to.t('mask', 0, outline).t('vid', 1, slot.tex).t('prev', 2, prev.tex).f('px', ...(fine ? [1 / 512, 1 / 288] : [1 / 256, 1 / 144]) as [number, number]).f('edge', ...(fine ? [0.25, 0.75] : [0.55, 0.85]) as [number, number]).f('carry', fine || now - this.eyes.cutAt < 0.12 || now - this.outlined > 0.1 ? 0 : 0.25).f('crop', ...crop).draw();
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
      .f('px', 1 / this.W, 1 / this.H).f('softness', film ? blown + 0.75 * px1080 : 0, film ? blown + 0.3 * px1080 : 0).f('light', this.lightHere).f('lit', film ? lit : 0).f('skin', film ? skin : 0).f('air', film ? air : 0).f('shine', shine * (1 + beat * 0.5)).f('frame', this.shownFrame % 997).f('drain', this.drain)
      .f('pic', f.x / this.W, 1 - (f.y + f.h) / this.H, f.w / this.W, f.h / this.H).f('cover', ...cover.box).f('coverCrop', ...cover.crop).f('coverOn', cover.on).f('gain', this.gain).draw();
    this.blurChain(this.t.scene.tex, this.W, this.H, this.t.bloom, this.t.bloomUp, 0.35);
    const fade = this.leaving ? 1 - clamp((performance.now() - this.leaving) / 300) : clamp((performance.now() - this.born) / 900);
    g.to(null, this.W, this.H).use('finish').t('scene', 0, this.t.scene.tex).t('bloom', 1, this.t.bloomUp[0].tex).t('raw', 2, slot.tex).f('crop', ...crop).f('time', now % 97).f('res', this.W, this.H).f('pulse', this.ears.pulse).f('grain', 1).f('own', this.field).f('fade', fade)
      .f('punch', 0.03 * this.kick + 0.05 * this.push, 0.0035 * this.kick * this.kickWay, 0.002 * this.kick).f('frame', f.x / this.W, 1 - (f.y + f.h) / this.H, f.w / this.W, f.h / this.H).draw();

    const cost = performance.now() - t0;
    this.stats.frame += (cost - this.stats.frame) * 0.05;
    this.stats.matte = this.matte?.took ?? 0; this.stats.faces = this.faces?.ready ? this.faces.took : -1; this.stats.depth = depth; this.stats.tier = this.tier; this.stats.film = this.matte?.film ? 'yes' : this.matte?.left || 'no'; this.stats.res = `${this.W}x${this.H}`;
    this.stats.scenes = live.filter((s) => s.set).map((s) => `${s.card.id}:${s.card.loud ? 'loud' : 'spoken'}:${s.set!.how}x${Math.round(s.set!.size)}@${Math.round(s.box.x)},${Math.round(s.box.y)}:${s.behind ? 'b' : 'f'}${s.planned ? 'P' : ''}:${s.ink.dark ? 'ink' : s.ink.paint}:${this.stats.face}:${s.how}:${s.card.words.map((w) => w.text).join('_')}`).join(' ');
    // Falling behind for three seconds: the simpler outline, then a smaller stage.
    if (!this.o.video.paused && performance.now() - this.born > 4000) {
      this.slowFrames = dt > 0.03 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1.5);
      if (this.slowFrames > 90 && this.matte?.film) { this.matte.lighter(); this.slowFrames = 0; }
      else if (this.slowFrames > 90 && this.tier < 2) { this.tier++; this.slowFrames = 0; this.resize(); }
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
    const h = 0.58 * (0.94 + 0.06 * k) * (1 + 0.004 * this.ears.pulse), w = (h * this.H) / this.W;
    return { box: [0.5 - w / 2, 0.5 - h / 2, w, h], crop: this.stillCrop(), on: k };
  }
  /** The song has a beat to move to, as far as it was heard. */
  get dances() { return this.ears.dances; }
  /** Seconds since the first line was sung; below 0 before it. */
  get sungFor() { return this.o.video.currentTime - this.offset - (this.uncut[0]?.in ?? 0); }
  /** No words are up, and none are due in the next second or so. */
  get rests() { const t = this.o.video.currentTime - this.offset; return !this.deck.some((c) => t > c.in - 1.2 && t < c.out + 1); }
  get quiet() { return this.eyes.quiet; }
  get moving() { return this.eyes.moving; }
  /** Where every word is that can be read now, in parts of the picture; the size its letters are set at, in parts of the frame; and how far it is behind people. For the test bench. */
  private standing() {
    const slot = this.shown < 0 ? null : this.ring[this.shown]; if (!slot) return null;
    const t = this.now(slot), three = (x: number) => +x.toFixed(3), words = [...this.scenes.values()].filter((s) => s.set && t >= s.card.in && t < s.card.out).flatMap((s) => {
      const at = this.carry(s, slot), kinds = this.wants(s).words;
      return s.words.flatMap((w, i) => { if (t < w.at + 0.2 || !s.set!.puts[i]) return []; const b = inkOf(kinds[i], s.set!.puts[i]), [x, y] = at(b.x, b.y), [X, Y] = at(b.x + b.w, b.y + b.h); return [[`${s.card.id}.${i}`, ...this.inPicture(Math.min(x, X), Math.min(y, Y), Math.abs(X - x), Math.abs(Y - y)).map(three), three((w.e * s.set!.puts[i].k) / this.H), three(s.depth)]]; });
    });
    return { film: three(slot.time), words };
  }
  /** For the test bench. */
  /** Why the words that stood were last laid anew, and when. */
  private dropped = '';
  peek() { const c = this.cam; return { ...this.stats, dropped: this.dropped, size: [this.W, this.H], beat: +this.ears.beat.toFixed(2), accent: this.accent, drain: +this.drain.toFixed(2), great: this.deck.filter((c) => c.great).map((c) => [+c.in.toFixed(1), +c.out.toFixed(1)]), scout: this.scout && { ...this.scout.stats, there: this.scout.there }, standing: this.standing(), t: this.shown < 0 ? 0 : this.now(this.ring[this.shown]), kit: `${this.kit.name} ${this.kit.paint}${this.kit.duo ? ' duo' : ''}`, cards: this.deck.length, cam: [c.x, c.y, c.s, c.r].map((x) => +x.toFixed(3)), people: this.eyes.people, sure: this.eyes.sure, bars: this.eyes.bars, hue: this.eyes.hue.map((x) => +x.toFixed(2)), quiet: +this.eyes.quiet.toFixed(1), moving: +this.eyes.moving.toFixed(1), pulse: this.ears.pulse, level: this.ears.level }; }
}
export type { VoiceName };
