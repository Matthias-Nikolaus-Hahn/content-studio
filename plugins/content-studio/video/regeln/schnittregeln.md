# Schnittregeln für den Rohschnitt

Stand: 18.11.2026. Übernommen und angepasst aus den Produktionsregeln von video-use. Claude liest diese Datei in Phase 3 (Rohschnitt). Bestätigte neue Regeln kommen nach jedem Video unten dazu.

## Grundsätze

1. **Ton zuerst, Bild folgt.** Schnittstellen kommen aus Wortgrenzen und Pausen im Transkript. Bilder (`cli.mjs ansicht`) nur an Stellen, an denen die Entscheidung unklar ist, nie für jede Phrase.
2. **Erst die Strategie, dann der Schnitt.** Vor dem ersten Schreiben der Schnittliste sagt Claude Nutzer in vier bis acht Sätzen, was er vorhat (Aufbau, welche Anläufe, was raus fliegt, Kapitel, ungefähre Länge), und wartet auf ein Ja.
3. **Nichts annehmen.** Erst das Material ansehen (gepacktes Transkript), dann fragen, dann schneiden.
4. **Selbst prüfen, bevor Nutzer es sieht.** `schnitt pruefen` muss ohne Probleme durchlaufen, die Länge wird genannt.

## Feste Regeln (keine Geschmacksfrage)

1. **Nie im Wort schneiden.** Jedes `ein` liegt auf dem `start` eines Wortes, jedes `aus` auf dem `ende` eines Wortes aus `transkript/woerter.json`.
2. **Jeder Schnitt bekommt Luft.** Arbeitsbereich 30 bis 200 ms, Standard 120 ms (`luftVorMs`, `luftNachMs`). Die Wortzeiten von Whisper liegen 50 bis 100 ms daneben, die Luft fängt das auf. Schneller Stil enger, ruhiger Stil weiter.
3. **Nur Wortzeiten, keine Satzzeiten.** Das Transkript ist wortgenau; nie auf Untertitel- oder Satzzeiten zurückgreifen.
4. **Transkript nicht neu erzeugen.** `transkribieren` nur mit `--neu`, wenn sich die Aufnahme geändert hat.
5. **Schreiben nur über das Werkzeug.** `schnitt pruefen`, dann `schnitt schreiben`. Bei `art: konflikt` neu lesen, Änderung auf dem neuen Stand wiederholen, nie mit Gewalt überschreiben.

## Schnitt-Handwerk (Startwerte, Abweichen erlaubt)

- **Pausen:** Pausen ab 1,0 s fliegen raus (Schwelle anpassbar). Pausen ab 0,4 s sind die saubersten Schnittstellen. 0,15 bis 0,4 s nur mit Blick auf `ansicht`. Unter 0,15 s nie schneiden, das ist mitten in der Phrase.
- **Versprecher und Wiederholungen:** Bei mehreren Anläufen derselben Aussage gewinnt der letzte vollständige. Bei vielen Anläufen (ab etwa fünf Stellen mit zwei oder mehr Anläufen) entscheidet ein Schnitt-Unteragent nach `auftrag-schnitt-unteragent.md` im Skill.
- **Füllwörter und Räuspern:** „äh“, „ähm“, „hm“ und Räuspern am Rand einer Phrase raus. Mitten in der Phrase nur, wenn eine Pause davor oder danach den Schnitt sauber macht.
- **Unsichere Wörter:** Wörter mit `p` unter 0,5 nie allein als Versprecher werten. Im Zweifel `ansicht` an der Stelle holen.
- **Höhepunkte erhalten:** Lacher, Pointen, Betonungen bleiben, auch die Reaktion danach.
- **Ton und Bild zusammen denken:** Jeder Schnitt muss auf beiden Spuren funktionieren. Bei Bildschirmaufnahmen nicht mitten in einer Mausbewegung schneiden, die gerade erklärt wird.

## Kapitel und Ansichten

- **Kapitel nach Thema**, nicht nach Länge. Für ein Video von sieben Minuten sind drei bis sieben Kapitel üblich. Namen kurz und sprechend („Einstieg“, „Profil anlegen“, „Fazit“).
- **Ansicht pro Clip** bei Kamera und Bildschirm: die Ansicht des Projektstils als Standard (`kasten` bei Kasten + Screen, sonst `bild-in-bild`). Im Querformat geht je Clip jede Ansicht der Videostile: `kasten` (Kasten + Screen), `kasten-frei` (Kasten, Fläche frei für Animationen), `bild-in-bild` (Kreis), `kamera` (Sprecher), `bildschirm` (Bildschirm); `kamera` für Einstieg, Schluss und persönliche Stellen; `bildschirm`, wenn auf dem Bildschirm viel Kleines zu lesen ist. Mit nur einer Spur immer diese.
- **Notiz am Clip** (`notiz`), wenn eine Entscheidung nicht offensichtlich ist („zweiter Anlauf, erster hatte Versprecher“). Nutzer sieht sie beim Feinschnitt.

## Was nicht funktioniert

- Vorab berechnete Bewertungen oder Punktesysteme für Stellen. Claude entscheidet beim Lesen des Transkripts besser.
- Schneiden, bevor die Strategie bestätigt ist.
- Harte Schnitte ohne Luft.
- Jede Phrase mit `ansicht` prüfen: teuer und unnötig.

## Reels (Hochformat)

- Luft 40 ms, keine Pause über 0,3 s.
- Der erste Clip ist der Aufhänger und endet spätestens nach 2 s; danach muss klar sein, worum es geht.
- Endkarte 2,5 s, letzter Satz davor ohne Abschiedsfloskel.
