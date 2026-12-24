// Finds the people in a frame. Runs in a hidden frame of our own, so the model and its
// WebAssembly never touch YouTube's page, and no picture leaves the computer.
// In: { id, bitmap } (a small copy of a video frame). Out: { id, mask } (an ImageBitmap whose alpha is "person").
declare const SelfieSegmentation: any;

let port: MessagePort | null = null;
let current: { id: number } | null = null;
const canvas = new OffscreenCanvas(256, 144);
const ctx = canvas.getContext('2d')!;

const seg = new SelfieSegmentation({ locateFile: (f: string) => chrome.runtime.getURL(`/matte/${f}` as any) });
seg.setOptions({ modelSelection: 1, selfieMode: false });
seg.onResults((r: any) => {
  if (!current || !port) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(r.segmentationMask, 0, 0, canvas.width, canvas.height);
  const mask = canvas.transferToImageBitmap();
  port.postMessage({ id: current.id, mask }, [mask]);
});

// One after the other: two frames that come close together both get their answer. The page never sends more than a few.
let line: Promise<void> = Promise.resolve();
async function run(m: { id: number; bitmap: ImageBitmap }) {
  current = { id: m.id };
  const c = document.createElement('canvas');
  c.width = m.bitmap.width; c.height = m.bitmap.height;
  c.getContext('2d')!.drawImage(m.bitmap, 0, 0);
  m.bitmap.close();
  try { await seg.send({ image: c }); } catch (e) { port!.postMessage({ id: m.id, error: String(e) }); }
}

addEventListener('message', (e) => {
  if (e.data !== 'lv-port' || !e.ports[0] || port) return;
  port = e.ports[0];
  port.onmessage = (ev) => { line = line.then(() => run(ev.data)); };
  seg.initialize().then(() => port!.postMessage({ ready: true }), (err: unknown) => port!.postMessage({ error: String(err) }));
});
