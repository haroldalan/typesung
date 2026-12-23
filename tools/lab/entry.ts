// The stage on its own, put into a live YouTube page by tools/lab/lab.mjs, with made-up lines.
import { Stage } from '../../src/stage/stage';
import { loadFonts } from '../../src/stage/fonts';
(globalThis as any).__lab = { Stage, loadFonts };
