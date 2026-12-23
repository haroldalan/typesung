// Watches what YouTube plays. When it is a song whose lyrics we have, in time with this very
// video, the page becomes the stage by itself; anything else is left exactly as YouTube made it.
import { TAG, type Reply } from '../shared/wire';
import type { Answer, Caption, Found, VideoInfo } from '../shared/video';
import { pickTrack } from '../shared/fit';
import { mayBeSong, readTitle } from '../shared/names';
import { marksOf, type Marks } from '../shared/refused';
import type { Question } from '../background/answers';
import { Stage } from '../stage/stage';
import { loadFonts } from '../stage/fonts';
import { units } from '../stage/director';
import type { Look, Song } from '../stage/types';
import { Controls } from './controls';
import { DEFAULTS, load, nudgeOf, refusedOf, save, saveNudge, saveRefused, type Settings } from './settings';

const PAGE_CSS = `
html.lv-on #full-bleed-container.ytd-watch-flexy{height:100vh!important;max-height:none!important;min-height:0!important}
html.lv-on #page-manager.ytd-app{margin-top:0!important}
html.lv-on ytd-watch-flexy[fullscreen] #full-bleed-container{height:100vh!important}
html.lv-on.lv-top #masthead-container.ytd-app{opacity:0;transition:opacity .25s}
html.lv-on.lv-top #masthead-container.ytd-app:hover,html.lv-on.lv-top #masthead-container.ytd-app:focus-within,html.lv-on.lv-top.lv-peek #masthead-container.ytd-app{opacity:1}
html.lv-live .ytp-caption-window-container,html.lv-live .ytp-iv-video-content,html.lv-live .ytp-ce-element,html.lv-live .ytp-cards-teaser,html.lv-live .iv-branding,html.lv-live .ytp-paid-content-overlay:empty{display:none!important}
html.lv-on:not([dark]) #full-bleed-container.ytd-watch-flexy{background:#000}`;

/** A site that didn't answer is asked again this many seconds later, and then only when the listener says so. */
const AGAIN = [6, 20, 60];
const lookUp = (q: Question): Promise<Answer & { kept?: boolean }> => chrome.runtime.sendMessage({ type: 'find', ...q });

let n = 0;
function ask<T>(what: 'info' | 'captions', data?: unknown): Promise<T | null> {
  const id = ++n;
  return new Promise((resolve) => {
    const stop = setTimeout(() => { removeEventListener('message', on); resolve(null); }, 6000);
    const on = (e: MessageEvent) => { const m = e.data as Reply; if (e.source !== window || m?.tag !== TAG || m.dir !== 'reply' || m.id !== id) return; clearTimeout(stop); removeEventListener('message', on); resolve(m.data as T); };
    addEventListener('message', on);
    postMessage({ tag: TAG, dir: 'ask', id, what, data }, location.origin);
  });
}

/** YouTube's own wide-player button. It also keeps the choice in a cookie: that choice stays the listener's own. */
function sizeButton() {
  const before = /(?:^|;\s*)wide=([^;]*)/.exec(document.cookie)?.[1] ?? null;
  document.querySelector<HTMLElement>('.ytp-size-button')?.click();
  const back = () => { document.cookie = before === null ? 'wide=; domain=.youtube.com; path=/; max-age=0' : `wide=${before}; domain=.youtube.com; path=/; max-age=31536000`; };
  back(); setTimeout(back, 600);
}

/** Slow and spare songs are filmed; busy ones are postered. */
export function lookFor(found: Found): Look {
  const L = found.lines;
  const sung = L.reduce((a, l) => a + Math.max(0.8, l.end - l.start), 0);
  const rate = L.reduce((a, l) => a + units(l.text), 0) / sung;
  const last = L[L.length - 1], perMinute = L.length / Math.max(1, (last.end - L[0].start) / 60);
  return rate < 9.2 && perMinute < 18 ? 'cinema' : 'bold';
}

