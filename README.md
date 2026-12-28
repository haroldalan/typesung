<div align="center">

<img src="public/icon/128.png" alt="" width="88">

# Typesung

**Play a music video on YouTube. The lyrics go in behind the singer.**

Free and open source · Chrome · Edge · Firefox · No account, no tracking

[![GitHub release](https://img.shields.io/github/v/release/haroldalan/typesung?style=flat-square)](https://github.com/haroldalan/typesung/releases)
[![Discord](https://img.shields.io/badge/Discord-THA%20Studio-5865F2?style=flat-square&logo=discord&logoColor=white)](https://discord.gg/58FpWrA7FK)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue?style=flat-square)](LICENSE)

</div>

<p align="center">
  <img src="assets/demo.gif" alt="Three music videos on YouTube with Typesung on. The Korean title word of APT. fills a pink frame behind Bruno Mars and ROSÉ; a gold Korean line with a small romanized line stands beside aespa in Supernova; then a line in large white type runs around and behind Billie Eilish in a dark room" width="720">
</p>

Most songs on YouTube have a music video, and only some have a lyric video. Typesung makes the second out of the first while you watch. The words are set into the picture as type, in time with the song: behind the singer, beside them, or low in front where there's no other room. If the song is in a script you can't read, there's a romanized line to sing from.

You say yes once, on your first song. After that it happens by itself.

<p align="center"><img src="assets/off-and-on.jpg" alt="The same frame of APT. on YouTube's page twice: without Typesung, and with it, the Korean title word standing behind Bruno Mars' arm and knee with a small romanized line" width="830"></p>

## At a glance

| | |
| :--- | :--- |
| **What it is** | A browser extension for YouTube's website ([youtube.com](https://www.youtube.com)) |
| **What it does** | Finds a song's timed lyrics and sets them into its video, shot by shot, often behind the singer, in colours taken from the picture. Songs in Korean, Japanese, Hindi and other scripts get a small romanized line |
| **Works in** | Chrome, Edge and Firefox 142+, on a computer. Not on phones, and not on YouTube Music |
| **Best on** | Official music videos. Live stages, fancams, dance practices, covers and remixes often have no lyrics that fit, and then the page is left as it was |
| **YouTube account** | Not needed. Signed in, some videos are timed better |
| **Price** | Free, open source (GPL-3.0) |
| **Privacy** | No account, no analytics, no ads. Picture and sound never leave your computer. To find lyrics, the video's id and the song's title and artist go to the lyrics sources, after you say yes. [What is sent where](PRIVACY_POLICY.md) |

---

## Features

### Behind the singer

The words stand in the scene, and people pass in front of them. If you'd rather have no overlap, switch off **Words behind people** and the words are placed beside people wherever there's room.

<p align="center"><img src="assets/behind-people.jpg" alt="Harry Styles' As It Was: large white words across a hall, with the two dancers standing in front of the letters" width="720"></p>

### Set into the film, not laid over it

Every line gets a place made for the shot it falls in. It takes its colour from the picture, changes when the film cuts, and keeps off faces where it can. Once a line is up, it holds still.

<p align="center"><img src="assets/set-into-the-film.jpg" alt="Kenshi Yonezu's Lemon: a Japanese line in white serif letters on the wall of a dark room, a raised hand passing in front of it, with a small romanized line above" width="560"></p>

### Sing along, even if you can't read it

Korean, Japanese, Mandarin, Thai, Russian, Hindi, Tamil and Telugu are set in their own letters, with a small romanized line. Or make the romanized line the big one, with or without the original.

<p align="center"><img src="assets/sing-along.jpg" alt="aespa's Supernova: a Korean line in heavy gold letters over the group on a blue stage, with a small romanized line above it" width="410"> <img src="assets/other-scripts.jpg" alt="Kesariya from Brahmāstra: a Hindi line in heavy Devanagari letters across a market street, with a small romanized line" width="410"></p>

### A song that builds up

It starts small and white. The refrains get the song's one colour, and the end is the largest. Two or three big lines may fill the frame, where the shot has room.

<p align="center"><img src="assets/big-moments.jpg" alt="ROSÉ and Bruno Mars' APT.: the Korean title word fills the whole pink frame behind both singers, with a small romanized line" width="800"></p>

### Two looks

**Poster** is heavy type, for busy songs and ones with a dance beat. **Film** is quieter, for slow ones, often in a serif. **Auto** picks between them, or you can.

<p align="center"><img src="assets/film-look.jpg" alt="Adele's Someone Like You in black and white, with the title words in a white italic serif beside the singer's face" width="800"></p>

### One button in the player

It appears on songs only: on or off, look, words behind people, original or romanized, and timing.

<p align="center"><img src="assets/player-panel.jpg" alt="aespa's Supernova on YouTube's page, with Typesung's panel open above its button at the bottom right: Lyric video, Auto, Poster or Film, Words behind people, Original or Romanized, Romanized beneath, Timing, and where the lyrics came from" width="800"></p>

### And more

- **Wrong lyrics?** "Not this song's lyrics?" takes them down for good on that video, and puts up others if others fit.
- **A video cut differently from the song?** When nothing says how the two line up, press **Now** as you hear a line. It starts from there, this time and the next.
- **Lyric videos are left alone.** Their words are already in the picture.
- **Better the second time.** It remembers where the film cuts and where people stand, so words can be placed better when you play the video again.
- **Songs with only a cover** get a moving background in the cover's colours.
- **Less motion** if your computer is set to reduce it: lines fade instead of moving.

---

## Install

Typesung isn't in the browser stores yet. The listings are being prepared, and the links will be here. Until then, install it from a release:

1. Download the zip for your browser from the [latest release](https://github.com/haroldalan/typesung/releases/latest) and extract it.
2. **Chrome or Edge:** open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, click **Load unpacked** and pick the extracted folder.
3. **Firefox 142+:** open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick `manifest.json` in the extracted folder. Firefox removes temporary add-ons when it restarts.

An extension installed this way doesn't update itself.

## How to use it

<img src="assets/popup.png" alt="Typesung's popup during Kesariya: the song and where its lyrics came from, Look, Words behind people, Main line, Romanized beneath, Exact timing and Storage" width="300" align="right">

1. Open an official music video on [youtube.com](https://www.youtube.com). [APT.](https://www.youtube.com/watch?v=ekr2nIex040) is a good first one. Reload the page if it was open before you installed Typesung.
2. On the first song it says what it sends and to whom, and asks. Press **Turn on**.
3. The words come up as they're sung. That's all.

- **The button in the player's bar** opens the settings while you watch, with timing in steps of 0.1 seconds.
- **The popup** (the extension's icon in the toolbar) has the look and line settings and **Exact timing**, and says what's happening on this video. If a song wasn't recognised as one, press **It is a song** there. **Storage** shows how much is kept, with **Clear cache** and **Reset data**.

<br clear="right">

## What to expect

- **Live stages, fancams, dance practices, covers and remixes** often have no lyrics that fit.
- **Many Hindi film songs** have none that fit yet either.
- **YouTube's own captions are hidden** while Typesung's words are up, translated ones too.
- **Now and then a line touches a face** or is partly hidden.
- **Many Chinese music videos** already show lyrics. Typesung's appear at first, then step aside once those are noticed. On other videos the button asks you.
- **Cantonese songs** may get Mandarin readings, or none.
- **Firefox** is a little less smooth than Chrome, and picks the look from the words alone, not from the beat.
- **Edge and Windows** haven't been tested yet. Edge gets nearly the same build as Chrome. If something is off there, please [say so](https://github.com/haroldalan/typesung/issues/new/choose).

## FAQ

**How do I turn a YouTube music video into a lyric video?**
Install Typesung, open the video and press **Turn on** the first time. If lyrics that fit are found, they appear in the picture as they're sung.

**Are the lyrics always behind the singer?**
No. Each line goes where its shot has room: often behind people, otherwise beside them or low in front.

**Where did YouTube's captions go?**
They're hidden while Typesung's words are up, so the two don't overlap. Switch Typesung off with its button in the player, and they come back.

**Why are there no lyrics on this video?**
Either no lyrics exist that fit its timing, or it doesn't look like a song. The popup says which. For the second, press **It is a song**.

**The words are early or late. What can I do?**
Open the button in the player and use **Timing**. The video remembers it. If you're signed in to YouTube, leave **Exact timing** on in the popup: YouTube Music knows how many videos line up with their songs.

**The lyrics are for another song.**
Press **Not this song's lyrics?** in the player's panel. **Undo** brings them back.

**There are two sets of lyrics on screen.**
The video has its own. Press **Already in the video?** and Typesung's step aside.

**Can I get romanized K-pop or J-pop lyrics on YouTube?**
Yes. The romanized line is on by default beneath Hangul and Japanese. Choose **Romanized** under **Main line** to make it the large one.

**Does it translate lyrics?**
No. It shows the words as they're sung, and how they sound.

**Does it work on my phone, on YouTube Music or in Spotify?**
No, only on YouTube's website on a computer. For Spotify's web player there is [Singable](https://github.com/haroldalan/singable), by the same maker.

**Does it download or change the video?**
No. It draws the words over the player while the video plays. Nothing is saved as a video.

**Does it recognise people?**
No. It finds where people and faces are in the picture, on your computer, so words can stay behind or beside them. It doesn't know who anybody is.

**Will it slow my computer down?**
It works on the picture while the song plays, so it needs more than plain YouTube does. If your computer falls behind, it switches to a lighter way of finding people. You can turn it off with one click.

**Something's wrong.**
Reload the page first. Still wrong? [Open an issue](https://github.com/haroldalan/typesung/issues/new/choose) with the video's address and the time in it.

---

## Privacy

Before you press **Turn on**, and whenever Typesung is switched off, nothing is looked up. After that, only videos that look like songs are:

- The video's id and the song's title and artist go to **YouTube Music** and **Unison**.
- The title and artist go to **LRCLIB** when neither has the song.
- When none of them has lyrics that fit, the title, artist and length go to the maker's server, which asks **NetEase Cloud Music**.
- **SponsorBlock** gets a short code that many videos share, and says which parts of a video aren't music.
- If you're signed in to YouTube, the page asks **YouTube**, with your sign-in, how the video and the song line up. **Exact timing** in the popup turns that off.

Picture and sound never leave your computer. The [privacy policy](PRIVACY_POLICY.md) lists every request and everything that is kept.

## For developers

```bash
git clone https://github.com/haroldalan/typesung.git
cd typesung
npm install
npm run build          # .output/chrome-mv3   (npm run build:firefox, npm run build:edge)
npm test               # unit tests
```

How it works: [ARCHITECTURE.md](ARCHITECTURE.md). In short, the video is redrawn on a WebGL2 canvas over YouTube's player with the words set into it, people and faces are found by small models running in the browser, and each line's place is chosen from a few seconds of film ahead. Contributions are welcome: [CONTRIBUTING.md](CONTRIBUTING.md). Releases: [docs/releasing.md](docs/releasing.md). What changed: [CHANGELOG.md](CHANGELOG.md).

## Support

Found a bug, or a song it got wrong? [Open an issue](https://github.com/haroldalan/typesung/issues/new/choose) or come say hi in the [Discord](https://discord.gg/58FpWrA7FK). If you like what it does, a ⭐ on GitHub helps others find it.

## Credits and licence

Typesung is free software under the [GNU General Public License, version 3](LICENSE). Copyright (c) 2026 Harold Alan.

Lyrics come from YouTube Music, [Unison](https://unison.betterlyrics.org), [LRCLIB](https://lrclib.net) and NetEase Cloud Music, and the player's panel says which. Marked parts of videos come from [SponsorBlock](https://sponsor.ajay.app/), under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). People are found by [Robust Video Matting](https://github.com/PeterL1n/RobustVideoMatting) and MediaPipe. Everything else it carries is listed in [THIRD_PARTY_NOTICES.txt](public/THIRD_PARTY_NOTICES.txt).

The pictures show the extension running on real songs: ROSÉ and Bruno Mars, APT.; aespa, Supernova; Billie Eilish, BIRDS OF A FEATHER; Harry Styles, As It Was; Kenshi Yonezu, Lemon; Adele, Someone Like You; Kesariya, from Brahmāstra. The videos and lyrics belong to their owners, who have no part in Typesung.

Typesung is an independent project, not affiliated with or endorsed by Google LLC, which owns the YouTube trademark.
