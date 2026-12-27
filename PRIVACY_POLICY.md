# Privacy policy: Typesung

**Last updated:** December 27, 2026

Typesung is a browser extension that sets a song's lyrics into its music video on YouTube. This page says what it reads, what it keeps, and what it sends where.

There is no account, no analytics and no advertising. One thing goes to a server run by the developer: the title, artist and length of a song that no other source has lyrics for, so that NetEase Cloud Music can be asked. Nothing about you goes with it.

## What it reads

On YouTube's video pages: the video's id, title, channel, length, category and captions, and the picture and sound while it plays. When lyrics are up it also looks at the picture up to about 17 seconds before you see it, in what YouTube has already loaded into your browser: nothing more is asked of YouTube for that. The picture is used to find people and faces, so words can stand behind them and stay off faces, and to notice lyrics that are already part of the video. The sound is used to follow the beat, and to hear whether a song has one to dance to, which decides the lettering. Both happen on your computer. No picture and no sound leaves it, and neither is kept.

Finding faces means finding where a face is. Nobody is recognised.

## What it sends, and to whom

To find lyrics, it asks YouTube Music and Unison, and LRCLIB when neither has the song. When none of them has lyrics that fit, it asks NetEase Cloud Music, through a server run by the developer. SponsorBlock tells it which parts of a video are not music. The first time you play a song it tells you this and asks. Until you press "Turn on", nothing is sent. After that it does this only for videos that look like songs, or that you say are songs, and only while it is switched on. Switched off with its button in the player, it looks up nothing.

| Service | What is sent |
|:---|:---|
| **YouTube Music** (`music.youtube.com`) | The video's id, the song's title and artist as read from the video's title, and then YouTube Music's own id for the song it found. The lyrics are asked for as YouTube Music's Android app, the only one it gives timed lyrics to |
| **YouTube**, as you: only if you are signed in, and "Exact timing" is on | The video's id, sent with your YouTube sign-in, to ask how the video lines up with its song |
| **Unison** (`unison.betterlyrics.org`) | The video's id, and the song's title and artist as read from the video's title |
| **LRCLIB** (`lrclib.net`) | The song's title and artist as read from the video's title, and the name and version of this extension |
| **NetEase Cloud Music** (`music.163.com`), through the developer's server (`spotify-karaoke-translate.uno-worker.workers.dev`, made for [Singable](https://github.com/haroldalan/singable), the developer's other extension; its source is there, in `server`) | Only when none of the above has lyrics that fit: the song's title, artist and length, as read from the video or as YouTube Music gives them. Never the video's id. How the server handles them is said below |
| **SponsorBlock** (`sponsor.ajay.app`) | The first five characters of a scrambled form (SHA-256) of the video's id. Many videos share them: it answers for all of those, and is not told which one you are watching |

A title can be read in more than one way, so each may be asked a few times about one song. No cookies are sent with these, so none of them is told it is you, with one exception.

**The developer's server** passes the title, artist and length on to NetEase, which sees the server's address and not yours, and sends back what NetEase has. The data centre that answered keeps the answer for up to a week (a day when NetEase has nothing), so that the same song need not be asked for again. Nothing about the song is written to a database. The server counts how many requests it gets and how each was answered, without the song or you. To limit how many one listener makes in a minute it uses a scrambled form of your IP address that changes every day; the address itself is not kept.

**Exact timing** is on unless you turn it off in the extension's popup. YouTube Music knows how a video lines up with its song, and tells only a listener who is signed in. So when you are signed in to YouTube, the video's page asks YouTube for it as you, the way YouTube's own pages do, using the sign-in your browser already holds there. The sign-in goes to YouTube only. The extension does not pass it on, keep it or write it down; it keeps only the lyrics with their times put right. Signed out, or with Exact timing off, this is not asked.

Like any web request, each one shows your IP address to the service that receives it. Their own policies apply to what they receive.

## What it keeps

| Data | Where | How long |
|:---|:---|:---|
| Your settings: whether you said yes, on or off, look, whether words may stand behind people, main line, the line beneath it and Exact timing | Your browser's sync storage, which your browser may copy to your other devices | Until you press **Reset data** or remove the extension |
| Lyrics found, by video id | This device | A month; a video with no lyrics, a day. About 300 songs at most, the oldest leaving first. Older ones may be shown if the databases can't be reached |
| For songs you have watched with lyrics on, a rough map of the picture, by video id: when it cuts, where people and faces are, how light it is and what colour. It holds no picture and tells nobody apart. It is used to place the words better the next time | This device | About 6 MB at most, the oldest leaving first |
| For songs heard to have a steady dance beat, a note of that, by video id. It holds no sound | This device | Until you press **Clear cache** or **Reset data**, or remove the extension |
| For Chinese songs, a note that a video was seen to have its own lyrics in the picture, by video id. It holds no picture | This device | Until you press **Clear cache** or **Reset data**, or remove the extension |
| If this device is too slow for the better way of finding people in the picture, a note of that | This device | Acted on for a day, then tried again |
| The timing you set for a video, where you said its song begins, lyrics you said were not the song's, videos you said are songs, videos that have their own lyrics, and those you wanted our words on | This device | Until you undo them, press **Reset data** or remove the extension |

The popup's **Storage** shows how much there is. **Clear cache** clears the lyrics found, the maps and the other notes the extension made by itself. **Reset data** clears everything, your yes included, so it asks again before it looks anything up. Removing the extension removes what is on the device.

## Permissions

| Permission | Why |
|:---|:---|
| `storage` | To keep what is listed above |
| Access to `www.youtube.com` | To read the video's details, draw the words over it, and ask for exact timing |
| Access to `music.youtube.com` | To ask YouTube Music for lyrics |
| `declarativeNetRequestWithHostAccess` | To set the headers of those requests: the Android app's name goes on, and cookies and the extension's own address come off. Only on the extension's own requests to YouTube Music, never on your tabs or any other site |

## Changes and contact

If what is read, kept or sent changes, this page changes first. Questions: open an [issue on GitHub](https://github.com/haroldalan/typesung/issues).
