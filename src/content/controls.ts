// One button among YouTube's own, and the small panel it opens.
import type { Settings } from './settings';
import type { Found } from '../shared/video';

export interface Actions { set(patch: Partial<Settings>): void; nudge(by: number): void; /** "Not this song's lyrics." */ refuse(): void; undo(): void; search(): void; /** Our words on a lyric video, or its own. */ ours(on: boolean): void; /** "This video has its own lyrics." */ theirs(): void; /** "It has none." */ bare(): void; /** This line is heard now. */ begin(line: number): void; redo(): void }
export interface View { settings: Settings; found: Found | null; nudge: number; why: string | null; unsure: boolean; searching: boolean; /** How many lyrics the listener has refused for this video. */ refused: number; look: string; /** A lyric video: the words are in the picture already. */ written: boolean; /** The film may have lyrics of its own: the listener is asked. */ asks: boolean; /** The listener wants ours on it all the same. */ ours: boolean; /** Its lyrics, but not where it begins. */ nearly: Found | null }

/** A singer with a line of words passing behind. */
function icon(): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '24'); svg.setAttribute('height', '24'); svg.setAttribute('aria-hidden', 'true');
  for (const d of ['M12 4.200a2.700 2.700 0 1 1 0 5.400 2.700 2.700 0 0 1 0-5.400Z', 'M7 20c0-5 1.600-9 5-9s5 4 5 9H7Z', 'M2 11.200h4.300c-.500 1-.900 2-1.100 3.200H2v-3.200Z', 'M17.700 11.200H22v3.200h-3.200c-.200-1.200-.600-2.200-1.100-3.200Z']) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', '#fff'); svg.append(p); }
  return svg;
}

const CSS = `
:host{all:initial;display:block;position:absolute;right:16px;bottom:74px;z-index:2400;font:500 13px/1.35 Roboto,Arial,sans-serif;color:#fff}
.p{width:268px;padding:6px 0;border-radius:14px;background:rgba(22,22,24,.78);backdrop-filter:blur(28px) saturate(1.5);box-shadow:0 8px 40px rgba(0,0,0,.4),inset 0 0 0 .5px rgba(255,255,255,.14)}
.r{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 16px;min-height:22px}
button{all:unset;cursor:pointer;box-sizing:border-box}button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.sw{width:36px;height:20px;border-radius:10px;background:rgba(255,255,255,.26);position:relative;transition:background .15s}.sw::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#fff;transition:transform .15s}.sw[aria-checked=true]{background:#fff}.sw[aria-checked=true]::after{transform:translateX(16px);background:#141416}
.seg{display:flex;background:rgba(255,255,255,.1);border-radius:9px;padding:2px;margin:2px 16px 8px}.seg button{flex:1;text-align:center;padding:6px 0;border-radius:7px;color:rgba(255,255,255,.75)}.seg button[aria-checked=true]{background:#fff;color:#141416}
.st{display:flex;align-items:center;gap:4px}.st button{width:26px;height:26px;border-radius:50%;text-align:center;line-height:26px;background:rgba(255,255,255,.12);font-size:15px}.st span{min-width:52px;text-align:center;font-variant-numeric:tabular-nums}
.c{padding:8px 16px 10px;color:rgba(255,255,255,.66);font-size:12px;font-weight:400}.c a{color:rgba(255,255,255,.9)}
.t{text-decoration:underline;text-underline-offset:2px;color:rgba(255,255,255,.9)}.t:hover{color:#fff}.c .t+.t{margin-left:14px}.c div+div{margin-top:5px}
.off .d{display:none}
.q{display:flex;align-items:center;gap:8px;margin:7px 0 9px}.q span{flex:1;font-size:14px;font-weight:500;color:#fff;overflow-wrap:anywhere}.q button{flex:none;width:26px;height:26px;border-radius:50%;text-align:center;line-height:25px;background:rgba(255,255,255,.12);font-size:15px;color:#fff}.q button[disabled]{opacity:.3;cursor:default}
.a{padding:12px 0 14px}.h{padding:2px 16px 0;font-size:15px}.a .c{font-size:13px;color:rgba(255,255,255,.8)}.bs{display:flex;gap:8px;padding:6px 16px 0}.b{padding:8px 16px;border-radius:18px;background:rgba(255,255,255,.14)}.b.y{background:#fff;color:#141416}`;

