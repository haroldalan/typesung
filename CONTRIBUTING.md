# Contributing to Typesung

Thanks for helping. Issues, ideas and pull requests are all welcome.

## Reporting a problem

[Open an issue](https://github.com/haroldalan/typesung/issues/new/choose) and pick the form that fits. The video's address, the time in it, your browser and the extension's version (at the bottom of the popup) are what make a problem reproducible.

## Changing the code

Read [ARCHITECTURE.md](ARCHITECTURE.md) first. Three rules matter most:

- Words that are up never move. If a line can't stay where it is, it ends.
- No picture and no sound leaves the browser.
- Nothing is looked up before the listener has said yes. If what is sent or kept changes, [PRIVACY_POLICY.md](PRIVACY_POLICY.md) changes in the same pull request.

```bash
npm install
npm run typecheck
npm test
npm run build          # .output/chrome-mv3
```

Load the build at `chrome://extensions` (Developer mode, then Load unpacked) and try your change on real songs. The tools for filming and scoring it are in [ARCHITECTURE.md](ARCHITECTURE.md#build-it-and-the-tools).

- One fix or feature per pull request.
- Fix the kind of fault, not the one song: say which other videos you tried.
- Add a unit test for what you fix (`tests`). Lyrics in tests are made-up lines or common words, never a song's lyrics.

By contributing you agree that your contribution is released under the [GPL-3.0](LICENSE), and to follow the [code of conduct](CODE_OF_CONDUCT.md).
