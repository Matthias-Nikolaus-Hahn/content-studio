# Content Studio

Videos schneiden und Beiträge für Social Media gestalten, mit Claude Code und in deinem Design. Du wählst bei der Einrichtung, ob du Videos, Beiträge oder beides machen willst.

Du brauchst Claude Code mit eigenem Abo und einen Mac. Windows ist vorbereitet, aber noch nicht erprobt. Für Videos sollten rund 20 GB frei sein.

## Installieren

In Claude Code nacheinander eingeben, `<quelle>` ist die Adresse, die du bekommen hast (zum Beispiel `name/content-studio`). Du brauchst dafür ein GitHub-Konto mit Zugang und musst auf deinem Rechner bei GitHub angemeldet sein. Klappt das Laden nicht, schreib Claude: „Melde mich bei GitHub an.“

```
/plugin marketplace add <quelle>
/plugin install content-studio@content-studio-marktplatz
```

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

Aktualisieren: `/plugin marketplace update content-studio-marktplatz`, danach Claude Code neu starten.

Das Transkribieren läuft auf deinem Rechner. Transkript, einzelne Standbilder und die Texte deiner Beiträge gehen bei der Arbeit an Claude.
