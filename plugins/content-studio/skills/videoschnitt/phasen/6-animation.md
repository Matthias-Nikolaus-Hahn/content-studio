# Phase 6: Arbeitsvideo und Animationen

Auslöser: Ereignis `art: weitergeben` (Phase `weitergegeben`) oder `/content-studio:videoschnitt weiter` in Phase `weitergegeben` oder `animation`.

## 1. Arbeitsvideo
1. `CLI status arbeitet --projekt <p> --was "Arbeitsvideo rechnen"`.
2. `CLI weitergeben-render --projekt <p>` mit `run_in_background` (braucht etwa 70 Prozent der Videolänge). Danach liegen `animation/assets/schnitt.mp4`, `animation/arbeitsvideo.json`, `animation/index.html`; Phase `animation`.
3. `CLI antworten --projekt <p> --zu <nr> --text "Arbeitsvideo steht (<dauer> s). Ich baue jetzt die Einblendungen."`

## 2. Planen
Lesen: `transkript/takes_packed.md`, `animation/arbeitsvideo.json` (Kapitel und Clips in Schnittzeit), `videostile/<stil>/beschreibung.md`, `<eigenes>/marken/<marke>/profil.json` und `geschmack.md`, `regeln/animationsregeln.md` (auch die eigene). Bei Screencasts `CLI klicks --projekt <p>`.

Daraus eine kurze Liste: Bauchbinde, Kapitelkarten, Fokusse (Stil `screencast-kreis`) oder Punch-ins (Stil `sprecher`), freie Einblendungen. Jede mit Startzeit, Dauer und Grund. Die Liste kurz im Studio-Chat zeigen (`CLI antworten --projekt <p> --datei plan.md`, ohne `--zu`) und ohne Rückfrage weitermachen.

## 3. Bauen
- Bausteine: `CLI einblendung neu <baustein> --projekt <p> --start <s> [--dauer <d>] --werte '{"name":"…","rolle":"…"}'`. Felder je Baustein stehen als `data-wert` im Baustein (`bauchbinde`: name, rolle; `kapitelkarte`: nummer, titel; `intro`: titel; `outro`: text, hinweis; `untertitel`: text).
- Fokus: `CLI einblendung neu fokusrahmen --projekt <p> --start <s> --dauer <d> --werte '{"x":0.3,"y":0.3,"b":0.4,"h":0.3}'` (linke obere Ecke, Breite, Höhe als Anteil). Ob der Bereich stimmt, mit `CLI ansicht <von> <bis> --projekt <p> --spur bildschirm` an der Quellzeit prüfen.
- Punch-in: `CLI einblendung neu punch-in --projekt <p> --start <s> [--dauer 3]`.
- Freie Einblendungen: je eine Unteragentin oder ein Unteragent auf Opus, alle in einer Nachricht gestartet, Auftrag nach `regeln/animationsregeln.md`. Danach `CLI einblendung neu frei --name <kurz> --datei <html> --projekt <p> --start <s>`.
- Gab es Fokus oder Punch-in: `CLI weitergeben-render --projekt <p>` noch einmal (Zoom ist im Arbeitsvideo eingebrannt).
- Korrekturen: `CLI einblendung aendern <id> …`, `CLI einblendung entfernen <id> …`. Nie `einblendungen.json` oder Dateien in `animation/` von Hand schreiben, außer beim Entwurf einer freien Komposition vor `einblendung neu frei`.
- Sounds aus der Bibliothek (`sounds/<kategorie>/`, Übersicht mit `CLI sound liste`): `CLI sound setzen --projekt <p> --datei <kategorie/datei.wav>` plus genau eins von `--einblendung <id> [--am ende]` (wandert beim Ziehen mit), `--klicks` (jeder Mausklick aus Screen Studio) oder `--zeit <s>` (Schnittzeit). Dazu `--pegel <dB>` (Standard -12; Klicks eher -16) und `--versatz <s>` (Whoosh etwa -0.15, damit er vor dem Bild kommt). Entfernen: `CLI sound entfernen <id> --projekt <p>`. Die Abnahme spielt sie live, die Endfassung mischt sie ein. Sparsam: ein Sound je Einblendung, nicht jede Einblendung braucht einen. Nie `sounds.json` von Hand schreiben.

## 4. Prüfen lassen, bevor Nutzer es sieht
`HF check "<p>/animation" --json` muss ohne Fehler durchlaufen (Warnungen notieren). Dann weiter mit `phasen/7-pruefung.md`.

## Hochformat 9:16

- Nur Bausteine 9:16 der Marke (`profil.json` unter `bausteine["9:16"]`). Fehlt einer, `CLI marke vorschau <marke>`.
- **Untertitel** baut `weitergeben-render` bei `reel` selbst (Rückgabe `untertitel`). Steht dort `fehler`, den Hinweis ausführen und `CLI untertitel bauen --projekt <p>` aufrufen. Falsch erkannte Wörter (Namen, Fachwörter) im Transkript suchen und mit `CLI untertitel bauen --projekt <p> --ersetzen '{"falsch":"richtig"}'` korrigieren, nicht von Hand in der Komposition.
- **Endkarte:** `CLI einblendung neu outro --projekt <p> --start <dauer − 2.5> --dauer 2.5 --werte '{"text":"…","hinweis":"…"}'`. Text kurz, eine Aufforderung.
- Keine Einblendung in die unteren 30 Prozent (Untertitel) und die oberen 12 Prozent (Bedienelemente der Apps).
- Im Stil `screencast-kreis` im Hochformat gibt es keinen Fokusrahmen; die wichtige Stelle zeigt der Ausschnitt am Clip.

## Warteansicht im Studio
In den Phasen `weitergegeben`, `animation` und `pruefung` sperrt das Studio den Schnitt und zeigt, woran Claude arbeitet (`CLI status arbeitet --was "…"`, also bei jedem größeren Schritt den Status setzen). Drückt Nutzer dort „Doch noch schneiden“, kommt `art: feinschnitt`: die laufende Arbeit an diesem Stand abbrechen, kurz bestätigen, auf das nächste `weitergeben` warten.
