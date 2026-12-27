# Content Studio

[Deutsche Fassung](LIESMICH.md)

Edit videos and design social media posts with Claude Code, in your own brand. During setup you choose videos, posts or both.

You need Claude Code with your own subscription and a Mac. Windows is prepared but not tested yet. For videos, about 20 GB should be free.

## Install

Tell Claude Code, in the app or in the terminal:

```
Install Content Studio from https://github.com/Matthias-Nikolaus-Hahn/content-studio
```

Claude asks for permission before installing. Then start a new session and enter `/content-studio:einrichten`. Claude asks for your language and what you want to make, checks what is missing and asks before installing anything else.

You do not need a GitHub account. If your Mac says that Git or the “command line developer tools” are missing, agree to install them and then send the sentence again.

If you received a ZIP file instead, unpack it and put the folder `content-studio` into your home folder (on a Mac, the folder with your name). Leave it there and write: “Install Content Studio from the folder content-studio in my home folder.”

### The commands behind it

Claude runs these commands. You do not have to install the `claude` program separately, the app includes it. With a ZIP file, use the path to the folder instead of `Matthias-Nikolaus-Hahn/content-studio`.

```bash
"${CLAUDE_CODE_EXECPATH:-claude}" plugin marketplace add Matthias-Nikolaus-Hahn/content-studio
"${CLAUDE_CODE_EXECPATH:-claude}" plugin install content-studio@content-studio-marktplatz
```

In the terminal you can also enter `/plugin marketplace add Matthias-Nikolaus-Hahn/content-studio` and then `/plugin install content-studio@content-studio-marktplatz` in Claude Code yourself.

## Your brand

If you received a file named `…-marke.zip`, there are two ways:

- In the studio, open “Brands”, find “Import brand package” and choose the file.
- Tell Claude: “Import the brand package from my downloads.”

If you have none, `/content-studio:marke` helps you create your brand.

## Use

The commands have German names, Claude speaks the language you chose.

| Command | What for |
|---|---|
| `/content-studio:videoschnitt` | edit a video |
| `/content-studio:beitrag` | create a post |
| `/content-studio:marke` | import, create or change a brand |
| `/content-studio:einrichten` | add the other section, repair |

The studio itself runs in your browser at http://localhost:4560, only on your computer.

## Where your files are

Brands in `~/Marken`, videos in `~/Videoprojekte`, posts in `~/Beitraege`, settings in `~/.studio` and `~/.video-studio`. An update changes nothing there.

## Update

Tell Claude: “Update Content Studio.” Then start a new session. If you use a ZIP file, download the new one first.

Transcription runs on your computer. The transcript, single still images and the texts of your posts go to Claude while you work.

## Rights

All rights reserved. You may use Content Studio for yourself and your company, including videos and posts for your own clients. Selling it, publishing modified versions or passing it on under another name requires permission from the provider. Parts by others are covered by their own licenses, listed in `plugins/content-studio/LIZENZEN.md`.
