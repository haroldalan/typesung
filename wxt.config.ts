import { defineConfig } from 'wxt';

export default defineConfig({
  webExt: { disabled: true },
  // No popup of the button's own: only YouTube's tabs are given it (src/background/toolbar.ts).
  hooks: { 'build:manifestGenerated': (_wxt, manifest) => { delete manifest.action?.default_popup; } },
  manifest: ({ mode }) => ({
    // Chrome keeps an extension's worker until its version changes: each test build has one of its own.
    ...(mode === 'devkit' ? { version: `0.1.${Math.floor(Date.now() / 86_400_000)}.${Math.floor((Date.now() % 86_400_000) / 2000)}` } : {}),
    name: 'Typesung \u2013 Turn Music Videos into Lyric Videos',
    short_name: 'Typesung',
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    description: 'Play a song on YouTube and its video becomes a lyric video: the words set into the picture, in time, tucked behind the singer.',
    // The second: the headers of our own requests to YouTube Music (src/background/headers.ts).
    permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['https://www.youtube.com/*', 'https://music.youtube.com/*'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
    web_accessible_resources: [{ resources: ['matte.html', 'matte/*', 'faces.html', 'faces/*', 'fonts/*', 'dict/*'], matches: ['https://www.youtube.com/*'] }],
  }),
});
