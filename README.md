# Typesung

Play a song on YouTube and its video becomes a lyric video, by itself. The film stays as it was graded; the words are set into it as type, tucked behind the singer where all of a line can still be read, and in front where it could not.

A line gets one place and keeps it while the film cuts beneath it. It moves only if a face ends up under the words, and then once. Verses are set in one size from beginning to end; large type is for the lines the song returns to. Those lines also move: each has an entrance of its own, the next line pushes it out, and they open up further each time they come back. Verses keep still, and so does everything for a listener whose computer asks for less movement.

- **Asks first**: on the first song it says what is sent and to whom. Nothing is looked up before "Turn on". The test build has said yes already.
- **Which videos**: only ones that look like songs are ever looked up, by title and artist. If no lyrics fit the video's timing, YouTube is left as it is. Switched off, nothing is looked up at all.
- **Lyrics**: YouTube Music first, then Unison (by video, then by name), and LRCLIB only when neither will do. A copy of the video's own length is used as it is; any other is fitted to the video's captions; otherwise the makers' own captions.
- **On the device**: finding the people and the faces in the picture, and reading other scripts. No video or sound leaves the browser.
- **When it goes wrong**: "Not this song's lyrics?" takes the words down for good on that video, and puts up others if others fit. A lyrics site that doesn't answer is asked again by itself, three times within a minute and a half; after that, "Search again".
- **Lyric videos** are left alone: their words are in the picture already, so nothing is looked up or drawn. The button offers ours anyway, for that video.
- **Controls**: one button in YouTube's player bar, on songs only. On or off, look, main line (original or romanized) and whether the other stands beneath, timing. The toolbar button's popup has the same settings, says what is happening on the video, and can have a video looked up that doesn't look like a song.

## Work on it

    npm install
    node tools/fonts.mjs            # writes public/fonts
    node tools/faces.mjs            # writes public/faces
    npm run build                   # .output/chrome-mv3
    npm test
    npm run build:devkit            # the build the tools below drive
    npm run try                     # a Chrome window with the test build, to use by hand; a diary of it goes to .live/logs
    node tools/live/driver.mjs .output/chrome-mv3-devkit   # a test Chrome with a profile of its own
    node tools/live/look.mjs <videoId> <second> <shift>    # contact sheet in shots/

    node tools/live/steady.mjs <videoId> [from] [seconds]  # counts how often lines move, change or cover a face

To check the shipping build as a new listener gets it: `node tools/live/fresh.mjs [videoId]`.

`src/stage` draws (WebGL2): `director.ts` decides how large a line is said, `placing.ts` where it stands, `choreo.ts` how it moves. `src/background` finds and times the lyrics, `src/content` watches the page.

YouTube stops serving video to a remote-controlled browser after about a minute, and gives it empty captions. `shift` lays later lyrics over the first minute; caption fitting is covered by `tests/fit.test.ts`.
