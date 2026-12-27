# Content Studio

Edit videos and design social media posts with Claude Code, in your own brand. During setup you choose videos, posts or both.

You need Claude Code with your own subscription and a Mac. Windows is prepared but not tested yet. For videos, about 20 GB should be free.

## Install

Enter these in Claude Code one after the other. `<source>` is the address you received (for example `name/content-studio`). You need a GitHub account with access and have to be signed in to GitHub on your computer. If loading fails, tell Claude: “Sign me in to GitHub.”

```
/plugin marketplace add <source>
/plugin install content-studio@content-studio-marktplatz
```

Restart Claude Code and enter `/content-studio:einrichten`. Claude asks for your language and what you want to make, checks what is missing and asks before installing anything.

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

To update: `/plugin marketplace update content-studio-marktplatz`, then restart Claude Code.

Transcription runs on your computer. The transcript, single still images and the texts of your posts go to Claude while you work.
