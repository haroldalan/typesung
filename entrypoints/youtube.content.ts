import { Session } from '../src/content/session';
export default defineContentScript({ matches: ['https://www.youtube.com/*'], runAt: 'document_idle', main() { void new Session().start(); } });