export class Session {
  private settings: Settings = DEFAULTS;
  private info: VideoInfo | null = null;
  private found: Found | null = null;
  private why: string | null = null;
  /** A site didn't answer, so "none" is not the last word. */
  private unsure = false;
  private searching = false;
  private refused: Marks[] = [];
  private nudge = 0;
  private stage: Stage | null = null;
  private run = 0;
  private widened = false;
  private widenedAt = 0;
  private player: HTMLElement | null = null;
  private watchAd: MutationObserver | null = null;
  private controls = new Controls({ set: (p) => this.set(p), nudge: (d) => this.setNudge(d), refuse: () => void this.refuse(), undo: () => void this.undo(), search: () => void this.search(++this.run, { fresh: true }) },
    () => ({ settings: this.settings, found: this.found, nudge: this.nudge, why: this.why, unsure: this.unsure, searching: this.searching, refused: this.refused.length, look: this.look() }));
  private guessedStill = false;

  async start() {
    this.settings = await load();
    const style = document.createElement('style'); style.textContent = PAGE_CSS; document.documentElement.append(style);
    document.addEventListener('yt-navigate-start', () => this.leavePage());
    document.addEventListener('yt-navigate-finish', () => void this.arrive());
    // The next video of a playlist, or a premiere starting: the player says so with new media.
    document.addEventListener('loadedmetadata', () => void this.arrive(), true);
    chrome.storage.onChanged.addListener((c, area) => { if (area === 'sync' && c.settings) { this.settings = { ...DEFAULTS, ...(c.settings.newValue as object) }; this.switched(); } });
    addEventListener('scroll', () => this.edge(), { passive: true });
    addEventListener('mousemove', (e) => document.documentElement.classList.toggle('lv-peek', e.clientY < 72), { passive: true });
    setInterval(() => this.lookAtPicture(), 700);
    if (import.meta.env.MODE === 'devkit') setInterval(() => { const shift = Number(document.documentElement.dataset.lvShift ?? 0); if (this.stage && shift) this.stage.offset = -shift; document.documentElement.dataset.lvPeek = JSON.stringify(this.peek()); }, 200);
    void this.arrive();
  }

  private look(): Look { return this.settings.look !== 'auto' ? this.settings.look : this.found ? lookFor(this.found) : 'bold'; }

  private async arrive() {
    if (location.pathname !== '/watch') { if (this.info) { this.run++; this.clear(); } return; }
    const id = new URLSearchParams(location.search).get('v');
    if (!id || (this.info?.id === id && (this.found || this.why || this.searching || !this.settings.on))) { this.apply(); return; }
    const run = ++this.run;
    this.clear();
    let info: VideoInfo | null = null, met = 0;
    for (let i = 0; i < 32 && run === this.run; i++) {
      info = await ask<VideoInfo>('info');
      if (info?.id === id) { if (info.category === 'Music' || info.ownerKnown || ++met > 12) break; } else info = null;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!info || run !== this.run) return;
    const [nudge, refused] = await Promise.all([nudgeOf(id), refusedOf(id)]);
    if (run !== this.run) return;
    this.info = info; this.nudge = nudge; this.refused = refused;
    this.player = document.getElementById('movie_player');
    // Switched off, nobody is asked about anything: only the button is there, to switch it on again.
    this.button();
    if (this.settings.on) await this.search(run); else this.apply();
  }

  /** On songs only; every other video keeps the bar YouTube gave it. */
  private button() { if (this.player && this.info && mayBeSong(this.info, readTitle(this.info.title, this.info.author))) this.controls.mount(this.player); }

