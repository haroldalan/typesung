import { expect, it } from 'vitest';
import { romanizeJapanese } from '../src/background/text/japanese';
it('reads Japanese as Japanese', async () => { expect(await romanizeJapanese(['君を愛してる'])).toEqual(['kimi o aishiteru']); }, 30000);
