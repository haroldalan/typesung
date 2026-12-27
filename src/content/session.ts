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
import { DIARY, note } from '../shared/diary';
import { Controls } from './controls';
import { dancesTo, DEFAULTS, filmOf, handOf, load, nudgeOf, oursOn, paintedOn, refusedOf, save, saveDance, saveFilm, saveHand, saveNudge, saveOurs, savePainted, saveRefused, saveSure, sureOf, type Settings } from './settings';
import type { FromPopup, Status } from '../shared/status';
import type { Align } from '../shared/align';
import { laid, shiftAt } from '../shared/byhand';
import { IN_THE_SCENE, likely, Watch } from '../stage/painted';

/** What would lie over the words goes while they are up. YouTube's layout is the listener's: nothing here moves or sizes anything. */
const PAGE_CSS = `
html.lv-live .ytp-caption-window-container,html.lv-live .ytp-iv-video-content,html.lv-live .ytp-ce-element,html.lv-live .ytp-cards-teaser,html.lv-live .iv-branding,html.lv-live .ytp-paid-content-overlay:empty{display:none!important}`;

/** A site that didn't answer is asked again this many seconds later, and then only when the listener says so. */
const AGAIN = [6, 20, 60];
const lookUp = (q: Question): Promise<Answer & { kept?: boolean }> => chrome.runtime.sendMessage({ type: 'find', ...q });

let n = 0;
function ask<T>(what: 'info' | 'captions' | 'align' | 'ahead', data?: unknown): Promise<T | null> {
  const id = ++n;
  return new Promise((resolve) => {
    const stop = setTimeout(() => { removeEventListener('message', on); resolve(null); }, 6000);
    const on = (e: MessageEvent) => { const m = e.data as Reply; if (e.source !== window || m?.tag !== TAG || m.dir !== 'reply' || m.id !== id) return; clearTimeout(stop); removeEventListener('message', on); resolve(m.data as T); };
    addEventListener('message', on);
    postMessage({ tag: TAG, dir: 'ask', id, what, data }, location.origin);
  });
}

/** Letters sung a second, while anybody sings. */
const pace = (found: Found) => found.lines.reduce((a, l) => a + units(l.text), 0) / found.lines.reduce((a, l) => a + Math.max(0.8, l.end - l.start), 0);
/** Sung more slowly than this, nobody dances to it, however even its drums. */
const SLOW = 6.5;
/** Slow and spare songs are filmed; busy ones are postered. */
export function lookFor(found: Found): Look {
  const L = found.lines, rate = pace(found);
  const last = L[L.length - 1], perMinute = L.length / Math.max(1, (last.end - L[0].start) / 60);
  return rate < 9.2 && perMinute < 18 ? 'cinema' : 'bold';
}

export class Session {
  private settings: Settings = DEFAULTS;
  private info: VideoInfo | null = null;
  private found: Found | null = null;
  /** The song's lyrics, timed to another cut: the listener can say where it begins. */
  private nearly: Found | null = null;
  private watch: Watch | null = null;
  private why: string | null = null;
  /** A site didn't answer, so "none" is not the last word. */
  private unsure = false;
  private searching = false;
  private refused: Marks[] = [];
  /** The listener said this one is a song. */
  private sure = false;
  /** A lyric video: its own words are in the picture. It is left as it is, and nothing is looked up, unless the listener asks for ours. */
  private written = false;
  /** The film seems to have lyrics of its own, which only the listener can tell; and they were asked, and said no. */
  private asks = false;
  private bare = false;
  private ours = false;
  private nudge = 0;
  private stage: Stage | null = null;
  private run = 0;
  private player: HTMLElement | null = null;
  private watchAd: MutationObserver | null = null;
  private controls = new Controls({ set: (p) => this.set(p), nudge: (d) => this.setNudge(d), refuse: () => void this.refuse(), undo: () => void this.undo(), search: () => void this.search(++this.run, { fresh: true }), ours: (on) => void this.showOurs(on), theirs: () => this.itHasItsOwn(), bare: () => this.itHasNone(), begin: (line) => void this.begin(line), redo: () => void this.redo() },
    () => ({ settings: this.settings, found: this.found, nudge: this.nudge, why: this.why, unsure: this.unsure, searching: this.searching, refused: this.refused.length, look: this.look(), written: this.written, asks: this.asks, ours: this.ours, nearly: this.nearly }));
  private guessedStill = false;

