# Sprecher

Für Sprecher- und Erklärvideos nur mit Kamera, Querformat 16:9, eine Spur `kamera`. Gedacht für Kunden ohne Bildschirmaufnahme.

## Beim Schnitt
- Ansicht immer `kamera`. Schnitte dürfen etwas knapper sein als im Screencast, weil kein Bildschirm erklärt wird.
- Punch-in (leichter Bildzoom um `punchIn.zoom`) an betonten Stellen, damit das Bild nicht steht: höchstens `punchIn.hoechstensJeMinute` je Minute, nie zwei direkt hintereinander, ein Punch-in hält bis zum nächsten Schnitt.

## Bei den Einblendungen
- Bauchbinde zu Beginn, Kapitelkarten zwischen den Abschnitten.
- Schlagworte, Listen und Zahlen mit dem Baustein `schlagwort` neben dem Sprecher auf der Seite `schlagwort.seite`, höchstens drei Zeilen, nur Wörter, die im Satz auch fallen.
- Sitzt der Sprecher nicht mittig, die Seite für Schlagworte auf die freie Seite legen.
- Große Wörter (Gegensatz, Aufzählung, Durchgestrichenes) mit `grosswort`, Werte `links` und `rechts` (Wörter mit `|`, ein `-` vorn streicht durch), meist mit `--ebene hinter`.
- Verläufe und Entwicklungen mit `kurve` (Werte `punkte`, `titel`), über die ganze Breite und mit `--ebene hinter`.

## Ebene hinter dem Sprecher
Jede Einblendung (Baustein oder frei gebaut: Text, Icon, Tabelle, Animation) kann mit `--ebene hinter` hinter den Sprecher. Das Studio stellt den Sprecher dafür mit Apple Vision frei (nur macOS) und legt ihn wieder über die Einblendung. Beispiel:
`node werkzeug/cli.mjs einblendung neu grosswort --projekt <p> --start 12.4 --dauer 3 --ebene hinter --werte '{"links":"Ideen","rechts":"-Geld|-Zeit"}'`
Umschalten: `einblendung aendern <id> --ebene vorne|hinter`.
