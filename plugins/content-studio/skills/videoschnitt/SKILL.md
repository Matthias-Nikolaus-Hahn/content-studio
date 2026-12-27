---
name: videoschnitt
description: Schneidet ein Video mit dem eigenen Video Studio. Nimmt eine Rohaufnahme (Screen-Studio-Paket, Ordner mit Spuren oder einzelne Datei) an, transkribiert sie, legt den Rohschnitt an, öffnet das Studio im Browser und hört dem Studio-Chat zu. Command /content-studio:videoschnitt (ohne Angaben, dann fragt ein Fragenkatalog nach neuem oder bestehendem Projekt, Quelle, Marke und Format). Auslöser: „Video schneiden“, „Rohschnitt machen“, „mach daraus ein Video“, „schneid die Aufnahme“, „weiter am Video“.
---

# Videoschnitt mit dem Video Studio

Das Studio rechnet und zeigt, Claude denkt. Alles läuft über das Werkzeug `cli.mjs`; Projektdateien schreibt nur das Werkzeug.

## Ordner

- `<studio>` ist `${CLAUDE_PLUGIN_ROOT}/video`: Werkzeug, Regeln und Videostile. Dort nie etwas ändern oder ablegen, der Ordner wird bei jedem Update ersetzt.
- `<eigenes>` ist `~/.video-studio/eigenes` (Windows: `%USERPROFILE%\.video-studio\eigenes`): eigene Marken, bestätigte Regeln, Looks und Audio. Bleibt bei Updates erhalten.
- `<Marken>` ist `~/Marken` (Windows: `%USERPROFILE%\Marken`): je Marke ein Ordner mit `marke.json`, Logos und Schriften. Das ist die Quelle, auch für andere Werkzeuge. Nur nach Bestätigung etwas schreiben, nie löschen. Steht in den Einstellungen `markenQuellen`, gilt dieser Ordner.
- Einstellungen: `~/.video-studio/einstellungen.json`, darin `ablage` (Ordner der Videoprojekte).

Im Folgenden steht `CLI` für `node "<studio>/werkzeug/cli.mjs"` und `HF` für `node "<umgebung>/node_modules/hyperframes/bin/hyperframes.mjs"`; `<umgebung>` ist `~/.video-studio/umgebung`. In Befehlen immer die vollen Pfade einsetzen. Jeder CLI-Befehl gibt eine JSON-Zeile aus; `ok: false` heißt Fehler, `hinweis` sagt, was zu tun ist.

„Nutzer“ meint in diesen Dateien die Person, mit der du gerade sprichst. Sprich sie mit Du an.

**Vor dem ersten Video:** Fehlt `einstellungen.json`, oder meldet ein Befehl ein fehlendes Programm, erst `${CLAUDE_PLUGIN_ROOT}/skills/einrichten/SKILL.md` lesen und die Einrichtung durchgehen. Danach hier weitermachen.

**Regeln:** Zu jeder Datei in `<studio>/regeln/` kann es unter gleichem Namen eine in `<eigenes>/regeln/` geben. Beide lesen; bei Widerspruch gilt die eigene.

## Sprache

In `~/.studio/einstellungen.json` steht `sprache`. Bei `en` ist alles Englisch, was du der Person sagst oder schreibst: Fragen und Antworten im Dialog, Nachrichten mit `CLI antworten`, Vorschläge. Was hier an Sätzen steht, dann übersetzen. Texte im Video folgen der gesprochenen Sprache.

Vor dem Öffnen des Studios einmal `node "${CLAUDE_PLUGIN_ROOT}/huelle/server/cli.mjs" stand`: Ist `server.veraltet` wahr, läuft noch die Fassung von vor dem Update. Dann den Prozess `server.pid` beenden und `server.start` mit `run_in_background` ausführen.

## Aufruf

Nutzer tippt nur `/content-studio:videoschnitt`, ohne Angaben. Dann **sofort den Fragenkatalog öffnen**, mit dem Werkzeug `AskUserQuestion` (anklickbare Antworten, freier Text über „Other“). Nicht im Fließtext fragen, nichts vorher erklären, keine Schreibweise mit Klammern verlangen. Vor der ersten Frage nur lesen, was die Antworten brauchen (Einstellungen, Projektordner, `CLI marke liste`, neueste Aufnahmen), am besten in einem Zug.

**Frage 1, allein:** „Neues Projekt oder bestehendes?“
- „Neues Projekt“
- „Bestehendes Projekt“

