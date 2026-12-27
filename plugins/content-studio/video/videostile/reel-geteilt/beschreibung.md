# Geteilt oben / unten

Hochformat 9:16, zwei Hälften: oben die Bildschirmaufnahme (oder B-Roll), unten die Kamera. Die Untertitel sitzen auf der Trennlinie. Braucht die Spuren `bildschirm` und `kamera`.

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz kommt als erster Clip, danach der Rest in gesprochener Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), Pausen und Füllsätze raus.
- Länge: Ziel 30 bis 60 s.
- **Bildschirm-Ausschnitt:** oben ist nur ein Querstreifen von 9:8 zu sehen. Am Clip `bildschirm.ausschnitt` auf die Stelle setzen, über die gerade gesprochen wird, mit `zoom` 1.5 bis 2.5.
- `reel.oben` auf `kamera` stellen dreht die Hälften. `reel.teilung` 0.6 gibt dem oberen Teil mehr Platz.

## Bei den Einblendungen
- Untertitel automatisch, Mitte bei `reel.untertitel.mitte` (Trennlinie).
- Nichts in die oberen 12 Prozent und nichts außer Untertiteln in die unteren 30 Prozent (Bedienelemente der Apps).
- **Endkarte:** Baustein `endkarte.baustein` der Marke im Hochformat, `endkarte.dauer` Sekunden.
