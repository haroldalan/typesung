import type { Box } from './grid';

/** A line to one of our hidden frames, which look at pictures: one finds people (entrypoints/matte), one finds faces (entrypoints/faces). */
export class Looker<T> {
  ready = false;
  failed = false;
  private frame: HTMLIFrameElement;
  private port: MessagePort | null = null;
  private waiting = new Map<number, (answer: T | null) => void>(); private aside = 0;
  private next = 1;
  /** Mean time from a frame going out to its answer, ms. */
  took = 12;
  /** The better finder is at work: it wants whole frames, larger, and every one of them. */
  film = false;
  /** Why it left, if it did. */
  left = '';

  constructor(url: string, private read: (reply: any) => T | null) {
    const f = (this.frame = document.createElement('iframe'));
    f.src = url;
    f.tabIndex = -1;
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;z-index:-1';
    f.onload = () => {
      const ch = new MessageChannel();
      this.port = ch.port1;
      ch.port1.onmessage = (e) => {
        const d = e.data;
        if (d.ready) this.ready = true;
        else if (typeof d.film === 'boolean') { this.film = d.film; this.left = d.why ?? ''; this.took = 12; }
        else if (d.id == null) this.failed = true;
        else { const done = this.waiting.get(d.id); this.waiting.delete(d.id); done?.(this.read(d)); }
      };
      f.contentWindow!.postMessage('lv-port', new URL(url).origin, [ch.port2]);
    };
    document.documentElement.append(f);
  }
  get inFlight() { return this.waiting.size - this.aside; }
  /** `parts`: which parts of the picture `bitmap` holds, one below the other, 0..1. */
  async find(bitmap: ImageBitmap, parts: Box[] = [{ x: 0, y: 0, w: 1, h: 1 }], more: { fresh?: boolean; box?: [number, number, number, number]; /** Of another moment than the one on the stage: it waits its turn, and is not counted. */ aside?: boolean } = {}): Promise<T | null> {
    if (!this.port || !this.ready) { bitmap.close(); return null; }
    const id = this.next++;
    const t0 = performance.now();
    return new Promise((resolve) => {
      if (more.aside) this.aside++;
      const stop = setTimeout(() => { if (this.waiting.delete(id)) { if (more.aside) this.aside--; resolve(null); } }, 1500);
      this.waiting.set(id, (m) => { clearTimeout(stop); if (more.aside) this.aside--; else this.took += (performance.now() - t0 - this.took) * 0.1; resolve(m); });
      this.port!.postMessage({ id, bitmap, parts, ...more }, [bitmap]);
    });
  }
  /** The machine falls behind: the small finder will do. */
  lighter() { this.film = false; this.port?.postMessage({ light: true }); }
  close() { this.port?.close(); this.frame.remove(); this.waiting.forEach((r) => r(null)); this.waiting.clear(); this.ready = false; }
}
