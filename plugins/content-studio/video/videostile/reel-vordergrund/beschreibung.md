# Green Screen

Hochformat 9:16. Hinten bildfüllend der Inhalt (Webseite, Artikel, Screenshot, Bildschirmaufnahme), vorne unten die Person. Braucht die Spuren `kamera` und `bildschirm`.

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz kommt als erster Clip, danach der Rest in gesprochener Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), Pausen und Füllsätze raus.
- Länge: Ziel 30 bis 60 s.
- **Hintergrund wechselt mit dem Thema:** pro Clip den Ausschnitt des Bildschirms (`bildschirm.ausschnitt`) auf die Stelle setzen, über die gesprochen wird.
- **Freistellen:** `reel.freistellen` ist `person`: Personenmaske aus Apple Vision für die ganze Kameraspur, `proxy/kamera-maske.mp4`. `weitergeben-render` und `rendern` legen sie selbst an (dauert etwa doppelt so lang wie die Aufnahme, danach zwischengespeichert, neu nur bei neuem Proxy). Vorab oder neu: `node werkzeug/cli.mjs freistellen --projekt <p> [--neu]`. Mit `maske` statt `person` sitzt die Kamera nur in einer weichen Ellipse.
- Ruhiger Hintergrund hinter der Person hilft; Kissen oder Lehnen am Rand erkennt Vision manchmal als Person mit.

## Bei den Einblendungen
- Untertitel bei `reel.untertitel.mitte`, über der Person.
- Nichts in die oberen 12 Prozent und nichts außer Untertiteln in die unteren 30 Prozent (Bedienelemente der Apps).
- **Endkarte:** Baustein `endkarte.baustein` der Marke im Hochformat, `endkarte.dauer` Sekunden.
