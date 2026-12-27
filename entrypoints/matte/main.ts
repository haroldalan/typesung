// Finds the people in a frame. Runs in a hidden frame of our own, so the models and their
// WebAssembly never touch YouTube's page, and no picture leaves the computer.
// Two finders: a small one, there at once and on every machine, and a better one that remembers the frames before (film.ts), where it can run.
// In: { id, bitmap, parts, fresh, box? } (small copies of parts of a video frame, one below the other, and which parts they are; with a `box`: one copy of
// the whole frame, for the better finder, and where in it the picture is). Or { light: true }: the machine is falling behind, the small one will do.
// Out: { id, mask, fine } (an ImageBitmap of the whole frame whose alpha is "person"; fine: from the better one), and { film } when that comes or goes.
import { film, type Film } from './film';
import { Trust, type Verdict } from './trust';
declare const SelfieSegmentation: any;
type Part = { x: number; y: number; w: number; h: number };
type Ask = { id: number; bitmap: ImageBitmap; parts: Part[]; fresh?: boolean; aside?: boolean; box?: [number, number, number, number] };

let port: MessagePort | null = null;
let part: Part = { x: 0, y: 0, w: 1, h: 1 };
const W = 256, H = 144;
const canvas = new OffscreenCanvas(W, H), now = canvas.getContext('2d')!;
/** For a look at another moment than the one on the stage. */
const other = new OffscreenCanvas(W, H), then = other.getContext('2d')!; let ctx = now;
const one = new OffscreenCanvas(W, H), own = one.getContext('2d')!;
const given = document.createElement('canvas'), take = given.getContext('2d')!;
given.width = W; given.height = H;

const seg = new SelfieSegmentation({ locateFile: (f: string) => chrome.runtime.getURL(`/matte/${f}` as any) });
seg.setOptions({ modelSelection: 1, selfieMode: false });
seg.onResults((r: any) => {
  // What is known of the rest of the picture stays. A part fades out where it ends inside the picture, so that no seam shows.
  const at = [part.x * W, part.y * H, part.w * W, part.h * H] as const, soft = 0.16;
  const fade = own.createLinearGradient(0, 0, W, 0);
  fade.addColorStop(0, part.x > 0.01 ? 'rgba(0,0,0,0)' : '#000'); fade.addColorStop(soft, '#000');
  fade.addColorStop(1 - soft, '#000'); fade.addColorStop(1, part.x + part.w < 0.99 ? 'rgba(0,0,0,0)' : '#000');
  own.globalCompositeOperation = 'copy'; own.fillStyle = fade; own.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'destination-out'; ctx.drawImage(one, ...at);
  own.globalCompositeOperation = 'source-in'; own.drawImage(r.segmentationMask, 0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(one, ...at);
});

/** The small one, on the parts, or on a whole frame meant for the other. */
async function small(m: Ask) {
  // The whole picture, or all of its parts: nothing of the shot before is left.
  if (m.box || m.parts.length > 1 || m.parts[0].w > 0.99) ctx.clearRect(0, 0, W, H);
  const parts = m.box ? [{ x: 0, y: 0, w: 1, h: 1 }] : m.parts, [bx, by, bw, bh] = m.box ?? [0, 0, 1, 1], { width: w, height: h } = m.bitmap;
  for (let i = 0; i < parts.length; i++) {
    part = parts[i];
    if (m.box) take.drawImage(m.bitmap, bx * w, by * h, bw * w, bh * h, 0, 0, W, H); else take.drawImage(m.bitmap, 0, i * H, W, H, 0, 0, W, H);
    await seg.send({ image: given });
  }
}

let better: Film | null = null, trust = new Trust();
const count = new OffscreenCanvas(32, 18), tally = count.getContext('2d', { willReadFrequently: true })!;
/** How much of the picture is people, and whether there was a red spot: no number at all. */
function people(m: CanvasImageSource): { share: number; bad: boolean } {
  tally.globalCompositeOperation = 'copy'; tally.drawImage(m, 0, 0, 32, 18);
  const d = tally.getImageData(0, 0, 32, 18).data; let share = 0, bad = false;
  for (let i = 0; i < d.length; i += 4) { share += d[i + 3]; if (d[i] > 60) bad = true; }
  return { share: share / (255 * 32 * 18), bad };
}
/** For the day: a machine that was too slow is not made to try with every song. */
const LATER = 'matte:slow', DAY = 86_400_000;
function drop(why: Verdict | 'asked' | 'failed') {
  if (!better) return;
  const gone = better; better = null; try { gone.close(); } catch { /* the card has gone, and it with it */ }
  if (why === 'slow') void chrome.storage?.local.set({ [LATER]: Date.now() });
  port!.postMessage({ film: false, why });
}
async function fine(m: Ask): Promise<ImageBitmap | null> {
  try {
    const t = performance.now(), mask = await better!.see(m.bitmap, m.box!, !!m.fresh);
    let said = trust.took(performance.now() - t);
    if (said === 'keep' && trust.due) {
      const { share, bad } = people(mask); let less = 0;
      if (share <= 0.002 && !bad) { await small(m); less = people(canvas).share; }
      said = trust.saw(share, () => less, bad);
    }
    if (said === 'forget') better!.forget(); else if (said !== 'keep') drop(said);
    if (said === 'broken') { mask.close(); return null; }
    return mask;
  } catch { drop('failed'); return null; }
}

// One after the other: two frames that come close together both get their answer. The page never sends more than a few.
let line: Promise<void> = Promise.resolve();
async function run(m: Ask) {
  try {
    let mask = m.box && better ? await fine(m) : null; const good = !!mask;
    if (!mask) { ctx = m.aside ? then : now; try { await small(m); mask = await createImageBitmap(ctx.canvas); } finally { ctx = now; } }
    port!.postMessage({ id: m.id, mask, fine: good }, [mask]);
  } catch (e) { port!.postMessage({ id: m.id, error: String(e) }); }
  m.bitmap.close();
}

addEventListener('message', (e) => {
  if (e.data !== 'lv-port' || !e.ports[0] || port) return;
  port = e.ports[0];
  port.onmessage = (ev) => { line = line.then(() => (ev.data.light ? drop('asked') : run(ev.data))); };
  seg.initialize().then(async () => {
    port!.postMessage({ ready: true });
    // Firefox 162 stands still, page and all, for as long as it takes to make the other ready: longer than 16 s.
    if (import.meta.env.FIREFOX) return;
    // The small one is at work by now. The other takes some seconds to be made ready, and then takes over.
    const slow = (await chrome.storage?.local.get(LATER))?.[LATER];
    if (typeof slow === 'number' && Date.now() - slow < DAY) return;
    better = await film().catch(() => null);
    if (better) { trust = new Trust(); port!.postMessage({ film: true }); }
  }, (err: unknown) => port!.postMessage({ error: String(err) }));
});
