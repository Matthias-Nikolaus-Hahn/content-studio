# Content Studio

Videos schneiden und Beiträge für Social Media gestalten, mit Claude Code und in deinem Design. Du wählst bei der Einrichtung, ob du Videos, Beiträge oder beides machen willst.

Du brauchst Claude Code mit eigenem Abo und einen Mac. Windows ist vorbereitet, aber noch nicht erprobt. Für Videos sollten rund 20 GB frei sein.

## Installieren

In Claude Code nacheinander eingeben:

```
/plugin marketplace add Matthias-Nikolaus-Hahn/content-studio
```

```
/plugin install content-studio@content-studio-marktplatz
```

Ein GitHub-Konto brauchst du dafür nicht. Meldet dein Mac, dass Git oder die „Befehlszeilen-Entwicklertools“ fehlen, stimm der Installation zu und gib den ersten Befehl danach noch einmal ein.

Hast du stattdessen eine ZIP-Datei bekommen, entpack sie und leg den Ordner `content-studio` in deinen Benutzerordner (auf dem Mac der Ordner mit deinem Namen). Lass ihn dort liegen und nimm als ersten Befehl `/plugin marketplace add ~/content-studio`.

Claude Code neu starten und `/content-studio:einrichten` eingeben. Claude fragt nach Sprache und Bereichen, prüft, was fehlt, und fragt vor jedem Installieren.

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

Schreib Claude: „Aktualisiere Content Studio.“ Danach Claude Code neu starten. Arbeitest du mit einer ZIP-Datei, lade vorher die neue herunter.

Das Transkribieren läuft auf deinem Rechner. Transkript, einzelne Standbilder und die Texte deiner Beiträge gehen bei der Arbeit an Claude.

## Rechte

Alle Rechte vorbehalten. Du darfst Content Studio für dich und dein Unternehmen nutzen, auch für Videos und Beiträge deiner Kunden. Verkaufen, verändert veröffentlichen oder unter anderem Namen weitergeben darfst du es nur mit Erlaubnis des Anbieters. Für mitgelieferte Teile anderer gelten deren Lizenzen, sie stehen in `plugins/content-studio/LIZENZEN.md`.
