# Phase 9: Endfassung, Lernen, Aufräumen

Gilt in den Phasen `rendern` und `fertig`. Nutzer hat abgenommen; jetzt entsteht das MP4 in Originalqualität.

## 1. Rendern

1. `CLI status arbeitet --projekt <p> --was "Endfassung"`.
2. `CLI rendern --projekt <p>` mit `run_in_background` (nie mit sleep warten). Dauer grob: 1,5 Minuten Video brauchen rund 2,5 Minuten in 1080p, plus rund 15 s je Einblendung; 4K etwa das Dreifache. Die Auflösung wählt das Werkzeug (4K, wenn eine Spur mindestens 2160 Pixel hat). Nur wenn Nutzer es ausdrücklich will: `--aufloesung 1080p` oder `--aufloesung 4k`.
3. Meldet es `Einblendung … endet bei …`: Einblendung mit `CLI einblendung aendern` verschieben oder kürzen, dann neu starten.
4. Schlägt es anders fehl: Fehler im Chat nennen (`CLI antworten`), die Phase bleibt `rendern`, nichts weiter tun.

## 2. Selbstprüfung (höchstens drei Runden)

1. `CLI selbstpruefung --projekt <p>` (prüft `projekt.endfassung.datei`).
2. Jedes Bild aus `bilder` ansehen (Read). An jedem Schnitt: kein Sprung, kein Blitz, keine Spitze in der Welle (Knacken), kein abgeschnittenes Wort. Anfang und Ende: sauberer Einstieg und Ausklang.
3. `probleme` lesen (Lautheit, Spitze, Dauer, zu leises Kapitel).
4. Ist etwas falsch: beheben (Schnittliste, Einblendung), `CLI rendern` noch einmal (Einblendungen, die sich nicht geändert haben, rendert es nicht neu), wieder prüfen. Nach drei Runden nicht weiter schleifen, sondern die offenen Punkte Nutzer nennen.
5. Hören kann Claude nicht. Die Zahlen nennen, nicht behaupten, es klinge gut.

## 3. Fertig melden

`CLI antworten --projekt <p> --text "Fertig: <pfad zur Datei>, <Auflösung>, <Länge>. Lautheit <i> LUFS, Spitze <tp> dBTP. <offene Punkte der Selbstprüfung, falls welche>"` und Nutzer denselben Pfad im Terminal nennen. Die Phase steht nach `rendern` auf `fertig`.

## 4. Lernen

1. `CLI regeln vorschlagen --projekt <p>` liefert das Material: Änderungen am Rohschnitt im Feinschnitt (`schnitt`), alle Marker mit Text (`marker`), was Nutzer im Chat geschrieben hat (`chat`).
2. Daraus höchstens fünf Regeln ableiten, die beim nächsten Video Arbeit sparen. Nur Muster, keine Einzelfälle („Satzenden bekommen 300 ms Luft danach“, nicht „Clip c7 länger“). Ziel je Regel: `schnitt` (Rohschnitt, `<eigenes>/regeln/schnittregeln.md`), `animation` (Einblendungen, `<eigenes>/regeln/animationsregeln.md`) oder `marke` (Geschmack dieser Marke, `<eigenes>/marken/<marke>/geschmack.md`). Vorher in diesen Dateien und in `<studio>/regeln/` nachsehen, ob es die Regel schon gibt.
3. Als JSON-Liste in eine Datei im Notizordner der Sitzung schreiben: `[{ "ziel": "schnitt", "text": "…", "beleg": "c2 und c5 hinten um 0,3 s verlängert" }]`, dann `CLI regeln vorschlagen --projekt <p> --datei <datei>`. Das Werkzeug schreibt die nummerierte Liste in den Studio-Chat.
4. Auf die Antwort warten (Ereignis `chat` oder Nachricht im Terminal). Dann `CLI regeln uebernehmen --projekt <p> --bestaetigt r1,r3 --gestrichen r2`. Nur was er ausdrücklich bestätigt, kommt in die Dateien; Unklares nachfragen.
5. Kurz bestätigen, welche Regel in welcher Datei steht.

## 5. Aufräumen anbieten

Nur anbieten, nicht von selbst tun. Lohnt sich vor allem, wenn der Platz knapp wird.
1. `CLI aufraeumen --projekt <p>` zeigt ohne `--ja`, was wegkäme und wie viel Platz frei wird.
2. Nutzer fragen: Rohmaterial behalten, verschieben (`--nach <ordner>`, zum Beispiel externe Platte) oder löschen (`--quelle-loeschen`)?
3. Erst nach seinem Ja denselben Befehl mit `--ja`. Danach spielt das Studio dieses Projekt nicht mehr ab (Proxys und Arbeitsvideo sind weg); das fertige MP4 bleibt in `export/`.

## `art: chat` in dieser Phase

Meist die Antwort auf die Regelvorschläge (Schritt 4.4). Wünscht Nutzer eine Änderung am fertigen Video: umsetzen (Schnittliste oder Einblendung), dann Schritt 1 bis 3 noch einmal. Die Phase bleibt `fertig`.

## Nachbessern nach der Endfassung

Drückt Nutzer in Phase `fertig` „Feedback speichern“, kommt `art: feedback` mit den offenen Markern, und das Studio hat das Projekt schon zurück in die Abnahme gesetzt. Weiter wie in `phasen/8-abnahme.md` bei `art: feedback`: Marker umsetzen, `CLI entwurf bereit` (Entwurf n+1), Nutzer nimmt ab, dann wird neu gerendert. Die alte Endfassung in `export/` wird dabei überschrieben.

Ein Klick auf den Schritt „Abnahme“ in der Kopfzeile (Phase `fertig`) macht dasselbe ohne Marker und schickt `art: nachbessern`: kurz bestätigen (`antworten --zu <nr>`), nichts umbauen. Nutzer zieht die Bausteine selbst und nimmt wieder ab (`art: abnehmen`), dann neu rendern.
