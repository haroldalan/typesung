import { defineConfig } from 'wxt';

export default defineConfig({
  webExt: { disabled: true },
  manifest: {
    name: 'Lyric Video for YouTube (working title)',
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    description: 'Play any song on YouTube and it becomes a lyric video, with the words set into the picture.',
    permissions: ['storage'],
    host_permissions: ['https://www.youtube.com/*'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
    web_accessible_resources: [{ resources: ['matte.html', 'matte/*', 'faces.html', 'faces/*', 'fonts/*', 'dict/*'], matches: ['https://www.youtube.com/*'] }],
  },
});
