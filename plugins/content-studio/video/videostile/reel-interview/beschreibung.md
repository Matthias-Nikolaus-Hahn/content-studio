# Interview

Hochformat 9:16, oben Person 1 (`kamera`), unten Person 2 (`kamera2`). Wer gerade spricht, bleibt hell, die andere Hälfte wird um `reel.leise` abgedunkelt. Fehlt die zweite Kamera, zeigt die Musterseite die erste doppelt (`ersatz`).

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz kommt als erster Clip, danach der Rest in gesprochener Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), Pausen und Füllsätze raus.
- Länge: Ziel 30 bis 60 s.
- **Sprecherwechsel** aus dem Transkript (Sprechererkennung) oder von Hand am Clip mit `sprecher: 1` oder `2`.

## Bei den Einblendungen
- Untertitel auf der Trennlinie, Bauchbinde mit beiden Namen in den ersten 3 s.
- Nichts in die oberen 12 Prozent und nichts außer Untertiteln in die unteren 30 Prozent (Bedienelemente der Apps).
- **Endkarte:** Baustein `endkarte.baustein` der Marke im Hochformat, `endkarte.dauer` Sekunden.
