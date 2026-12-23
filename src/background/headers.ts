// YouTube Music turns away requests that carry an extension's Origin, and gives timed lyrics only to
// its Android app. These rules, taken from Singable, touch this extension's own background requests to
// music.youtube.com and nothing else: never a tab, never another extension. No cookie ever goes along.
export const ANDROID_MARK = 'lv_client=android';
const ANDROID_UA = 'com.google.android.apps.youtube.music/7.21.50 (Linux; U; Android 12; en_US; Pixel 6) gzip';
const WEB = 101, ANDROID = 102;

let ready: Promise<void> | null = null;
/** Once per worker; again after a failure. */
export function headerRules(): Promise<void> {
  if (typeof chrome === 'undefined' || !chrome.declarativeNetRequest) return Promise.resolve();
  return (ready ??= (async () => {
    const off = (header: string) => ({ header, operation: 'remove' as chrome.declarativeNetRequest.HeaderOperation });
    const rule = (id: number, urlFilter: string, more: chrome.declarativeNetRequest.ModifyHeaderInfo[]): chrome.declarativeNetRequest.Rule => ({
      id, priority: id === ANDROID ? 2 : 1,
      action: { type: 'modifyHeaders' as chrome.declarativeNetRequest.RuleActionType, requestHeaders: [off('origin'), off('referer'), off('cookie'), ...more] },
      condition: { urlFilter, tabIds: [-1], initiatorDomains: [chrome.runtime.id], resourceTypes: ['xmlhttprequest', 'other'] as chrome.declarativeNetRequest.ResourceType[] },
    });
    await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [WEB, ANDROID], addRules: [
      rule(WEB, '||music.youtube.com/youtubei/', []),
      rule(ANDROID, `||music.youtube.com/youtubei/*${ANDROID_MARK}`, [{ header: 'user-agent', operation: 'set' as chrome.declarativeNetRequest.HeaderOperation, value: ANDROID_UA }]),
    ] });
  })().catch((e) => { ready = null; throw e; }));
}
