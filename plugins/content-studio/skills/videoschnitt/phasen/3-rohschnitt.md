# Phase 3: Rohschnitt

1. `CLI status arbeitet --projekt <p> --was "Rohschnitt"`.
2. Lesen: `<studio>/regeln/schnittregeln.md`, falls vorhanden `<eigenes>/regeln/schnittregeln.md`, und `<p>/transkript/takes_packed.md` (Phrasen mit `[start-end]` in Sekunden). `woerter.json` nur für die genauen Wortgrenzen an den Schnittstellen.
3. Vorab-Durchgang: Versprecher, Wiederholungen, mehrere Anläufe, Füllwörter, unsichere Wörter als kurze Liste.
4. **Strategie vorschlagen und warten** (Schnittregeln, Grundsatz 2): vier bis acht Sätze an Nutzer, hier im Terminal. Erst nach seinem Ja weiter.
5. Schnittliste bauen, als JSON-Datei im Scratchpad:
   - Ausgangspunkt darf `CLI schnitt anlegen --projekt <p>` sein (Clips an Pausen ab 1 s, danach `CLI schnitt lesen`), oder Claude baut die Clips direkt aus den Phrasen.
   - Versprecher und Anläufe raus, Kapitel nach Thema, `ansicht` je Clip, `notiz` bei nicht offensichtlichen Entscheidungen.
   - An unklaren Stellen `CLI ansicht <von> <bis> --projekt <p>` und das PNG ansehen.
   - Viele Anläufe: Unteragent auf Sonnet mit `../auftrag-schnitt-unteragent.md`; sein Ergebnis in die Schnittliste übernehmen.
6. `CLI schnitt pruefen --projekt <p> --datei <json>`, Probleme beheben, dann `CLI schnitt schreiben --projekt <p> --datei <json>`. Bei vorhandener Liste vorher `schnitt lesen` und deren `version` mitgeben.
7. Länge des Schnitts nennen (Summe der Clips mit Luft). Weiter mit `4-studio.md`.

## Stil `reel` (Hochformat)

Zuerst `videostile/reel/beschreibung.md` lesen. Zusätzlich zu den Schnittregeln:
- Luft je Schnitt 40 ms (`luftStandardMs: 40` in der Schnittliste), jede Pause raus.
- **Aufhänger:** Aus `takes_packed.md` den stärksten Satz wählen (Ergebnis, Zahl, Widerspruch, Frage) und als ersten Clip in die Liste stellen, auch wenn er später gesprochen wurde. Im Chat sagen, welcher Satz es ist und warum, damit Nutzer ihn tauschen kann.
- Ziel 30 bis 60 s. Wird es länger, im Chat vorschlagen, was wegkann.
- **Ausschnitt:** Ist die Kamera im Querformat, an zwei, drei Stellen mit `CLI ansicht <von> <bis>` prüfen, wo das Gesicht sitzt, und bei Bedarf am Clip `ausschnitt: { x, y: 0.4, zoom: 1 }` setzen. Den Wechsel-Zoom macht der Stil.
- Kapitel: meist eins („Reel“), höchstens drei.
