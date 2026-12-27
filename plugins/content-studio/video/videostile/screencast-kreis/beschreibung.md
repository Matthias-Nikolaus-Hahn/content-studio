# Kreis

Julians Stil: Bildschirmaufnahme vollflächig, das Kamerabild als Kreis mit dünnem weißem Rand unten rechts, an wichtigen Stellen Zoom und Fokusrahmen. Braucht die Spuren `bildschirm` und `kamera`, Format 16:9.

## Beim Schnitt
- Ansicht pro Clip meist `bild-in-bild`. `kamera` allein nur für Einstieg, Schluss und persönliche Sätze, `bildschirm` allein, wenn der Kreis etwas Wichtiges verdeckt und die Ecke nicht hilft.
- Verdeckt der Kreis etwas, am Clip das Feld `ecke` setzen (`unten-links`, `oben-rechts`, `oben-links`), statt die Ansicht zu wechseln.

## Bei den Einblendungen
- Fokus nur, wenn im Transkript auf eine Stelle gezeigt wird („hier oben“, „dieses Feld“) oder ein Mausklick dort liegt (`quelle/klicks.json`). Höchstens ein Fokus gleichzeitig, mindestens 2 s lang.
- Der Fokus besteht aus zwei Teilen: Zoom und Entsättigen der Bildschirmspur (`fokus.zoom`, `fokus.entsaettigen`, weich über `fokus.fahrt` Sekunden) und dem Baustein `fokusrahmen` darüber (Abdunkeln außerhalb, Rahmen in `fokus.rahmen.farbe`).
- Bauchbinde zu Beginn, Kapitelkarten zwischen den Kapiteln, Intro und Outro nur, wenn Nutzer sie will. Alles aus dem Markenprofil.
- Einblendungen nie unter den Kamerakreis legen.

## Im Hochformat 9:16
- Bild-in-Bild: Bildschirm oben (`hochformat.bildschirm` der Höhe), Kamera unten, beide bildfüllend. Kein Kreis, keine Ecke.
- Den Fokus macht der Ausschnitt am Clip: `ausschnitt` zeigt beim Bildschirm auf die wichtige Stelle (Mausklick aus `klicks`), mit `zoom` 1,3 bis 1,8, damit Text lesbar wird.
- Kein Fokusrahmen im Hochformat.
