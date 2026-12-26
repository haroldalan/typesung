// The film some seconds before it is shown. YouTube's player hands the browser each piece of a video well before its
// turn; a copy of those pieces goes to a second, hidden player of ours, which can go to any of them. Nothing is asked of
// YouTube for this, nothing is saved, and the player on the page is not touched: it gets every piece as it always did,
// and an error of ours never reaches it. Runs in YouTube's own JavaScript world (entrypoints/page.content.ts).
import { AHEAD } from '../shared/wire';

/** Until it is known whether this video is a song, its pieces wait. More than that is not worth keeping. */
const MOST = 40_000_000;
/** Seconds already played that stay in our player. */
const BEHIND = 8;
type Do = (to: SourceBuffer) => void;
interface Tape { from: MediaSource; type: string; /** What was done to the player's buffer, in order. */ done: Do[]; bytes: number; over: boolean; ours: Ours | null }
interface Ours { host: HTMLElement; video: HTMLVideoElement; push(d: Do): void; close(): void }

export function ahead(player: () => HTMLVideoElement | null | undefined) {
  if (typeof MediaSource === 'undefined' || typeof SourceBuffer === 'undefined') return { on: () => false, off() {} };
  const S = MediaSource.prototype, B = SourceBuffer.prototype, add = S.addSourceBuffer, append = B.appendBuffer, abort = B.abort, change = B.changeType;
  const of = new WeakMap<SourceBuffer, Tape>(), mine = new WeakSet<MediaSource>(); let tapes: Tape[] = [], wanted = false;

  const drop = (t: Tape) => { t.over = true; t.done = []; t.bytes = 0; t.ours?.close(); t.ours = null; tapes = tapes.filter((x) => x !== t); };
  /** Never lets anything of ours into the player's way. */
  const quietly = (f: () => void, t: Tape) => { try { f(); } catch { drop(t); } };
  function note(t: Tape, d: Do, bytes = 0) {
    if (t.ours) { t.ours.push(d); return; }
    t.done.push(d); t.bytes += bytes;
    // Nobody has asked in all this time, and what is left without its beginning can't be read.
    if (t.bytes > MOST) drop(t); else if (wanted) pick();
  }

  function open(t: Tape): Ours {
    const ms = new MediaSource(), video = document.createElement('video'), host = document.createElement(AHEAD), url = URL.createObjectURL(ms);
    mine.add(ms); video.muted = true; video.playsInline = true; video.disableRemotePlayback = true; video.src = url;
    host.setAttribute('aria-hidden', 'true'); host.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1';
    // Out of the page's sight: what looks for the page's video finds only its own.
    host.attachShadow({ mode: 'open' }).append(video); document.documentElement.append(host);
    const line: Do[] = []; let to: SourceBuffer | null = null, gone = false;
    const close = () => { if (gone) return; gone = true; line.length = 0; host.remove(); video.removeAttribute('src'); video.load(); URL.revokeObjectURL(url); };
    const next = () => {
      while (!gone && to && !to.updating && line.length) {
        // What has been played makes room first.
        const at = player()?.currentTime ?? 0, b = to.buffered;
        try { if (b.length && b.start(0) < at - BEHIND * 3) { to.remove(0, at - BEHIND); return; } line.shift()!(to); } catch { drop(t); }
      }
    };
    ms.addEventListener('sourceopen', () => { try { to = add.call(ms, t.type); to.addEventListener('updateend', next); to.addEventListener('error', () => drop(t)); next(); } catch { drop(t); } }, { once: true });
    video.addEventListener('error', () => drop(t));
    return { host, video, push: (d) => { line.push(d); next(); }, close };
  }
  /** The pieces of what is playing now: an ad has a player's buffer of its own, or the next video of a list already. */
  function pick(): boolean {
    const v = player(); if (!v || !(v.duration > 0)) return false;
    tapes.filter((t) => t.from.readyState === 'closed').forEach(drop);
    const t = tapes.findLast((x) => Math.abs(x.from.duration - v.duration) < 0.5);
    if (!t) return false;
    if (!t.ours) { tapes.filter((x) => x.ours).forEach(drop); t.ours = open(t); const all = t.done; t.done = []; t.bytes = 0; all.forEach(t.ours.push); }
    return true;
  }

  S.addSourceBuffer = function (type) {
    const b = add.call(this, type);
    if (!mine.has(this) && /^video\//.test(type)) { const t: Tape = { from: this, type, done: [], bytes: 0, over: false, ours: null }; of.set(b, t); tapes.push(t); }
    return b;
  };
  B.appendBuffer = function (data) {
    const t = of.get(this);
    if (t && !t.over) quietly(() => {
      const piece = ArrayBuffer.isView(data) ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data.slice(0), { timestampOffset: by, appendWindowStart: from, appendWindowEnd: until } = this;
      note(t, (to) => { if (to.timestampOffset !== by) to.timestampOffset = by; if (to.appendWindowStart !== from) to.appendWindowStart = from; if (to.appendWindowEnd !== until) to.appendWindowEnd = until; append.call(to, piece as ArrayBuffer); }, piece.byteLength);
    }, t);
    return append.call(this, data);
  };
  B.abort = function () { const t = of.get(this); if (t && !t.over) quietly(() => note(t, (to) => abort.call(to)), t); return abort.call(this); };
  if (change) B.changeType = function (type) { const t = of.get(this); if (t && !t.over) quietly(() => note(t, (to) => change.call(to, type)), t); return change.call(this, type); };

  return {
    /** From now on; false when the pieces of this video are not to be had (yet). */
    on(): boolean { wanted = true; return pick(); },
    /** No song, or nothing left to see: every copy goes. The next video starts anew. */
    off() { wanted = false; [...tapes].forEach(drop); },
  };
}