  private async search(run: number, how: { again?: boolean; fresh?: boolean } = {}, tries = 0): Promise<void> {
    const info = this.info;
    if (!info) return;
    this.searching = true; this.controls.refresh();
    const q: Question = { info, refused: this.refused, ...how };
    let answer: Answer & { kept?: boolean };
    try {
      answer = await lookUp(q);
      if (run === this.run && 'needsCaptions' in answer) {
        const pick = pickTrack(info.captions, info.title + info.author);
        // During an ad the player holds the ad's captions, not the song's.
        await this.afterAd(run);
        if (run !== this.run) return;
        const own = pick ? await ask<Caption[]>('captions', { lang: pick.track.lang, auto: pick.track.auto }) : null;
        if (run !== this.run) return;
        // The sites were asked a moment ago: not again for this.
        answer = await lookUp({ ...q, fresh: false, again: how.again || how.fresh, captions: { own: own ?? [], auto: pick?.track.auto ?? true, sung: pick?.sung ?? false, lang: pick?.track.lang ?? '' } });
      }
    } catch (e) { answer = { none: `failed: ${(e as Error)?.message ?? e}` }; }
    if (run !== this.run) return;
    this.searching = false;
    this.unsure = 'unsure' in answer && !!answer.unsure;
    if ('found' in answer) { this.found = answer.found; this.why = null; } else { this.found = null; this.why = 'none' in answer ? answer.none : 'no lyrics found'; }
    if (this.found && this.player) {
      this.watchAd?.disconnect();
      this.watchAd = new MutationObserver(() => this.apply());
      this.watchAd.observe(this.player, { attributes: true, attributeFilter: ['class'] });
    }
    this.apply();
    if (this.found) { if (this.found.fit === 'length' && !answer.kept) void this.check(run, info); return; }
    // The song goes on meanwhile: found late, its words come up in the middle of it.
    if (this.unsure && tries < AGAIN.length) { await new Promise((r) => setTimeout(r, AGAIN[tries] * 1000)); if (run === this.run && this.settings.on) await this.search(run, how.again ? { again: true } : {}, tries + 1); }
  }

  /** Not this song's words: they go at once, and never come back for this video; other words that fit may. */
  private async refuse() {
    if (!this.info || !this.found) return;
    this.refused = [...this.refused, marksOf(this.found.lines)];
    await this.searchAnew();
  }
  private async undo() { if (this.info && this.refused.length) { this.refused = this.refused.slice(0, -1); await this.searchAnew(); } }
  private async searchAnew() {
    const run = ++this.run;
    this.found = null; this.why = null; this.searching = true; this.lower(); this.controls.refresh();
    await saveRefused(this.info!.id, this.refused);
    if (run === this.run) await this.search(run, { again: true });
  }

  /** The song is up; its timing is checked against the video's captions, once per video. */
  private async check(run: number, info: VideoInfo) {
    const pick = pickTrack(info.captions, info.title + info.author);
    if (!pick?.sung) return;
    await this.afterAd(run);
    if (run !== this.run) return;
    const own = await ask<Caption[]>('captions', { lang: pick.track.lang, auto: pick.track.auto });
    if (!own?.length || run !== this.run) return;
    const answer = await lookUp({ check: true, info, refused: this.refused, captions: { own, auto: pick.track.auto, sung: true, lang: pick.track.lang } });
    if (run !== this.run || !('found' in answer) || answer.found.fit !== 'captions') return;
    this.found = answer.found;
    if (this.stage) this.stage.setSong({ ...this.stage.song, lines: answer.found.lines });
  }

  private ad = () => !!document.getElementById('movie_player')?.classList.contains('ad-showing');
  private async afterAd(run: number) { while (run === this.run && this.ad()) await new Promise((r) => setTimeout(r, 400)); }

  /** Makes the page what it should be now: the stage up or down. Safe to call at any time. */
  private apply() {
    const small = !!this.player?.classList.contains('ytp-player-minimized') || !!document.querySelector('ytd-app[miniplayer-is-active]');
    const want = !!this.found && this.settings.on && location.pathname === '/watch' && !small;
    if (want) this.widen(); else this.narrow();
    // Ads play as YouTube shows them, untouched.
    if (want && !this.ad()) void this.raise(); else this.lower();
    this.controls.refresh();
  }