export class Controls {
  private button: HTMLButtonElement | null = null;
  private host: HTMLElement | null = null;
  /** What the open panel shows. */
  private drawn: unknown[] = [];
  /** The line the listener is to listen for. */
  private line = 0;
  constructor(private act: Actions, private view: () => View) {
    addEventListener('pointerdown', (e) => { if (this.host && !e.composedPath().includes(this.host) && !(this.button && e.composedPath().includes(this.button))) this.close(); }, true);
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.host) { this.close(); this.button?.focus(); } }, true);
  }
  /** Shown only on songs. */
  mount(player: HTMLElement) {
    const bar = player.querySelector('.ytp-right-controls-left') ?? player.querySelector('.ytp-right-controls');
    if (!bar || bar.querySelector('.lv-button')) return;
    const b = (this.button = document.createElement('button'));
    b.className = 'ytp-button lv-button';
    b.title = 'Lyric video'; b.setAttribute('aria-label', 'Lyric video'); b.setAttribute('aria-haspopup', 'dialog');
    b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;vertical-align:top';
    b.append(icon());
    const dot = document.createElement('i'); dot.style.cssText = 'position:absolute;top:20%;right:16%;width:6px;height:6px;border-radius:50%;background:#ff2d46;opacity:var(--lv-dot,0);pointer-events:none'; b.style.position = 'relative'; b.append(dot);
    b.addEventListener('click', (e) => { e.stopPropagation(); this.host ? this.close() : this.open(player); });
    bar.prepend(b);
  }
  /** The first song: what is sent to find its lyrics, and whether that is all right. */
  ask(player: HTMLElement) { if (!this.host) this.open(player); }
  get isOpen() { return !!this.host; }
  unmount() { this.line = 0; this.close(); this.button?.remove(); this.button = null; }
  close() { this.host?.remove(); this.host = null; }
  refresh() {
    if (this.button) { const { settings: s, found, why, written, asks, ours, nearly } = this.view(), own = written && !ours, wonder = s.on && !!found && asks, set = s.on && !found && !own && !!nearly, none = s.on && !found && !set && (own || !!why); this.button.style.opacity = none ? '.5' : ''; this.button.style.setProperty('--lv-dot', set || wonder ? '1' : '0'); this.button.title = wonder ? 'Lyric video: does this one have its own lyrics?' : set ? 'Lyric video: say where the song begins' : none ? `Lyric video: ${own ? 'this one has its own lyrics' : 'no lyrics'}` : 'Lyric video'; }
    if (this.host) this.draw();
  }

  private open(player: HTMLElement) {
    this.host = document.createElement('div');
    this.host.className = 'lv-panel';
    this.host.attachShadow({ mode: 'open' });
    for (const ev of ['click', 'dblclick', 'keydown', 'mousedown']) this.host.addEventListener(ev, (e) => { if ((e as KeyboardEvent).key !== 'Escape') e.stopPropagation(); });
    player.append(this.host);
    this.drawn = [];
    this.draw();
    // Once, as it opens: not each time something in it changes.
    this.host.animate?.([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
  }
  private draw() {
    const { settings: s, found, nudge, why, unsure, searching, refused, written, asks, ours, nearly } = this.view(), own = written && !ours;
    // The page asks for this whenever the player changes, the mouse coming and going too. Drawn again, buttons would be swapped under the pointer.
    const now = [JSON.stringify(s), found, nudge, why, unsure, searching, refused, written, asks, ours, nearly, this.line];
    if (now.length === this.drawn.length && now.every((x, i) => x === this.drawn[i])) return;
    this.drawn = now;
    const root = this.host!.shadowRoot!;
    const focus = (root.activeElement as HTMLElement | null)?.dataset.k;
    const el = (tag: string, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.append(...kids); return e; };
    const sw = (k: string, on: boolean, label: string, f: () => void) => { const b = el('button', { class: 'sw', role: 'switch', 'aria-checked': String(on), 'aria-label': label, 'data-k': k }); b.onclick = f; return el('div', { class: 'r' }, label, b); };
    if (!s.agreed && !own) {
      const yes = el('button', { class: 'b y', 'data-k': 'yes' }, 'Turn on'), no = el('button', { class: 'b', 'data-k': 'no' }, 'Not now');
      yes.onclick = () => { this.close(); this.act.set({ on: true, agreed: true }); };
      no.onclick = () => { this.close(); this.act.set({ on: false }); };
      root.replaceChildren(el('style', {}, CSS), el('div', { class: 'p a', role: 'dialog', 'aria-label': 'Lyric video' },
        el('div', { class: 'h' }, 'Turn songs into lyric videos?'),
        el('div', { class: 'c' }, el('div', {}, `To find the words, ${chrome.runtime.getManifest().short_name} sends the video\u2019s ID and the song\u2019s title and artist to YouTube Music and Unison, and the title and artist to LRCLIB if neither has it. If nobody does, the title, artist and length go to a server run by its maker, which asks NetEase Cloud Music. To know where the song starts, it sends SponsorBlock a short code that many videos share.`), el('div', {}, 'If you\u2019re signed in, it also uses your sign-in to ask YouTube how the video and song line up. Exact timing, in the popup, turns that off.'), el('div', {}, 'The picture and sound stay on your computer.')),
        el('div', { class: 'bs' }, yes, no)));
      if (focus) root.querySelector<HTMLElement>(`[data-k="${focus}"]`)?.focus();
      return;
    }
    const looks = el('div', { class: 'seg d', role: 'radiogroup', 'aria-label': 'Look' });
    for (const [k, name] of [['auto', 'Auto'], ['bold', 'Poster'], ['cinema', 'Film']] as const) { const b = el('button', { role: 'radio', 'aria-checked': String(s.look === k), 'data-k': k }, name); b.onclick = () => this.act.set({ look: k }); looks.append(b); }
    const less = el('button', { 'aria-label': 'Lyrics earlier', 'data-k': 'less' }, '\u2212'), more = el('button', { 'aria-label': 'Lyrics later', 'data-k': 'more' }, '+');
    less.onclick = () => this.act.nudge(-0.1); more.onclick = () => this.act.nudge(0.1);
    const read = !!found?.lines.some((l) => l.romanized);
    const panel = el('div', { class: `p${s.on ? '' : ' off'}`, role: 'dialog', 'aria-label': 'Lyric video' }, sw('on', s.on, 'Lyric video', () => this.act.set({ on: !s.on })));
    if (found && asks) {
      const yes = el('button', { class: 'b y', 'data-k': 'its' }, 'Yes, hide ours'), no = el('button', { class: 'b', 'data-k': 'bare' }, 'No');
      yes.onclick = () => this.act.theirs(); no.onclick = () => this.act.bare();
      panel.append(el('div', { class: 'c d' }, el('div', {}, 'Does this video already show its lyrics?')), el('div', { class: 'bs d', style: 'padding:0 16px 12px' }, yes, no));
    }
    if (found) { const b = sw('behind', s.behind, 'Words behind people', () => this.act.set({ behind: !s.behind })); b.classList.add('d'); panel.append(looks, b); }
    if (read) {
      const main = el('div', { class: 'seg d', role: 'radiogroup', 'aria-label': 'Main line' });
      for (const [k, name] of [['original', 'Original'], ['romanized', 'Romanized']] as const) { const b = el('button', { role: 'radio', 'aria-checked': String(s.main === k), 'data-k': k }, name); b.onclick = () => this.act.set({ main: k }); main.append(b); }
      const r = sw('read', s.readings, s.main === 'original' ? 'Romanized beneath' : 'Original beneath', () => this.act.set({ readings: !s.readings })); r.classList.add('d');
      panel.append(main, r);
    }
    if (found) panel.append(el('div', { class: 'r d' }, 'Timing', el('div', { class: 'st' }, less, el('span', {}, `${nudge > 0 ? '+' : ''}${nudge.toFixed(1)} s`), more)));
    const text = (k: string, label: string, f: () => void) => { const b = el('button', { class: 't', 'data-k': k }, label); b.onclick = f; return b; };
    const foot = el('div', { class: 'c d', role: 'status' }), c = found?.credit;
    const undo = refused ? [text('undo', 'Undo', () => this.act.undo())] : [];
    if (own) foot.append(el('div', {}, 'This video already has lyrics.'), el('div', {}, text('ours', 'Show ours anyway', () => this.act.ours(true))));
    else if (searching) foot.append(el('div', {}, 'Looking for lyrics\u2026'), ...(undo.length ? [el('div', {}, ...undo)] : []));
    else if (found) {
      const from = el('div', {}, ...(c ? ['Lyrics from ', el('a', { href: c.url, target: '_blank', rel: 'noopener' }, c.name)] : ['Lyrics from the video\u2019s own captions']));
      if (c?.by) from.append(' \u00b7 submitted by ', c.byUrl ? el('a', { href: c.byUrl, target: '_blank', rel: 'noopener' }, c.by) : c.by);
      if (found.fit === 'marked') from.append(' \u00b7 start marked on ', el('a', { href: 'https://sponsor.ajay.app/', target: '_blank', rel: 'noopener' }, 'SponsorBlock'));
      foot.append(from, el('div', {}, text('wrong', 'Not this song\u2019s lyrics?', () => this.act.refuse()), ...undo));
      if (found.fit === 'hand') foot.append(el('div', {}, text('redo', 'Set the start again', () => this.act.redo())));
      if (!written && !asks) foot.append(el('div', {}, text('its', 'Already in the video?', () => this.act.theirs())));
    } else if (nearly) {
      const at = (this.line = Math.min(this.line, nearly.lines.length - 1)), go = (by: number) => { this.line = at + by; this.draw(); };
      const back = el('button', { 'aria-label': 'The line before', 'data-k': 'prior' }, '\u2039') as HTMLButtonElement, on = el('button', { 'aria-label': 'The next line', 'data-k': 'next' }, '\u203a') as HTMLButtonElement, now = el('button', { class: 'b y', 'data-k': 'now' }, 'Now');
      back.disabled = !at; on.disabled = at === nearly.lines.length - 1; back.onclick = () => go(-1); on.onclick = () => go(1); now.onclick = () => this.act.begin(at);
      foot.append(el('div', {}, 'This video is cut differently from the song. Press Now the moment you hear:'), el('div', { class: 'q' }, back, el('span', {}, nearly.lines[at].text), on), el('div', {}, now), ...(undo.length ? [el('div', {}, ...undo)] : []));
    } else foot.append(el('div', {}, refused ? 'No other lyrics fit this video.' : unsure ? 'The lyrics sites aren\u2019t answering.' : 'No lyrics that fit this video.'), el('div', {}, text('again', 'Search again', () => this.act.search()), ...undo));
    if (written && ours) foot.append(el('div', {}, text('theirs', 'Use the video\u2019s own lyrics', () => this.act.ours(false))));
    panel.append(foot);
    root.replaceChildren(el('style', {}, CSS), panel);
    if (focus) root.querySelector<HTMLElement>(`[data-k="${focus}"]`)?.focus();
  }
}
