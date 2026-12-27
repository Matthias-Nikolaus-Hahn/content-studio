# Screencast mit Kreis

Hochformat 9:16 auf dunklem Grund. Oben die Bildschirmaufnahme als Kasten mit runden Ecken, stark gezoomt auf die wichtige Stelle, darunter die Kamera als Kreis mit dünnem weißem Rand. Braucht die Spuren `bildschirm` und `kamera`.

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz kommt als erster Clip, danach der Rest in gesprochener Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), Pausen und Füllsätze raus.
- Länge: Ziel 30 bis 60 s.
- **Zoom folgt dem Gesagten:** pro Clip `bildschirm.ausschnitt` (x, y, zoom) auf die Stelle setzen. Ein ganzer Desktop ist im Hochformat nicht lesbar, darum nie unter Zoom 1.5.

## Bei den Einblendungen
- Untertitel zwischen Bildschirm und Kreis.
- Nichts in die oberen 12 Prozent und nichts außer Untertiteln in die unteren 30 Prozent (Bedienelemente der Apps).
- **Endkarte:** Baustein `endkarte.baustein` der Marke im Hochformat, `endkarte.dauer` Sekunden.
