// Finds the faces in a frame. A hidden frame of its own, beside the one that finds people: the two
// models' WebAssembly can't share a page. No picture leaves the computer.
// In: { id, bitmap } (a small copy of a video frame). Out: { id, faces } (boxes, 0..1 of the picture, y down).
declare const FaceDetection: any;

let port: MessagePort | null = null;
let current = -1;
let busy = false;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d')!;

const finder = new FaceDetection({ locateFile: (f: string) => chrome.runtime.getURL(`/faces/${f}` as any) });
// The full-range model: a music video's faces are as often across the room as close up.
finder.setOptions({ model: 'full', selfieMode: false, minDetectionConfidence: 0.5 });
finder.onResults((r: any) => {
  const faces = (r.detections ?? []).map(({ boundingBox: b }: any) => ({ x: b.xCenter - b.width / 2, y: b.yCenter - b.height / 2, w: b.width, h: b.height }));
  port?.postMessage({ id: current, faces });
});

async function run(m: { id: number; bitmap: ImageBitmap }) {
  if (busy) { m.bitmap.close(); port!.postMessage({ id: m.id, skipped: true }); return; }
  busy = true;
  current = m.id;
  if (canvas.width !== m.bitmap.width || canvas.height !== m.bitmap.height) { canvas.width = m.bitmap.width; canvas.height = m.bitmap.height; }
  ctx.drawImage(m.bitmap, 0, 0);
  m.bitmap.close();
  try { await finder.send({ image: canvas }); } catch (e) { port!.postMessage({ id: m.id, error: String(e) }); }
  busy = false;
}

addEventListener('message', (e) => {
  if (e.data !== 'lv-port' || !e.ports[0] || port) return;
  port = e.ports[0];
  port.onmessage = (ev) => run(ev.data);
  // The first frame it sees takes seconds, while the model is compiled: let that be a blank one.
  canvas.width = 256; canvas.height = 144; ctx.fillRect(0, 0, 256, 144);
  finder.initialize().then(() => finder.send({ image: canvas })).then(() => port!.postMessage({ ready: true }), (err: unknown) => port!.postMessage({ error: String(err) }));
});
