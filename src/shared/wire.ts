// The page script (YouTube's own world) and the content script (ours) talk by window messages.
export const TAG = 'lv-wire';
/** The hidden player that holds what comes next (src/page/ahead.ts): the page makes it, we look at it. */
export const AHEAD = 'lv-ahead';
export interface Ask { tag: typeof TAG; dir: 'ask'; id: number; what: 'info' | 'captions' | 'align' | 'ahead'; data?: any }
export interface Reply { tag: typeof TAG; dir: 'reply'; id: number; data: any }
