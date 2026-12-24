// The page script (YouTube's own world) and the content script (ours) talk by window messages.
export const TAG = 'lv-wire';
export interface Ask { tag: typeof TAG; dir: 'ask'; id: number; what: 'info' | 'captions' | 'align'; data?: any }
export interface Reply { tag: typeof TAG; dir: 'reply'; id: number; data: any }
