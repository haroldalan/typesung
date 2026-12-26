// Runs in YouTube's own JavaScript world: reads what the player knows and asks it for its captions.
// It changes nothing; what the player is given of the film is copied, to look at what comes next (src/page/ahead.ts). Answers go to our content script only. One thing it asks a site for: how the video lines up
// with its song, which YouTube Music tells only to a listener who is signed in, so it is asked from here, as them.
import { ahead } from '../src/page/ahead';
import { TAG, type Ask } from '../src/shared/wire';
import type { Caption, VideoInfo } from '../src/shared/video';
import { alignIn, type Align } from '../src/shared/align';

export default defineContentScript({
  matches: ['https://www.youtube.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    const player = () => document.getElementById('movie_player') as any;
    // Before YouTube's player is made: from its first piece on.
    const coming = ahead(() => { const p = player(); return p?.classList.contains('ad-showing') ? null : p?.querySelector('video'); });

    function info(): VideoInfo | null {
      const r = player()?.getPlayerResponse?.();
      const d = r?.videoDetails;
      if (!d?.videoId) return null;
      // The page is filled in after the player, and holds the last video's channel until then.
      const owner = (document.querySelector('ytd-watch-metadata ytd-video-owner-renderer') as any)?.data;
      const ownerKnown = !!owner && owner.navigationEndpoint?.browseEndpoint?.browseId === d.channelId;
      const badge = ownerKnown && /VERIFIED_ARTIST/.test(JSON.stringify(owner.badges ?? []));
      return {
        id: d.videoId, title: d.title ?? '', author: d.author ?? '', seconds: Number(d.lengthSeconds) || 0,
        category: r.microformat?.playerMicroformatRenderer?.category ?? null, live: !!d.isLiveContent && !!d.isLive, artistChannel: badge, ownerKnown,
        captions: (r.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? []).map((c: any) => ({ id: c.vssId, lang: c.languageCode, auto: c.kind === 'asr' })),
      };
    }

    // Which captions the player has fetched so far: with captions already on, it has them and will not ask again.
    const fetched: string[] = [];
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name.includes('/api/timedtext')) { fetched.push(e.name); if (fetched.length > 20) fetched.shift(); } }).observe({ type: 'resource', buffered: true }); } catch { /* asked for below */ }

    /** The player loads its own captions; we read its answer, then put its captions back as they were. */
    async function captions(want: { lang: string; auto: boolean }): Promise<Caption[] | null> {
      const p = player();
      if (!p?.setOption) return null;
      // Between an ad and the song nothing is loaded yet: a track asked for now is put on later, for the listener to see.
      if ((p.querySelector('video')?.readyState ?? 4) < 1) return null;
      const before = (() => { try { return p.getOption('captions', 'track'); } catch { return null; } })();
      const wasOn = document.querySelector('.ytp-subtitles-button')?.getAttribute('aria-pressed') === 'true';
      const open = XMLHttpRequest.prototype.open, send = XMLHttpRequest.prototype.send;
      const parse = (text: string): Caption[] | null => {
        try {
          const j = JSON.parse(text);
          return ((j.events ?? []).filter((e: any) => e.segs && !e.aAppend).map((e: any) => ({ start: e.tStartMs / 1000, end: (e.tStartMs + (e.dDurationMs ?? 0)) / 1000, text: e.segs.map((s: any) => s.utf8 ?? '').join(''), ...(e.segs.some((s: any) => s.tOffsetMs) ? { words: e.segs.map((s: any) => ({ start: (e.tStartMs + (s.tOffsetMs ?? 0)) / 1000, text: s.utf8 ?? '' })) } : {}) })));
        } catch { return null; }
      };
      let done!: (v: Caption[] | null) => void;
      const got = new Promise<Caption[] | null>((r) => (done = r));
      const id = info()?.id;
      const wanted = (u: string) => u.includes('/api/timedtext') && new RegExp(`[?&]lang=${want.lang}(?:&|$)`).test(u) && /[?&]kind=asr/.test(u) === want.auto && !/[?&]tlang=/.test(u);
      const had = fetched.findLast((u) => wanted(u) && !!id && new URL(u, location.href).searchParams.get('v') === id);
      if (had) {
        const text = await fetch(had).then((r) => (r.ok ? r.text() : '')).catch(() => '');
        const caps = text ? parse(text) : null;
        if (caps?.length) return caps;
      }
      XMLHttpRequest.prototype.open = function (this: any, _m: string, u: any) { this.__lv = String(u); return open.apply(this, arguments as any); } as any;
      XMLHttpRequest.prototype.send = function (this: any) { if (wanted(this.__lv ?? '')) this.addEventListener('load', () => done(parse(this.responseText))); return send.apply(this, arguments as any); } as any;
      try {
        p.loadModule('captions');
        await new Promise((r) => setTimeout(r, 400));
        p.setOption('captions', 'track', { languageCode: want.lang, ...(want.auto ? { kind: 'asr' } : {}) });
        return await Promise.race([got, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
      } catch { return null; } finally {
        XMLHttpRequest.prototype.open = open; XMLHttpRequest.prototype.send = send;
        try { p.setOption('captions', 'track', wasOn && before?.languageCode ? before : {}); if (!wasOn) p.unloadModule('captions'); } catch { /* the player went away */ }
      }
    }

    /**
     * As YouTube's own page asks: signed with the sign-in this page already holds. It goes to YouTube, where it came from,
     * and nowhere else: neither it nor the signature is passed on, kept or logged. Signed out, nothing is asked.
     */
    async function align(): Promise<{ how: string; align: Align | null }> {
      const id = info()?.id, cfg = (k: string) => (window as any).ytcfg?.get?.(k);
      const held = document.cookie.match(/(?:^|; )(?:SAPISID|__Secure-3PAPISID)=([^;]+)/)?.[1];
      if (!id || !cfg('LOGGED_IN') || !held) return { how: 'signed out', align: null };
      try {
        const at = Math.floor(Date.now() / 1000), sum = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(`${at} ${held} ${location.origin}`));
        const sign = [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join(''), page = cfg('DELEGATED_SESSION_ID');
        const r = await fetch('/youtubei/v1/next?prettyPrint=false', {
          method: 'POST', credentials: 'same-origin', signal: AbortSignal.timeout(4000),
          headers: { 'content-type': 'application/json', authorization: `SAPISIDHASH ${at}_${sign}`, 'x-origin': location.origin, 'x-goog-authuser': String(cfg('SESSION_INDEX') ?? 0), ...(page ? { 'x-goog-pageid': String(page) } : {}) },
          body: JSON.stringify({ context: { client: { clientName: 'WEB_REMIX', clientVersion: '1.20251103.01.00', hl: 'en' } }, videoId: id, playlistId: `RDAMVM${id}`, isAudioOnly: false, enablePersistentPlaylistPanel: true, tunerSettingValue: 'AUTOMIX_SETTING_NORMAL' }),
        });
        if (!r.ok) return { how: `refused ${r.status}`, align: null };
        const j = await r.json(), found = alignIn(j, id);
        return { how: found ? 'found' : JSON.stringify(j).includes('playlistPanelVideoWrapperRenderer') ? 'none for this video' : 'none given', align: found };
      } catch (e) { return { how: `failed: ${(e as Error)?.name}`, align: null }; }
    }

    addEventListener('message', async (e) => {
      const m = e.data as Ask;
      if (e.source !== window || m?.tag !== TAG || m.dir !== 'ask') return;
      const data = m.what === 'info' ? info() : m.what === 'captions' ? await captions(m.data) : m.what === 'align' ? await align() : m.what === 'ahead' ? (m.data ? coming.on() : coming.off()) : null;
      postMessage({ tag: TAG, dir: 'reply', id: m.id, data }, location.origin);
    });
  },
});
