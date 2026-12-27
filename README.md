# Typesung

Play a song on YouTube and its video becomes a lyric video, by itself, as if somebody had sat down with the film and set type into it.

Words come as they are sung, a breath at a time. Each breath is laid out for the shot it falls in: beside the singer, on both sides of them, right across the frame behind them, or low in front where there is no other room, and off faces wherever they are found. People pass in front of the words, unless they are asked to keep clear. The words stand still, and glide after the camera only when it really goes somewhere; they are lit by what is behind them, and are coloured from the shot itself, light or dark as it needs. When the film cuts, they are laid out again for the next shot. Every song has a type, a way of moving and a way of colouring of its own, and loud lines are set larger than spoken ones. A song with only a cover gets a slow field of the cover's colours to stand in. For a listener whose computer asks for less movement, words only fade. A song is told as a whole: it begins small and white, its one colour is kept for the refrains, it is largest at the end, and two or three moments, where there is room for them, take the frame.

- **Asks first**: on the first song it says what is sent and to whom. Nothing is looked up before "Turn on". The test build has said yes already.
- **Which videos**: only ones that look like songs are ever looked up, by title and artist. If no lyrics fit the video's timing, YouTube is left as it is. Switched off, nothing is looked up at all.
- **Lyrics**: YouTube Music first, then Unison (by video, then by name), and LRCLIB only when neither will do. A copy of the video's own length is used as it is; any other is fitted to the video's captions; otherwise the makers' own captions.
- **On the device**: finding the people and the faces in the picture, and reading other scripts. No video or sound leaves the browser.
- **People in front of the words**: two finders (`entrypoints/matte`). A small one, MediaPipe's, is there at once and on every machine, but knows only the frame it sees, so its outlines tremble. After a moment [Robust Video Matting](https://github.com/PeterL1n/RobustVideoMatting) takes over, which remembers the frames before; it is made to forget at each cut. It needs WebGPU. Where it is slow, fails or sees nobody, or the stage falls behind, the small one takes back the work (`trust.ts`).
- **When it goes wrong**: "Not this song's lyrics?" takes the words down for good on that video, and puts up others if others fit. A lyrics site that doesn't answer is asked again by itself, three times within a minute and a half; after that, "Search again".
- **Exact timing**: a music video is often the song with a scene before it or a verse cut. YouTube Music knows how the two line up, and tells a signed-in listener. The page asks as them (`entrypoints/page.content.ts`), and the album's lyrics are laid where the video plays them (`src/shared/align.ts`). On unless switched off in the popup; signed out, the rules above decide.
- **The most watched videos**: how these line up is carried along (`src/background/lineups.json`), so nobody need be signed in and the page isn't asked. Ids and times only, no lyrics. Lyrics can also be timed to another recording than the video plays: where separate listens to a video agreed that they are, all lines are shifted by as much (`tools/score/heard.json`), but only for the very copy that was heard. `node tools/lineups.mjs` writes the file from that and from `tools/score/lineup.json`, which YouTube Music answered to a signed-in listener. `tools/score/timing.ts` says how far off the words are without it.
- **A scene before the song**: where YouTube Music doesn't say, SponsorBlock's volunteers often have: they mark the parts of a music video that are not music. If what is left is as long as a copy of the song, and closer to it than the whole video is, the lyrics are laid around those parts (`src/shared/marked.ts`). This goes before a copy as long as the video when more than 3 s are marked: such copies are often the album's times filed under the video's length. The data is [SponsorBlock](https://sponsor.ajay.app/)'s, used under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): free of charge only, and with credit, unless its maker agrees otherwise.
- **Lyric videos** are left alone: their words are in the picture already, so nothing is looked up or drawn. The button offers ours anyway, for that video.
- **A plan for each video**: while a song plays, a coarse map of the film is kept (`src/stage/record.ts`): when it cuts, where people and faces are, its light, the camera's way. The next time, every line's place is chosen before it comes (`src/stage/plan.ts`), good for as long as the line is up, and lines begin, end and part on the film's own cuts. On a first watch a scout goes ahead (`src/stage/scout.ts`): the pieces of video YouTube's player gives the browser are copied into a hidden second player (`src/page/ahead.ts`), which looks at the film some seconds before it is shown, where words are to come and nothing is known yet. It asks YouTube for nothing, and steps back when the stage falls behind. Words that are up are never moved, planned or not: where they can't stay they end, and those still to be sung get a place of their own.
- **Lyrics painted into the film**: a title doesn't always say so. While the words are up, three frames a line are looked at (`src/stage/painted.ts`): strokes that hold through a line and change with the next, in one place, sharp above and below, may be lyrics. (Films of Chinese songs mostly carry them, small and in short lines of their own: there the film is looked at by the clock instead, fewer strokes will do, and ours step aside by themselves until "Show ours anyway".) Elsewhere they may as well be a label's notices ("Now playing on ..."), so nothing is taken down: a dot on the button leads to the question, and ours step aside on "Yes, hide ours". Words that move with the scene can't be told this way; the ones met are listed there, and "Already in the video?" does it by hand.
- **Cut differently, and nothing says how**: no captions, no sign-in. The song's lyrics are offered all the same: press Now as a line is heard, and they are laid from there, this time and the next (`src/shared/byhand.ts`).
- **One style to a song**: slowly sung, spare songs get a film's lettering, the others a poster's. Words don't tell how a song moves, so its drums are listened to as well (`src/stage/ears.ts`): where they come evenly, low and high, it is a poster's song too, unless its words are very slow. That is settled in the first seconds, while no words are up, or kept for the next time. Nothing that is heard leaves the page.
- **Controls**: one button in YouTube's player bar, on songs only. On or off, look, whether words may stand behind people or keep clear of them, main line (original or romanized) and whether the other stands beneath, timing. The toolbar button's popup has the same settings, says what is happening on the video, and can have a video looked up that doesn't look like a song.

## Work on it

    npm install
    node tools/fonts.mjs            # writes public/fonts
    node tools/faces.mjs            # writes public/faces
    node tools/matte.mjs            # writes public/matte's runtime, and checks its model
    node tools/licenses.mjs         # writes public/THIRD_PARTY_NOTICES.txt
    npm run build                   # .output/chrome-mv3
    npm test
    npm run build:devkit            # the build the tools below drive
    npm run try                     # a Chrome window with the test build, to use by hand; a diary of it goes to .live/logs
    node tools/live/driver.mjs .output/chrome-mv3-devkit   # a test Chrome with a profile of its own
    node tools/live/look.mjs <videoId> <second> <shift>    # contact sheet in shots/

    node tools/live/reel.mjs <dir> <videoId>:<from>:<seconds> ...  # films it as it plays: an mp4 and a contact sheet of each
    node tools/live/steady.mjs <videoId> [from] [seconds]  # counts how often lines move, change or cover a face

To check the shipping build as a new listener gets it: `node tools/live/fresh.mjs [videoId]`.

`src/stage` draws (WebGL2): `cards.ts` cuts the lyrics into breaths, `director.ts` says which are loud, how the song builds up and which two or three moments are its great ones, `kits.ts` gives the song its type and manner, `eyes.ts` and `track.ts` watch the picture and the camera, `compose.ts` lays a card out in the shot, `plan.ts` does so for all the time it is up when the film is known, `ink.ts` colours it, `choreo.ts` moves it, `stage.ts` puts it together. `src/background` finds and times the lyrics, `src/content` watches the page.

YouTube stops serving video to a remote-controlled browser after about a minute, and gives it empty captions. `shift` lays later lyrics over the first minute; caption fitting is covered by `tests/fit.test.ts`.

## Licence

Copyright (c) 2026 Harold Alan. Typesung is free software under the [GNU General Public License, version 3](LICENSE), as it carries Robust Video Matting, which is. What else it carries, each part under its own licence, is in `public/THIRD_PARTY_NOTICES.txt`.
