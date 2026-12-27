# Phase 2: Vorbereitung

1. `CLI proxy --projekt <p>`: Arbeitskopien und Wellenform (bei 7 Minuten rund eine Minute; ab 5 Minuten Länge mit `run_in_background`).
2. `CLI transkribieren --projekt <p>`: Whisper auf Wortebene. Ausgabe `unsicher` merken.
3. `CLI transkript packen --projekt <p>`: danach steht die Phase auf `transkribiert`.
4. Nutzer kurz melden: Länge, Zahl der Wörter, unsichere Wörter, erste Phrase. Weiter mit `3-rohschnitt.md`.

## Screen Studio: Mauszeiger und Zooms
Feste Regel (`regeln/animationsregeln.md`): Mauszeiger und Zooms aus dem Paket bleiben immer im Video. Nach `proxy` nachsehen, ob die Bildschirmspur in `projekt.json` das Feld `maus` hat; wenn nicht, `CLI maus --projekt <p>`.

Bei Screen-Studio-Paketen zeichnet `proxy` den Mauszeiger von selbst in eine Kopie der Bildschirmspur (`quelle/bildschirm-maus.mp4`); die Zoombereiche aus Screen Studio rechnen `weitergeben-render` und `rendern` ein (im Feinschnitt sind die Zooms noch nicht zu sehen, erst in der Abnahme). Bei Projekten, die vor dem 18.11.2026 importiert wurden: `CLI maus --projekt <p>` holt die Daten aus dem Paket nach, danach `weitergeben-render`. `CLI klicks` liefert Klicks jetzt in echter Spurzeit und als Anteil des Bildschirms.
