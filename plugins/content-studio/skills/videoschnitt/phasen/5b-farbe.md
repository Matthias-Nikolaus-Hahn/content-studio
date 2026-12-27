# Phase Farbe (`farbe`)

Nach dem Feinschnitt, vor dem Weitergeben. Nutzer wählt im Studio einen Look (LUT aus `<eigenes>/looks/`) und stellt Stärke, Helligkeit, Kontrast, Sättigung, Gamma und Farbtemperatur ein. Die Werte stehen in `projekt.json` unter `farbe` und wirken nur auf die Kameraspur (Arbeitsvideo, Abnahme, Endfassung). Bildschirmaufnahme und Bausteine bleiben unverändert.

## Wenn Nutzer im Chat nach dem Look fragt

1. `CLI farbe bogen --projekt <ordner>` rechnet `render/farbe-bogen.png`: erste Zeile ohne Look, danach je Look eine Zeile (Reihenfolge in `zeilen` der Ausgabe), Spalten bei 20, 50 und 80 Prozent des Schnitts.
2. Das PNG mit dem Read-Werkzeug ansehen. Auf Hauttöne, Weiß der Wände, Kontrast im Gesicht und den Gesamteindruck achten.
3. Einen Look mit kurzer Begründung empfehlen, gern mit Stärke (oft 60 bis 80 Prozent). Nicht selbst setzen, außer Nutzer sagt es; dann `farbe setzen --look <name> --staerke 0.7`.
4. Einzelne Stelle prüfen: `farbe probe --projekt <ordner> --bei <schnittzeit>` (links ohne, rechts mit) und ansehen.

Eigene Looks: in DaVinci „Generate LUT“, die `.cube`-Datei nach `<eigenes>/looks/` legen. Effekte ohne LUT (Körnung, Vignette) gibt es nicht.

Weiter geht es mit „Weitergeben“ im Studio (Phase `weitergegeben`, dann `phasen/6-animation.md`).
