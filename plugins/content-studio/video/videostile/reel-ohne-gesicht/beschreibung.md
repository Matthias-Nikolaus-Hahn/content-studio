# Ohne Gesicht

Hochformat 9:16 ohne Kamera. Bildmaterial (Bildschirmaufnahme, B-Roll, Fotos) füllt das Bild und wechselt schnell, darüber eine Textkarte und große Untertitel. Der Ton ist ein Sprechertext. Braucht die Spur `bildschirm` als Bildmaterial, für den Ton eine Sprachaufnahme.

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz kommt als erster Clip, danach der Rest in gesprochener Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), Pausen und Füllsätze raus.
- Länge: Ziel 30 bis 60 s.
- **Bildwechsel:** etwa alle `reel.wechselSekunden` ein neuer Ausschnitt oder ein neues Bild, mit langsamer Fahrt (`reel.fahrt`).
- Gut als Liste: jeder Punkt bekommt eine eigene Karte, Baustein `karte`: `node werkzeug/cli.mjs einblendung neu karte --projekt <p> --start 8.2 --dauer 3 --werte '{"text":"Nr. 2"}'`.

## Bei den Einblendungen
- Untertitel groß in der Mitte, der Text trägt das Video.
- Nichts in die oberen 12 Prozent und nichts außer Untertiteln in die unteren 30 Prozent (Bedienelemente der Apps).
- **Endkarte:** Baustein `endkarte.baustein` der Marke im Hochformat, `endkarte.dauer` Sekunden.
