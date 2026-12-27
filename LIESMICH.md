# Content Studio

[English version](README.md)

Videos schneiden und Beiträge für Social Media gestalten, mit Claude Code und in deinem Design. Du wählst bei der Einrichtung, ob du Videos, Beiträge oder beides machen willst.

Du brauchst Claude Code mit eigenem Abo und einen Mac. Windows ist vorbereitet, aber noch nicht erprobt. Für Videos sollten rund 20 GB frei sein.

## Installieren

Schreib in Claude Code, in der App oder im Terminal:

```
Installiere Content Studio von https://github.com/Matthias-Nikolaus-Hahn/content-studio
```

Claude fragt vor dem Installieren um Erlaubnis. Danach eine neue Sitzung starten und `/content-studio:einrichten` eingeben. Claude fragt nach Sprache und Bereichen, prüft, was fehlt, und fragt vor jedem weiteren Installieren.

Ein GitHub-Konto brauchst du nicht. Meldet dein Mac, dass Git oder die „Befehlszeilen-Entwicklertools“ fehlen, stimm der Installation zu und schick den Satz danach noch einmal.

Hast du stattdessen eine ZIP-Datei bekommen, entpack sie und leg den Ordner `content-studio` in deinen Benutzerordner (auf dem Mac der Ordner mit deinem Namen). Lass ihn dort liegen und schreib: „Installiere Content Studio aus dem Ordner content-studio in meinem Benutzerordner.“

### Die Befehle dahinter

Claude führt diese Befehle aus. Das Programm `claude` muss dafür nicht extra installiert sein, die App bringt es mit. Bei einer ZIP-Datei steht statt `Matthias-Nikolaus-Hahn/content-studio` der Pfad zum Ordner.

```bash
"${CLAUDE_CODE_EXECPATH:-claude}" plugin marketplace add Matthias-Nikolaus-Hahn/content-studio
"${CLAUDE_CODE_EXECPATH:-claude}" plugin install content-studio@content-studio-marktplatz
```

Im Terminal kannst du auch selbst `/plugin marketplace add Matthias-Nikolaus-Hahn/content-studio` und danach `/plugin install content-studio@content-studio-marktplatz` in Claude Code eingeben.

## Deine Marke

Hast du eine Datei `…-marke.zip` bekommen, gibt es zwei Wege:

- Im Studio auf „Marken“ gehen, „Markenpaket einspielen“, Datei auswählen.
- In Claude schreiben: „Spiel das Markenpaket aus meinen Downloads ein.“

Hast du keine, hilft dir `/content-studio:marke` beim Anlegen.

## Benutzen

| Befehl | Wofür |
|---|---|
| `/content-studio:videoschnitt` | ein Video schneiden |
| `/content-studio:beitrag` | einen Beitrag anlegen |
| `/content-studio:marke` | Marke einspielen, anlegen oder ändern |
| `/content-studio:einrichten` | Bereich nachrüsten, reparieren |

Das Studio selbst läuft im Browser unter http://localhost:4560, nur auf deinem Rechner.

## Wo deine Sachen liegen

Marken in `~/Marken`, Videos in `~/Videoprojekte`, Beiträge in `~/Beitraege`, Einstellungen in `~/.studio` und `~/.video-studio`. Ein Update ändert dort nichts.

## Aktualisieren

Schreib Claude: „Aktualisiere Content Studio.“ Danach eine neue Sitzung starten. Arbeitest du mit einer ZIP-Datei, lade vorher die neue herunter.

Das Transkribieren läuft auf deinem Rechner. Transkript, einzelne Standbilder und die Texte deiner Beiträge gehen bei der Arbeit an Claude.

## Rechte

Alle Rechte vorbehalten. Du darfst Content Studio für dich und dein Unternehmen nutzen, auch für Videos und Beiträge deiner Kunden. Verkaufen, verändert veröffentlichen oder unter anderem Namen weitergeben darfst du es nur mit Erlaubnis des Anbieters. Für mitgelieferte Teile anderer gelten deren Lizenzen, sie stehen in `plugins/content-studio/LIZENZEN.md`.
