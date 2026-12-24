// The picture as a coarse map: what is where, in cells.

/** Values over the picture, row by row, y down. */
export interface Grid { data: Float32Array; w: number; h: number }
export const grid = (w: number, h: number): Grid => ({ data: new Float32Array(w * h), w, h });

/** Mean of a grid over a box of the picture (0..1), each cell counted by how much of it is in the box. */
export function over(g: Grid, x: number, y: number, w: number, h: number): number {
  const ax = Math.max(0, x * g.w), bx = Math.min(g.w, (x + w) * g.w), ay = Math.max(0, y * g.h), by = Math.min(g.h, (y + h) * g.h);
  let sum = 0, all = 0;
  for (let j = Math.floor(ay); j < by; j++) for (let i = Math.floor(ax); i < bx; i++) {
    const part = (Math.min(bx, i + 1) - Math.max(ax, i)) * (Math.min(by, j + 1) - Math.max(ay, j));
    if (part > 0) { sum += g.data[j * g.w + i] * part; all += part; }
  }
  return all ? sum / all : 0;
}
