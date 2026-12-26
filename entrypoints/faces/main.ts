// Finds the faces in a frame. A hidden frame of its own, beside the one that finds people: the two
// models' WebAssembly can't share a page. No picture leaves the computer.
// In: { id, bitmap, parts } (small copies of parts of a video frame, one below the other, and which parts they are). Out: { id, faces } (boxes, 0..1 of the picture, y down).
declare const FaceDetection: any;

let port: MessagePort | null = null;
let part = { x: 0, y: 0, w: 1, h: 1 };
let faces: { x: number; y: number; w: number; h: number }[] = [];
/** One after the other. A look at the frame on the stage is let go when another such is still at work: a newer one comes at once. One at another moment waits. */
let line: Promise<void> = Promise.resolve(), busy = false;
const canvas = document.createElement('canvas');
const ctx = canvas.getContext('2d')!;

const finder = new FaceDetection({ locateFile: (f: string) => chrome.runtime.getURL(`/faces/${f}` as any) });
// The full-range model: a music video's faces are as often across the room as close up.
finder.setOptions({ model: 'full', selfieMode: false, minDetectionConfidence: 0.5 });
finder.onResults((r: any) => {
  faces.push(...(r.detections ?? []).map(({ boundingBox: b }: any) => ({ x: part.x + (b.xCenter - b.width / 2) * part.w, y: part.y + (b.yCenter - b.height / 2) * part.h, w: b.width * part.w, h: b.height * part.h })));
});

async function run(m: { id: number; bitmap: ImageBitmap; parts: (typeof part)[] }) {
  faces = [];
  const w = m.bitmap.width, h = Math.round(m.bitmap.height / m.parts.length);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  try {
    for (let i = 0; i < m.parts.length; i++) { part = m.parts[i]; ctx.drawImage(m.bitmap, 0, -i * h); await finder.send({ image: canvas }); }
    port!.postMessage({ id: m.id, faces });
  } catch (e) { port!.postMessage({ id: m.id, error: String(e) }); }
  m.bitmap.close();
}

addEventListener('message', (e) => {
  if (e.data !== 'lv-port' || !e.ports[0] || port) return;
  port = e.ports[0];
  port.onmessage = ({ data: m }) => {
    if (!m.aside && busy) { m.bitmap.close(); port!.postMessage({ id: m.id, skipped: true }); return; }
    if (!m.aside) busy = true;
    line = line.then(() => run(m)).then(() => { if (!m.aside) busy = false; });
  };
  // The first frame it sees takes seconds, while the model is compiled: let that be a blank one.
  canvas.width = 256; canvas.height = 144; ctx.fillRect(0, 0, 256, 144);
  finder.initialize().then(() => finder.send({ image: canvas })).then(() => port!.postMessage({ ready: true }), (err: unknown) => port!.postMessage({ error: String(err) }));
});
