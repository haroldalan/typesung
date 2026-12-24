// Finds the people in a frame. Runs in a hidden frame of our own, so the model and its
// WebAssembly never touch YouTube's page, and no picture leaves the computer.
// In: { id, bitmap, parts } (small copies of parts of a video frame, one below the other, and which parts they are).
// Out: { id, mask } (an ImageBitmap of the whole frame whose alpha is "person").
declare const SelfieSegmentation: any;
type Part = { x: number; y: number; w: number; h: number };

let port: MessagePort | null = null;
let part: Part = { x: 0, y: 0, w: 1, h: 1 };
const W = 256, H = 144;
const canvas = new OffscreenCanvas(W, H), ctx = canvas.getContext('2d')!;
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

// One after the other: two frames that come close together both get their answer. The page never sends more than a few.
let line: Promise<void> = Promise.resolve();
async function run(m: { id: number; bitmap: ImageBitmap; parts: Part[] }) {
  try {
    // The whole picture, or all of its parts: nothing of the shot before is left.
    if (m.parts.length > 1 || m.parts[0].w > 0.99) ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < m.parts.length; i++) {
      part = m.parts[i];
      take.drawImage(m.bitmap, 0, i * H, W, H, 0, 0, W, H);
      await seg.send({ image: given });
    }
    const mask = await createImageBitmap(canvas);
    port!.postMessage({ id: m.id, mask }, [mask]);
  } catch (e) { port!.postMessage({ id: m.id, error: String(e) }); }
  m.bitmap.close();
}

addEventListener('message', (e) => {
  if (e.data !== 'lv-port' || !e.ports[0] || port) return;
  port = e.ports[0];
  port.onmessage = (ev) => { line = line.then(() => run(ev.data)); };
  seg.initialize().then(() => port!.postMessage({ ready: true }), (err: unknown) => port!.postMessage({ error: String(err) }));
});