  async start() {
    this.settings = await load();
    const style = document.createElement('style'); style.textContent = PAGE_CSS; document.documentElement.append(style);
    document.addEventListener('yt-navigate-start', () => this.leavePage());
    document.addEventListener('yt-navigate-finish', () => void this.arrive());
    // The next video of a playlist, or a premiere starting: the player says so with new media.
    document.addEventListener('loadedmetadata', () => void this.arrive(), true);
    chrome.storage.onChanged.addListener((c, area) => { if (area === 'sync' && c.settings) { if (!c.settings.newValue) { this.forget(); return; } const { exact } = this.settings; this.settings = { ...DEFAULTS, ...(c.settings.newValue as object) }; this.switched(); if (exact !== this.settings.exact && this.settings.on && this.info) void this.search(++this.run, { again: true }); } });
    chrome.runtime.onMessage.addListener((m: FromPopup, _s, reply) => {
      if (m?.type === 'status') reply(this.status());
      else if (m?.type === 'sure') void this.itIsASong();
      else if (m?.type === 'ours') void this.showOurs(true);
      else if (m?.type === 'again' && this.info && !this.searching) void this.search(++this.run, { fresh: true });
    });
    // The toolbar button opens the popup on this tab (src/background/toolbar.ts).
    void chrome.runtime.sendMessage({ type: 'here' }).catch(() => {});
    setInterval(() => this.lookAtPicture(), 700);
    setInterval(() => { this.lookForWords(); this.feel(); }, 150);
    setInterval(() => this.keepFilm(), 20_000);
    document.addEventListener('pause', () => this.keepFilm(), true);
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.keepFilm(); });
    if (DIARY) this.keepDiary();
    if (import.meta.env.MODE === 'devkit') setInterval(() => { const shift = Number(document.documentElement.dataset.lvShift ?? 0); if (this.stage && shift) this.stage.offset = -shift; document.documentElement.dataset.lvPeek = JSON.stringify(this.peek()); }, 200);
    void this.arrive();
  }

  private look(): Look { return this.settings.look !== 'auto' ? this.settings.look : this.found && !this.dances ? lookFor(this.found) : 'bold'; }
  /** It has a beat to move to, whatever the pace of its words: heard now, or the last time. */
  private dances = false;
  /** The words of a song tell how fast it is sung, not how it moves. One style to a song: it changes near the start at most, and only while no words are up; later than that it is kept for the next time. */
  private feel() {
    const s = this.stage;
    if (!s || !this.found || !this.info || this.dances || this.ad() || !s.dances || pace(this.found) < SLOW) return;
    if (s.sungFor > 45 || this.settings.look !== 'auto' || this.look() === 'bold') { if (!this.felt) { this.felt = true; void saveDance(this.info.id); } return; }
    if (!s.rests) return;
    this.dances = true; void saveDance(this.info.id); note('a beat to move to', { video: this.info.id }); s.setLook(this.look());
  }
  private felt = false;

  private async arrive() {
    if (location.pathname !== '/watch') { if (this.info) { this.run++; this.clear(); void ask('ahead', false); } return; }
    const id = new URLSearchParams(location.search).get('v');
    if (!id || (this.info?.id === id && (this.found || this.why || this.searching || !this.settings.on || !this.settings.agreed))) { this.apply(); return; }
    const run = ++this.run;
    this.clear();
    let info: VideoInfo | null = null, met = 0;
    for (let i = 0; i < 32 && run === this.run; i++) {
      info = await ask<VideoInfo>('info');
      if (info?.id === id) { if (info.category === 'Music' || info.ownerKnown || ++met > 12) break; } else info = null;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!info || run !== this.run) return;
    const [nudge, refused, sure, ours, painted, dances] = await Promise.all([nudgeOf(id), refusedOf(id), sureOf(id), oursOn(id), paintedOn(id), dancesTo(id)]);
    if (run !== this.run) return;
    this.info = info; this.nudge = nudge; this.refused = refused; this.sure = sure; this.ours = ours; this.dances = dances; this.felt = false; this.written = readTitle(info.title, info.author).written || painted === 'yes' || painted === 'seen' || IN_THE_SCENE.has(id); this.bare = painted === 'no';
    this.player = document.getElementById('movie_player');
    // Switched off, nobody is asked about anything: only the button is there, to switch it on again.
    this.button();
    if (this.settings.on) await this.search(run); else this.apply();
  }

  /** On songs only; every other video keeps the bar YouTube gave it. */
  private asksHere() { return !!this.info && (this.sure || mayBeSong(this.info, readTitle(this.info.title, this.info.author))); }
  private button() { if (this.player && this.asksHere()) this.controls.mount(this.player); }

  private offered = false;
  /** Asks once per video whether songs may be looked up; steps aside for an ad and comes back after it. */
  private offer() {
    if (!this.settings.on || this.settings.agreed || (this.written && !this.ours) || !this.player || !this.asksHere()) return;
    if (this.ad()) { if (this.offered && this.controls.isOpen) { this.controls.close(); this.offered = false; } }
    else if (!this.offered) { this.offered = true; this.controls.ask(this.player); }
  }

  private async search(run: number, how: { again?: boolean; fresh?: boolean } = {}, tries = 0): Promise<void> {
    const info = this.info;
    if (!info) return;
    if (this.written && !this.ours) { this.apply(); return; }
    // Every request starts here, and none before the listener has said yes to what is sent.
    if (!this.settings.agreed) {
      this.watchAd?.disconnect(); this.watchAd = new MutationObserver(() => this.offer());
      if (this.player) this.watchAd.observe(this.player, { attributes: true, attributeFilter: ['class'] });
      this.offer(); return;
    }
    this.searching = true; this.controls.refresh();
    let q: Question = { info, refused: this.refused, sure: this.sure, ...(this.settings.exact ? { align: 'ask' as const } : {}), ...how };
    let answer: Answer & { kept?: boolean };
    try {
      answer = await lookUp(q);
      if (run === this.run && 'needsAlign' in answer) {
        const said = await ask<{ how: string; align: Align | null }>('align');
        if (run !== this.run) return;
        note('align', { video: info.id, how: said?.how ?? 'no answer', align: said?.align ?? null });
        // The sites were asked a moment ago: not again for this.
        q = { ...q, fresh: false, again: how.again || how.fresh, align: said?.align ?? null };
        answer = await lookUp(q);
      }
      if (run === this.run && 'needsCaptions' in answer) {
        const pick = pickTrack(info.captions, info.title + info.author);
        // During an ad the player holds the ad's captions, not the song's.
        await this.afterAd(run);
        if (run !== this.run) return;
        const read = () => ask<Caption[]>('captions', { lang: pick!.track.lang, auto: pick!.track.auto });
        let own = pick ? await read() : null;
        // Not given: once more, a moment later, before saying none fits.
        if (pick && !own && run === this.run) { await new Promise((r) => setTimeout(r, 1500)); await this.afterAd(run); if (run === this.run) own = await read(); }
        if (run !== this.run) return;
        note('captions', { track: pick?.track ?? null, sung: pick?.sung, own: own?.map((c) => [c.start, c.text, c.words?.map((w) => [w.start, w.text])]) ?? null });
        // The sites were asked a moment ago: not again for this.
        answer = await lookUp({ ...q, fresh: false, again: how.again || how.fresh, captions: { own: own ?? [], auto: pick?.track.auto ?? true, sung: pick?.sung ?? false, lang: pick?.track.lang ?? '', ...(pick && !own ? { unread: true } : {}) } });
      }
    } catch (e) { answer = { none: `failed: ${(e as Error)?.message ?? e}` }; }
    if (run !== this.run) return;
    this.searching = false;
    this.unsure = 'unsure' in answer && !!answer.unsure;
    if ('found' in answer) { this.found = answer.found; this.why = null; } else { this.found = null; this.why = 'none' in answer ? answer.none : 'no lyrics found'; }
    this.nearly = 'none' in answer ? answer.offer ?? null : null;
    if (this.nearly) { const by = await handOf(info.id); if (run !== this.run) return; if (by !== null) { this.found = laid(this.nearly, by); this.why = null; } }
    note('answer', { video: info.id, title: info.title, by: info.author, found: this.found && { title: this.found.title, artist: this.found.artist, fit: this.found.fit, from: this.found.credit?.name ?? 'captions', lines: this.found.lines.length }, why: this.why, unsure: this.unsure, kept: !!answer.kept, tries });
    if (this.found && this.player) {
      this.watchAd?.disconnect();
      this.watchAd = new MutationObserver(() => this.apply());
      this.watchAd.observe(this.player, { attributes: true, attributeFilter: ['class'] });
    }
    this.apply();
    if (this.found) { if (this.found.fit === 'length' && !answer.kept) void this.check(run, info); return; }
    // The song goes on meanwhile: found late, its words come up in the middle of it.
    if (this.unsure && tries < AGAIN.length) { await new Promise((r) => setTimeout(r, AGAIN[tries] * 1000)); if (run === this.run && this.settings.on && !this.found) await this.search(run, how.again ? { again: true } : {}, tries + 1); }
  }

  /** Not this song's words: they go at once, and never come back for this video; other words that fit may. */
  private async refuse() {
    if (!this.info || !this.found) return;
    note('refused', { video: this.info.id });
    this.refused = [...this.refused, marksOf(this.found.lines)];
    void saveHand(this.info.id, null);
    await this.searchAnew();
  }
  private async undo() { if (this.info && this.refused.length) { this.refused = this.refused.slice(0, -1); await this.searchAnew(); } }
  /** For the popup. */
  private status(): Status {
    const f = this.found;
    return { video: location.pathname === '/watch', known: !!this.info, song: this.asksHere(), searching: this.searching, found: f && { title: f.title, artist: f.artist, from: f.credit?.name ?? null }, none: !!this.why, nearly: !!this.nearly && !this.found, unsure: this.unsure, refused: !!this.refused.length, own: this.written && !this.ours };
  }
  /** Pressed as `line` was heard: the words go up from there, and do so again the next time. */
  private async begin(line: number) {
    const v = this.player?.querySelector('video');
    if (!this.info || !this.nearly || !v || this.ad()) return;
    const by = shiftAt(this.nearly, line, v.currentTime);
    note('begun', { video: this.info.id, line, by });
    void saveHand(this.info.id, by); this.setNudge(-this.nudge);
    this.found = laid(this.nearly, by); this.why = null; this.unsure = false;
    this.watchAd?.disconnect(); this.watchAd = new MutationObserver(() => this.apply()); this.watchAd.observe(this.player!, { attributes: true, attributeFilter: ['class'] });
    this.lower(); this.apply();
  }
  private async redo() { if (!this.info || !this.nearly) return; await saveHand(this.info.id, null); this.found = null; this.why = 'no copy fits this video'; this.apply(); }

  /** The listener says the film has the lyrics in it, or it was plain to see: ours step aside, now and the next time. */
  private itHasItsOwn(said: 'yes' | 'seen' = 'yes') {
    if (!this.info || this.written) return;
    note('its own words', { video: this.info.id, said });
    this.run++; this.written = true; this.asks = false; this.ours = false; this.found = null; this.nearly = null; this.why = null; this.unsure = false; this.searching = false; this.watchAd?.disconnect();
    void savePainted(this.info.id, said); void saveOurs(this.info.id, false);
    this.apply();
  }
  private itHasNone() { if (!this.info) return; this.asks = false; this.bare = true; void savePainted(this.info.id, 'no'); this.controls.refresh(); }
  /** Mostly no more than a question: a label's notices under a film ("Now playing on ...") come and go like lines, and words taken down by mistake are gone for good. But most films of Chinese songs do carry their lyrics, and twice the same line is worse than one tap to have ours back. */
  private lookForWords() {
    const v = this.player?.querySelector('video');
    if (!this.stage || !this.found || !v || v.paused || v.readyState < 3 || document.hidden || this.written || this.asks || this.bare || this.ours || this.ad()) return;
    const sure = likely(this.found.lines.map((l) => l.text));
    this.watch ??= new Watch(this.found.lines, sure);
    try { if (this.watch.look(v, v.currentTime - this.nudge)) { if (sure) { this.itHasItsOwn('seen'); return; } note('its own words?', { video: this.info?.id }); this.asks = true; this.controls.refresh(); } } catch { /* no picture to read */ }
  }

  /** Our words on a lyric video, or its own again. */
  private async showOurs(on: boolean) {
    if (!this.info || !this.written || this.ours === on) return;
    this.ours = on; void saveOurs(this.info.id, on);
    const run = ++this.run;
    if (on) { this.offered = false; this.controls.refresh(); await this.search(run); return; }
    this.found = null; this.nearly = null; this.why = null; this.unsure = false; this.searching = false; this.watchAd?.disconnect(); this.apply();
  }
  private async itIsASong() {
    if (!this.info || this.sure) return;
    this.sure = true; void saveSure(this.info.id);
    this.why = null; this.button();
    if (this.settings.on) await this.search(++this.run, { again: true }); else this.apply();
  }
  private async searchAnew() {
    const run = ++this.run;
    this.found = null; this.nearly = null; this.why = null; this.searching = true; this.lower(); this.controls.refresh();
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
    const answer = await lookUp({ check: true, info, refused: this.refused, sure: this.sure, captions: { own, auto: pick.track.auto, sung: true, lang: pick.track.lang } });
    if (run !== this.run || !('found' in answer) || answer.found.fit !== 'captions') return;
    this.found = answer.found; this.watch = null;
    if (this.stage) this.stage.setSong({ ...this.stage.song, lines: answer.found.lines });
  }

  private ad = () => !!document.getElementById('movie_player')?.classList.contains('ad-showing');
  /** Past the ad, and the song back in the player: until it is, the player has no captions of the song to give. */
  private async afterAd(run: number) {
    // A tab never shown loads no video at all: nothing to read until the listener comes to it.
    if (document.hidden) await new Promise<void>((r) => { const on = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); } }; document.addEventListener('visibilitychange', on); });
    for (let waited = 0; run === this.run; waited += 400) {
      if (this.ad()) waited = 0;
      else if ((this.player?.querySelector('video')?.readyState ?? 4) >= 2 || waited >= 10_000) return;
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  /** Makes the page what it should be now: the stage up or down. Safe to call at any time. */
  private apply() {
    const small = !!this.player?.classList.contains('ytp-player-minimized') || !!document.querySelector('ytd-app[miniplayer-is-active]');
    const want = !!this.found && this.settings.on && location.pathname === '/watch' && !small;
    // Ads play as YouTube shows them, untouched.
    if (want && !this.ad()) void this.raise(); else this.lower();
    // Nothing of ours will be shown here: what the page has kept of the film goes.
    const idle = !this.settings.on || location.pathname !== '/watch' || (!!this.info && !this.found && !this.searching && !this.unsure);
    if (idle && this.ahead !== false) { this.ahead = false; void ask('ahead', false); }
    this.controls.refresh();
  }
  /** What the page was last told about looking ahead in this video (src/page/ahead.ts); null: nothing yet. */
  private ahead: boolean | null = null;

  private raising = false;
  private async raise() {
    const video = this.player?.querySelector('video');
    if (!video || !this.found || !this.info || this.raising) return;
    const look = this.look();
    if (this.stage) { if (this.stage.look !== look) this.stage.setLook(look); this.stage.setMain(this.settings.main, this.settings.readings); this.stage.setClear(!this.settings.behind); this.stage.offset = this.nudge; return; }
    this.raising = true;
    const run = this.run, found = this.found;
    const named = readTitle(this.info.title, this.info.author);
    const record = await filmOf(this.info.id).catch(() => null);
    if (run !== this.run) { this.raising = false; return; }
    const song: Song = { id: this.info.id, title: found.title, artist: found.artist, lines: found.lines, picture: named.written ? 'written' : named.audio ? 'still' : 'film' };
    try {
      await loadFonts(`${song.title} ${song.artist} ${song.lines.map((l) => l.text + (l.romanized ?? '')).join(' ')}`, (f) => chrome.runtime.getURL(`/fonts/${f}` as any));
      if (run !== this.run || this.stage || !this.settings.on || this.ad()) return;
      this.guessedStill = false;
      const stage: Stage = this.stage = new Stage({ host: this.player!, video, song, look, record, ahead: song.picture === 'film', main: this.settings.main, second: this.settings.readings, clear: !this.settings.behind, matteUrl: chrome.runtime.getURL('/matte.html'), facesUrl: chrome.runtime.getURL('/faces.html' as any), before: this.player!.querySelector('.html5-video-container')?.nextSibling, onDead: () => { note('the stage died'); if (this.stage !== stage) return; this.stage = null; document.documentElement.classList.remove('lv-live'); } });
      this.stage.offset = this.nudge;
      document.documentElement.classList.add('lv-live');
      if (song.picture === 'film') { this.ahead = true; void ask('ahead', true); }
    } catch (e) { console.warn('[lyric video] the stage could not start:', e); note('the stage could not start', { error: String((e as Error)?.stack ?? e) }); this.stage = null; } finally { this.raising = false; }
  }
  /** What was seen is kept for the next time, now and then and when the song stops. */
  private keepFilm() { const s = this.stage; if (s?.record.fresh && s.song.picture === 'film') void saveFilm(s.song.id, s.record).catch(() => {}); }
  private lower() { this.keepFilm(); document.documentElement.classList.remove('lv-live'); const s = this.stage; this.stage = null; this.watch = null; void s?.leave(); }

  /** A "video" that never moves is a cover: it gets a scene of its own. */
  private lookAtPicture() {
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
  /** Everything was reset in the popup: this video starts again as for a new listener, and what was seen of it is not written back. */
  private forget() { if (this.stage) this.stage.record.fresh = false; this.settings = { ...DEFAULTS }; this.run++; this.clear(); void ask('ahead', false); void this.arrive(); }
  private leavePage() { this.controls.close(); }
  private clear() { this.watchAd?.disconnect(); this.ahead = null; this.offered = false; this.lower(); this.found = null; this.nearly = null; this.why = null; this.info = null; this.unsure = false; this.searching = false; this.refused = []; this.sure = false; this.written = false; this.asks = false; this.bare = false; this.ours = false; this.dances = false; this.felt = false; this.controls.unmount(); }
  /** Test build: the state of things whenever it changes, and how smoothly it runs. */
  private keepDiary() {
    addEventListener('error', (e) => { if (/extension/.test(e.filename + (e.error?.stack ?? ''))) note('error', { error: String(e.error?.stack ?? e.message) }); });
    addEventListener('unhandledrejection', (e) => { if (/extension/.test(String(e.reason?.stack))) note('error', { error: String(e.reason.stack) }); });
    let last = '', frames = 0, since = performance.now();
    const tick = () => { frames++; requestAnimationFrame(tick); }; tick();
    setInterval(() => {
      const box = (q: string) => { const r = document.querySelector(q)?.getBoundingClientRect(); return r ? [r.left, r.top + scrollY, r.width, r.height].map(Math.round) : null; };
      const v = this.player?.querySelector('video'), state = { page: location.pathname + location.search, on: this.settings.on, look: this.settings.look, main: this.settings.main, readings: this.settings.readings, nudge: this.nudge, searching: this.searching, found: !!this.found, stage: !!this.stage, ad: this.ad(), paused: v?.paused ?? null, wide: !!document.querySelector('ytd-watch-flexy[theater]'), window: [innerWidth, innerHeight], player: box('#movie_player'), wideArea: box('#full-bleed-container') };
      const now = JSON.stringify(state); if (now !== last) { last = now; note('state', state); }
    }, 500);
    setInterval(() => { const fps = Math.round(frames * 1000 / (performance.now() - since)); frames = 0; since = performance.now(); if (this.stage && !document.hidden) { const v = this.player?.querySelector('video'); note('playing', { sec: v && Math.round(v.currentTime * 10) / 10, fps, line: this.stage.peek() }); } }, 5000);
  }
  /** For the test bench. */
  peek() { return this.stage ? { ...this.stage.peek(), fit: this.found?.fit, look: this.stage.look, pic: this.stage.song.picture, lines: this.found?.lines.length } : { why: this.why, found: !!this.found, ad: this.ad() }; }
}
