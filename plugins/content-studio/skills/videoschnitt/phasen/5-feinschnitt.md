# Phase 5: Feinschnitt begleiten

Jedes Ereignis aus dem Monitor ist eine JSON-Zeile mit `nr`, `art`, `text`, `abspielkopf` (Schnittzeit), `quelle` (Zeit in der Aufnahme), `clip`, `phase`.

## `art: chat`

1. `CLI status arbeitet --projekt <p> --was "<kurz, was du tust>"`.
2. Die Nachricht mit dem Zusammenhang lesen: „hier“ heißt `quelle`, „dieser Clip“ heißt `clip`.
3. Geht es um den Schnitt: `CLI schnitt lesen --projekt <p>`, ändern, als Datei speichern, `schnitt pruefen`, `schnitt schreiben`. Bei `art: konflikt` (Nutzer hat gleichzeitig geschnitten) neu lesen und die Änderung auf dem neuen Stand wiederholen. Das Studio lädt von selbst neu.
4. Ist etwas unklar: `CLI ansicht` an der Stelle, oder im Chat zurückfragen.
5. Immer abschließen mit `CLI antworten --projekt <p> --zu <nr> --text "…"` (kurz: was geändert wurde, wo). Mehrzeilige Antworten über `--datei`. Ohne `--zu` bleibt das Ereignis offen und kommt beim nächsten Lauschen wieder.

## `art: marker`

Ein Marker ist eine Notiz an einer Stelle (`quelle`, Text in `text`, Id in `marker`). Ist er eine klare Anweisung für den Schnitt, umsetzen wie beim Chat und danach `CLI marker erledigt <id> --projekt <p>`. Sonst nur bestätigen. In beiden Fällen `antworten --zu <nr>`. Was ein Marker im jeweiligen Stil bedeutet, steht in `videostile/<stil>/beschreibung.md` (etwa bei `kamera-kasten`: „Kasten zu Vollbild“ und „Vollbild zu Kasten“ heißt Clip dort teilen und die Ansicht wechseln).

## `art: weitergeben`

Nutzer gibt den Feinschnitt frei, das Studio hat die Phase auf `weitergegeben` gesetzt. Weiter mit `phasen/6-animation.md`.

## Regeln

- `--zu <nr>` schließt auch alle kleineren Nummern ab. Mehrere offene Ereignisse also der Reihe nach beantworten, jedes mit seiner eigenen Nummer.
- Nach einem Neustart von `lauschen` (Monitor abgelaufen, Sitzung neu) kommen unbeantwortete Ereignisse noch einmal. Ein Ereignis mit einer `nr`, das du in dieser Sitzung schon bearbeitet hast, nicht ein zweites Mal ausführen, nur mit `antworten --zu <nr>` abschließen.
- Nie `schnittliste.json`, `chat.json`, `marker.json` oder `sitzung.json` von Hand schreiben, nur über `CLI`.
- Neue Erkenntnisse zum Schnitt nicht sofort in die Regeln schreiben; das Lernen kommt am Ende des Videos mit Bestätigung.