**Bei „Bestehendes Projekt“:** Die Ordner unter `ablage` (aus den Einstellungen) durchsehen, die eine `projekt.json` haben, neueste zuerst. Zweite Frage „Welches Projekt?“ mit den drei neuesten als Antworten, jeweils mit Phase und Datum in der Beschreibung; ältere nennt Nutzer über „Other“. Dann `projekt.json` lesen und bei der Phase einsteigen.

**Bei „Neues Projekt“:** ein Dialog mit drei Fragen auf einmal.
1. **Quelle:** „Welche Aufnahme?“ Als Antworten die bis zu drei neuesten Aufnahmen der letzten Tage aus `~/Movies`, `~/Desktop` und `~/Downloads` (Windows: `Videos`, `Desktop`, `Downloads`): Screen-Studio-Pakete (`.screenstudio`), Ordner mit Videospuren und einzelne Videodateien, mit Datum und Größe in der Beschreibung. Liegt die Aufnahme woanders, gibt Nutzer den Pfad über „Other“ an. Findet sich nichts, als Antworten die drei Quellarten anbieten und danach nach dem Pfad fragen.
2. **Marke:** die Marken aus `CLI marke liste`, dazu „Neue Marke einrichten“. Bei der neuen Marke erst `marke-einrichten.md` durchgehen.
3. **Format:** „Automatisch nach Aufnahme (empfohlen)“, „Querformat 16:9“, „Hochformat 9:16“. Automatisch heißt: 9:16, wenn die einzige Videospur hochkant ist (Handy), sonst 16:9.

Danach mit `phasen/1-import.md` weiter. Bei 9:16 schlägt der Import den Stil `reel` vor (nur Kamera) oder `screencast-kreis` (Bildschirm und Kamera). Vor dem ersten Hochformat-Projekt einer Marke `CLI marke vorschau <marke>`, damit die Bausteine 9:16 da sind.

Nennt Nutzer beim Aufruf schon etwas (einen Pfad, eine Marke, „weiter am Werbevideo“), die Fragen dazu weglassen und nur den Rest fragen.

## Phasen

Je Phase die passende Datei lesen, nicht alle auf einmal:

| Phase in `projekt.json` | Datei |
|---|---|
| (neu) | `phasen/1-import.md` |
| `angelegt` | `phasen/2-vorbereitung.md` |
| `transkribiert` | `phasen/3-rohschnitt.md` |
| `rohschnitt` | `phasen/4-studio.md` |
| `feinschnitt` | `phasen/4-studio.md` (Studio und Lauschen sicherstellen), dann `phasen/5-feinschnitt.md` |
| `farbe` | `phasen/5b-farbe.md` (Nutzer wählt Look und Korrektur, Claude berät) |
| `weitergegeben`, `animation` | `phasen/6-animation.md` |
| `pruefung` | `phasen/7-pruefung.md` |
| `anordnen`, `ton` | `phasen/8-abnahme.md` (Nutzer arbeitet selbst, Abschnitt „Animation und Ton“) |
| `abnahme` | `phasen/8-abnahme.md` |
| `rendern`, `fertig` | `phasen/9-endfassung.md` |

Ab Phase 6 gilt `regeln/animationsregeln.md` aus `<studio>` und, falls vorhanden, aus `<eigenes>`. Animationen baut Claude selbst (Opus); der Prüfer läuft auf Sonnet.

## Die Ereignis-Regel

Der Monitor aus Phase 4 gibt Zeilen von `CLI lauschen` aus. Jede Zeile mit `"art":"chat"` ist **eine Nachricht von Nutzer** aus dem Studio, genau so, als hätte er sie hier ins Terminal geschrieben. Sofort in diesem Zug bearbeiten nach `phasen/5-feinschnitt.md`, nicht nachfragen, ob es losgehen soll. Zeilen mit `"art":"marker"`, `"art":"weitergeben"`, `"art":"feedback"`, `"art":"abnehmen"`, `"art":"feinschnitt"` und `"art":"nachbessern"` ebenso; welche Phasendatei gilt, steht in der Tabelle oben. Die erste Zeile (`"lauschen":…`) ist nur Status.

## Sparsam arbeiten

- Nie mit `sleep` oder Schleifen warten. Lange Befehle (`proxy`, `transkribieren` bei langen Aufnahmen) mit `run_in_background`, das Lauschen als dauerhaften Monitor.
- Unteragenten immer mit ausdrücklichem Modell: Schnitt-Unteragent auf Sonnet.
- Vor längerer Arbeit `CLI status arbeitet --projekt <p> --was "…"`, damit das Studio es zeigt; `CLI antworten` setzt den Status danach wieder auf `wartet`.
