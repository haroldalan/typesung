# Lyric Video for YouTube (working title)

Play a song on YouTube and its video becomes a lyric video, by itself. The film stays; the words are set into it as type, behind the singer where they can be read and in front where they could not.

- **Which videos**: only ones that look like songs are ever looked up, by title and artist. If no lyrics fit the video's timing, YouTube is left as it is.
- **Lyrics**: Unison (by video, then by name) and LRCLIB copies of the video's own length; otherwise a copy fitted to the video's captions; otherwise the makers' own captions.
- **On the device**: finding the people in the picture and reading other scripts. No video or sound leaves the browser.
- **Controls**: one button in YouTube's player bar. On or off, look, romanized line, timing.

## Work on it

    npm install
    node tools/fonts.mjs            # writes public/fonts
    npm run build                   # .output/chrome-mv3
    npm test
    npm run build:devkit            # the build the tools below drive
    node tools/live/driver.mjs .output/chrome-mv3-devkit   # a test Chrome with a profile of its own
    node tools/live/look.mjs <videoId> <second> <shift>    # contact sheet in shots/

To check the shipping build as a new listener gets it: `node tools/live/fresh.mjs [videoId]`.

`src/stage` draws (WebGL2), `src/background` finds and times the lyrics, `src/content` watches the page.

YouTube stops serving video to a remote-controlled browser after about a minute, and gives it empty captions. `shift` lays later lyrics over the first minute; caption fitting is covered by `tests/fit.test.ts`.
