// The face finder knows upright faces only. For somebody lying down, it is shown the picture on its side.
import type { Box } from './grid';

/** The picture turned a quarter (`way` 1: clockwise), as large as it fits into the same w by h. */
export function onItsSide(v: CanvasImageSource, w: number, h: number, way: number): ImageBitmap {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d')!, k = h / w;
  x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); x.rotate((way * Math.PI) / 2);
  x.drawImage(v, (-w * k) / 2, (-h * k) / 2, w * k, h * k);
  return c.transferToImageBitmap();
}

/** A box found in that, where it is in the picture as it was. Both 0..1. */
export function upright(b: Box, w: number, h: number, way: number): Box {
  const k = h / w, cx = (b.x + b.w / 2 - 0.5) * w, cy = (b.y + b.h / 2 - 0.5) * h, W = (b.h * h) / (w * k), H = (b.w * w) / (h * k);
  return { x: (way * cy) / (w * k) + 0.5 - W / 2, y: (-way * cx) / (h * k) + 0.5 - H / 2, w: W, h: H };
}
