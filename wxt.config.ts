import { defineConfig } from 'wxt';

export default defineConfig({
  webExt: { disabled: true },
  manifest: {
    name: 'Lyric Video for YouTube (working title)',
    description: 'Play any song on YouTube and it becomes a lyric video, with the words set into the picture.',
    permissions: ['storage'],
    host_permissions: ['https://www.youtube.com/*'],
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
    web_accessible_resources: [{ resources: ['matte.html', 'matte/*', 'fonts/*', 'dict/*'], matches: ['https://www.youtube.com/*'] }],
  },
});
