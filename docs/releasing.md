# Releasing

A tag does it: `.github/workflows/release.yml` tests, builds for the three browsers, makes a GitHub release and submits to each store that already has a listing.

1. Set `version` in `package.json`, commit it to `main`.
2. `git tag v1.0.0 && git push origin v1.0.0` (the tag must match the version, or the run stops).

To send an existing tag to one store, or to test the keys without uploading: Actions, Build and Release, Run workflow.

## Once, by hand

No store lets a new listing be made this way. Build the zips (`npm run zip`, `npm run zip:firefox`, `npm run zip:edge`, in `.output/`), make each listing on its dashboard, then give the repository the listing's id. Until it has the id, a store is passed over with a warning.

Repository secrets (Settings, Secrets and variables, Actions). The keys belong to the developer accounts, so they are the same ones Singable uses; GitHub doesn't show a secret again, so they have to be pasted from where they were made.

| Store | Of this extension | Of the account |
|:---|:---|:---|
| Chrome | `CHROME_EXTENSION_ID` | `CHROME_CLIENT_ID`, `CHROME_CLIENT_SECRET`, `CHROME_REFRESH_TOKEN`, `CHROME_PUBLISHER_ID` |
| Firefox | `FIREFOX_EXTENSION_ID` (`typesung@haroldalan.github.io`) | `FIREFOX_JWT_ISSUER`, `FIREFOX_JWT_SECRET` |
| Edge | `EDGE_PRODUCT_ID` | `EDGE_CLIENT_ID`, `EDGE_API_KEY` |

The privacy policy's address: Settings, Pages, deploy from `main`, folder `/ (root)`. Then it is at https://haroldalan.github.io/typesung/PRIVACY_POLICY.html. Don't give the stores GitHub's own page of the file: Chrome's crawler times out on it.

## Before a tag

- `npm run typecheck && npm test`
- `node tools/live/fresh.mjs` (Chrome, as a new listener gets it) and `node tools/live/firefox.mjs shots/firefox V9PVRfjEBTI:60`.
- `node tools/live/storage.mjs` when anything new is kept: the popup's Clear cache and Reset data must know it (`src/shared/kept.ts`).
- Firefox is less smooth than Chrome: about 47 frames a second on an M5 Mac, with dips to 14 (2026-12-27). It uses the small people-finder only and doesn't hear the beat.
- Edge is Chrome's build with the Japanese dictionary unpacked (`wxt.config.ts`): its store refuses a package with compressed files in it. Check with `node tools/live/japanese.mjs edge-mv3`. It has not been tried in Edge itself.
