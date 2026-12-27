import fs from 'node:fs'; import path from 'node:path'; import { gunzipSync } from 'node:zlib';
import { defineConfig } from 'wxt';

// Edge's store takes no compressed file in a package, and the Japanese dictionary is twelve of them: its build carries them
// unpacked, and kuromoji's loader is told so. If the loader is ever written differently, the build stops.
const plainDict = {
  name: 'plain-dictionary', enforce: 'pre' as const,
  transform(code: string, id: string) {
    const file = /kuromoji[\\/]src[\\/]loader[\\/](Browser)?DictionaryLoader\.js/.exec(id);
    if (!file) return;
    const out = file[1] ? code.replace(/var gz = fflate\.gunzipSync\(new Uint8Array\(arraybuffer\)\);\s*callback\(null, gz\.buffer\);/, 'callback(null, arraybuffer);') : code.replaceAll('.dat.gz"', '.dat"');
    if (out === code) throw new Error(`plain-dictionary: ${id} is not as expected`);
    return { code: out, map: null };
  },
};
/** Unpacks a dictionary file beside WXT's own working files, and says where. */
function unpacked(gz: string): string {
  const to = path.resolve('.wxt/dict', path.basename(gz, '.gz'));
  fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, gunzipSync(fs.readFileSync(gz)));
  return to;
}

export default defineConfig({
  webExt: { disabled: true },
  vite: ({ browser }) => ({ plugins: browser === 'edge' ? [plainDict] : [] }),
  // No popup of the button's own: only YouTube's tabs are given it (src/background/toolbar.ts).
  hooks: {
    'build:manifestGenerated': (_wxt, manifest) => { delete manifest.action?.default_popup; },
    'build:publicAssets': (wxt, files) => {
      // The finder Firefox doesn't use (entrypoints/matte/main.ts): 20 MB.
      if (wxt.config.browser === 'firefox') files.splice(0, files.length, ...files.filter((f) => !/^matte[\\/](litert|rvm)_/.test(f.relativeDest)));
      if (wxt.config.browser === 'edge') for (const f of files) if ('absoluteSrc' in f && f.relativeDest.endsWith('.gz')) Object.assign(f, { absoluteSrc: unpacked(f.absoluteSrc), relativeDest: f.relativeDest.slice(0, -3) });
    },
  },
  // What Mozilla is sent to build the add-on from: no recordings, test browsers or launch material.
  zip: { excludeSources: ['.live/**', '.output/**', '.claude/**', '.github/**', 'shots/**', 'assets/**', 'launch/**', 'usability/**', 'tools/launch/**', 'tools/score/**', '.env*'] },
  manifest: ({ mode, browser }) => ({
    // Chrome keeps an extension's worker until its version changes: each test build has one of its own.
    ...(mode === 'devkit' ? { version: `0.1.${Math.floor(Date.now() / 86_400_000)}.${Math.floor((Date.now() % 86_400_000) / 2000)}` } : {}),
// The name and the summary are in public/_locales: the stores show each visitor their own. Firefox takes 45 characters
    // at most, and its listing's name is set on its dashboard.
    name: browser === 'firefox' ? 'Typesung' : '__MSG_extName__',
    default_locale: 'en',
    short_name: 'Typesung',
    icons: { 16: 'icon/16.png', 32: 'icon/32.png', 48: 'icon/48.png', 128: 'icon/128.png' },
    description: '__MSG_extDescription__',
    // The second: the headers of our own requests to YouTube Music (src/background/headers.ts).
    permissions: ['storage', 'declarativeNetRequestWithHostAccess'],
    host_permissions: ['https://www.youtube.com/*', 'https://music.youtube.com/*'],
    // The page's own world needs Firefox's third manifest; what is sent (PRIVACY_POLICY.md) is declared there: a video's id says what was
    // watched, its title is on the page. The id is for good once the add-on is published.
    ...(browser === 'firefox' ? { browser_specific_settings: { gecko: { id: 'typesung@haroldalan.github.io', strict_min_version: '142.0', data_collection_permissions: { required: ['browsingActivity', 'websiteContent'] } } } } : {}),
    content_security_policy: { extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'" },
    web_accessible_resources: [{ resources: ['matte.html', 'matte/*', 'faces.html', 'faces/*', 'fonts/*', 'dict/*'], matches: ['https://www.youtube.com/*'] }],
  }),
});
