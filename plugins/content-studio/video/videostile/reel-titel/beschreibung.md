# Titelbalken

Hochformat 9:16 auf dunklem Grund. Oben ein fester Titel, der das ganze Video stehen bleibt, in der Mitte das Bild im Querformat 16:9, darunter die Untertitel. Braucht die Spur `kamera` (Querformat). Eine fertige 16:9-Ausgabe aus dem Studio geht genauso.

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz kommt als erster Clip, danach der Rest in gesprochener Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), Pausen und Füllsätze raus.
- Länge: Ziel 30 bis 60 s.
- Das Querformat bleibt ganz sichtbar, kein Zuschneiden.

## Bei den Einblendungen
- **Titel:** Baustein `titel` über die ganze Länge, zum Beispiel `node werkzeug/cli.mjs einblendung neu titel --projekt <p> --start 0 --dauer <länge> --werte '{"text":"3 KI-Tools, die dir Zeit sparen"}'`. Höchstens zwei Zeilen, Schrift und Farbe aus der Marke. Ein Versprechen oder eine Frage, keine Überschrift wie in einem Artikel.
- Untertitel bei `reel.untertitel.mitte`.
- Nichts in die oberen 12 Prozent und nichts außer Untertiteln in die unteren 30 Prozent (Bedienelemente der Apps).
- **Endkarte:** Baustein `endkarte.baustein` der Marke im Hochformat, `endkarte.dauer` Sekunden.
