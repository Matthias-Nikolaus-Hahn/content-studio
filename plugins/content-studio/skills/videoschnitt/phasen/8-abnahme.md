# Phase 8: Abnahme

Nutzer sieht Entwurf n im Studio live (Arbeitsvideo plus Kompositionen, nicht gerendert). Ereignisse aus dem Monitor:

## `art: marker`
Ein Marker mit `zeit` in Schnittzeit und `entwurf`. Nur bestätigen (`antworten --zu <nr>`, ein Satz), noch nichts umbauen: gesammelt wird bis „Feedback speichern“. Ist es eine Frage, beantworten.

## `art: feedback`
`marker` enthält die Ids der offenen Marker dieses Entwurfs.
1. `CLI status arbeitet --projekt <p> --was "Entwurf <n+1>"`, `CLI marker liste --projekt <p>`.
2. Jeden Marker umsetzen: Einblendung ändern, entfernen oder neu (Phase 6, Schritt 3). Betrifft er den Schnitt selbst („hier zu lang“): Schnittliste ändern (`schnitt lesen|schreiben`), dann `weitergeben-render` und Einblendungen hinter der Stelle um die Differenz verschieben.
3. Je Marker `CLI marker erledigt <id> --projekt <p>`.
4. `HF check "<p>/animation"` ohne Fehler, dann `CLI entwurf bereit --projekt <p>`.
5. `CLI antworten --projekt <p> --zu <nr> --text "Entwurf <n+1> ist fertig: <je Marker ein Satz, was sich geändert hat>"`.

## `art: abnehmen`
Phase ist jetzt `rendern`. Kurz bestätigen (`CLI antworten --zu <nr> --text "Abgenommen, ich rendere die Endfassung."`), dann weiter mit `phasen/9-endfassung.md`.

## `art: chat`
Wie in Phase 5: Zusammenhang ist hier nur `abspielkopf` (Schnittzeit). Wünsche zu Einblendungen sofort umsetzen und mit `entwurf bereit` als neuen Entwurf zeigen.

## Animation und Ton (Phasen `anordnen` und `ton`)
`CLI entwurf bereit` schickt den ersten Entwurf in die Phase `anordnen` (im Studio „Animation“). Kommt ein Entwurf nach Feedback aus der Abnahme, bleibt die Phase `abnahme`. Danach arbeitet Nutzer selbst:
- Animation: Bausteine auf bis zu 5 Bildspuren verschieben, in der Länge ziehen, zwischen Spuren ziehen. Eine höhere Spur liegt im Bild vorne (Feld `spur` in `einblendungen.json`, von Hand mit `einblendung aendern <id> --spur <n>` nur über die CLI).
- Ton: Sounds und Musik aus `<eigenes>/audio/` auf bis zu 3 Tonspuren einfügen, verschieben, Musik kürzen, Pegel setzen (`sounds.json`, Felder `spur`, `dauer`, `einblenden`, `ausblenden`).
- Klang (Reiter „Klang“ in der Ton-Phase): Sprachkette für die Sprachspur an/aus und Stufen (`projekt.json` → `klang`), Hörprobe vorher/nachher, Messwerte. Fragt Nutzer nach dem Klang: `klang messen --projekt <p>` (wichtig: `abstand` Sprache zu Rauschen, übersteuerte Stellen) und `klang probe --projekt <p> --bei <s>`; Stufen erklären, nicht ungefragt setzen. Ducking (Musik unter Sprache −10 dB, aus den Wort-Zeitstempeln) ist an, sobald `klang` im Projekt steht, und wirkt nur in der Endfassung. Standardwerte einer Marke stehen in `profil.json` unter `farbe` und `klang`.
- Abnahme: nur ansehen, Marker, Feedback, abnehmen. Zwischen Animation, Ton und Abnahme wechselt er über die Kopfzeile; Claude bekommt dafür kein Ereignis und muss nichts tun.
- Chat-Nachrichten in diesen Phasen ganz normal bearbeiten. Einblendungen, die er gezogen hat, nicht zurückschieben.

## Zurück in den Feinschnitt
In der Abnahme führt ein Klick auf den Schritt „Feinschnitt“ in der Kopfzeile zurück in den Feinschnitt. Er setzt die Phase selbst zurück und schickt das Ereignis `art: feinschnitt`: nur kurz bestätigen (`antworten --zu <nr>`), nichts umbauen, auf das nächste `weitergeben` warten. Von Hand geht es mit `CLI phase feinschnitt --zurueck --projekt <p>` (aus `farbe`, `weitergegeben`, `animation`, `pruefung`, `anordnen`, `ton`, `abnahme`). Einblendungen und Entwurfszähler bleiben. Gibt er erneut weiter: `weitergeben-render`, dann jede vorhandene Einblendung an der neuen Schnittzeit ausrichten (`einblendung aendern <id> --start …`, Quellzeit über `arbeitsvideo.json` umrechnen), `hyperframes check`, `entwurf bereit`. Keine zweite Prüfung durch den Unteragenten.