  private raising = false;
  private async raise() {
    const video = this.player?.querySelector('video');
    if (!video || !this.found || !this.info || this.raising) return;
    const look = this.look();
    if (this.stage) { if (this.stage.look !== look) this.stage.setLook(look); if (this.stage.readings !== this.settings.readings) this.stage.setReadings(this.settings.readings); this.stage.offset = this.nudge; return; }
    this.raising = true;
    const run = this.run, found = this.found;
    const named = readTitle(this.info.title, this.info.author);
    const song: Song = { id: this.info.id, title: found.title, artist: found.artist, lines: found.lines, picture: named.written ? 'written' : named.audio ? 'still' : 'film' };
    try {
      await loadFonts(`${song.title} ${song.artist} ${song.lines.map((l) => l.text + (l.romanized ?? '')).join(' ')}`, (f) => chrome.runtime.getURL(`/fonts/${f}` as any));
      if (run !== this.run || this.stage || !this.settings.on || this.ad()) return;
      this.guessedStill = false;
      this.stage = new Stage({ host: this.player!, video, song, look, matteUrl: chrome.runtime.getURL('/matte.html'), facesUrl: chrome.runtime.getURL('/faces.html' as any), before: this.player!.querySelector('.html5-video-container')?.nextSibling, onDead: () => { this.stage = null; document.documentElement.classList.remove('lv-live'); } });
      this.stage.offset = this.nudge;
      if (!this.settings.readings) this.stage.setReadings(false);
      document.documentElement.classList.add('lv-live');
    } catch (e) { console.warn('[lyric video] the stage could not start:', e); this.stage = null; this.narrow(); } finally { this.raising = false; }
  }
  private lower() { document.documentElement.classList.remove('lv-live'); const s = this.stage; this.stage = null; void s?.leave(); }

  /** Fills the window: YouTube's own cinema mode, made as tall as the window. The page stays below. */
  private widen() {
    const root = document.documentElement, flexy = document.querySelector('ytd-watch-flexy');
    if (!flexy || root.classList.contains('lv-on')) return;
    root.classList.add('lv-on');
    this.widenedAt = performance.now();
    if (!flexy.hasAttribute('theater') && !flexy.hasAttribute('fullscreen')) { this.widened = true; sizeButton(); }
    if (scrollY < 200) scrollTo(0, 0);
    this.edge();
    setTimeout(() => dispatchEvent(new Event('resize')), 60);
  }
  private narrow() {
    const root = document.documentElement;
    if (!root.classList.contains('lv-on')) return;
    root.classList.remove('lv-on');
    if (this.widened && document.querySelector('ytd-watch-flexy[theater]')) sizeButton();
    this.widened = false;
    setTimeout(() => dispatchEvent(new Event('resize')), 60);
  }
  private edge() { document.documentElement.classList.toggle('lv-top', scrollY < innerHeight * 0.5); }

  /** A "video" that never moves is a cover: it gets a scene of its own. */
  private lookAtPicture() {
    // YouTube lays its page out again while it starts, and may undo the wide player. After that the choice is the listener's.
    const flexy = document.querySelector('ytd-watch-flexy');
    if (document.documentElement.classList.contains('lv-on') && performance.now() - this.widenedAt < 7000 && flexy && !flexy.hasAttribute('theater') && !flexy.hasAttribute('fullscreen')) { this.widened = true; sizeButton(); setTimeout(() => dispatchEvent(new Event('resize')), 60); }
    const s = this.stage;
    if (!s || this.player?.querySelector('video')?.paused) return;
    if (s.song.picture === 'film' && s.quiet >= 3) { this.guessedStill = true; s.setPicture('still'); }
    // It only stood still for a while: a film after all.
    else if (this.guessedStill && s.song.picture === 'still' && s.moving >= 2) { this.guessedStill = false; s.setPicture('film'); }
  }

  private set(p: Partial<Settings>) { this.settings = { ...this.settings, ...p }; void save(this.settings); this.switched(); }
  /** Switched on during a song nobody was asked about yet: now they are. */
  private switched() { this.apply(); if (this.settings.on && this.info && !this.found && (!this.why || this.unsure) && !this.searching) void this.search(++this.run); }
  private setNudge(d: number) { if (!this.info) return; this.nudge = Math.round((this.nudge + d) * 10) / 10; void saveNudge(this.info.id, this.nudge); if (this.stage) this.stage.offset = this.nudge; this.controls.refresh(); }
  private leavePage() { this.controls.close(); }
  private clear() { this.watchAd?.disconnect(); this.lower(); this.found = null; this.why = null; this.info = null; this.unsure = false; this.searching = false; this.refused = []; this.controls.unmount(); if (location.pathname !== '/watch') this.narrow(); }
  /** For the test bench. */
  peek() { return this.stage ? { ...this.stage.peek(), fit: this.found?.fit, look: this.stage.look, pic: this.stage.song.picture, lines: this.found?.lines.length } : { why: this.why, found: !!this.found, ad: this.ad() }; }
}
