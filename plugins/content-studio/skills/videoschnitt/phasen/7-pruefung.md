# Phase 7: Prüfung mit frischem Blick

Nur für Entwurf 1. Spätere Entwürfe nach Feedback gehen direkt in die Abnahme.

1. `CLI phase pruefung --projekt <p>` und `CLI status arbeitet --projekt <p> --was "Prüfung"`.
2. Standbilder: `HF snapshot "<p>/animation" --at <je Einblendung start + 0.5, dazu alle 10 s> --output "<p>/pruefung/entwurf-1-bilder"`.
3. Bilder an jedem Schnitt des Arbeitsvideos: `CLI selbstpruefung --projekt <p>` (ohne Endfassung prüft es `animation/assets/schnitt.mp4`; die Lautheit wird dabei nur gemessen, nicht bewertet). Die Pfade aus `bilder` bekommt der Prüfer mit.
4. Einen Unteragenten auf **Sonnet** starten mit dem Auftrag aus `auftrag-pruefer.md` (Platzhalter ersetzen). Er bekommt nicht den Verlauf des Bauens.
5. Er schreibt `<p>/pruefung/entwurf-1.md`. Jeden Punkt lesen: was stimmt, umsetzen (Phase 6, Schritt 3); was nicht stimmt, in derselben Datei unter „Nicht übernommen“ mit einem Satz Begründung vermerken. Eine Runde, keine Schleife.
6. `CLI entwurf bereit --projekt <p>` (Phase `abnahme`, Entwurf 1).
7. `CLI antworten --projekt <p> --text "Entwurf 1 ist fertig: <adresse>/#/projekt/<id>. Marker setzen, dann Feedback speichern, oder direkt abnehmen."` und Nutzer im Terminal denselben Link nennen (`<adresse>` aus `CLI adresse`).
