# Reel

Hochformat 9:16, eine Spur `kamera` (Handy im Hochformat oder Querformat-Kamera mit Ausschnitt). Schnell, laut lesbar, ohne Ton verständlich.

## Beim Schnitt
- **Aufhänger in den ersten `aufhaenger.bis` Sekunden:** der stärkste Satz der Aufnahme (Ergebnis, Zahl, Widerspruch, Frage) kommt als erster Clip, auch wenn er in der Aufnahme später fällt. Die Reihenfolge der Clips in der Schnittliste ist die Reihenfolge im Video. Danach der Rest in der gesprochenen Reihenfolge.
- **Schnelle Schnitte:** Luft je Schnitt `luftMs` (40 ms), jede Pause raus, jeder Füllsatz raus. Ein Clip ist meist ein Satz oder ein halber.
- **Ausschnitt:** Gesicht im oberen Drittel, Augen etwa bei 40 Prozent der Höhe. Bei einer Querformat-Kamera am Clip `ausschnitt` setzen, wenn der Kopf nicht mittig sitzt (im Studio: Klick aufs Gesicht).
- **Punch-ins im Wechsel** macht der Stil selbst (jeder zweite Clip `wechsel.zoom`). Einen Clip mit eigenem `ausschnitt` lässt der Wechsel in Ruhe.
- Länge: Ziel 30 bis 60 s.

## Bei den Einblendungen
- **Untertitel** kommen automatisch beim Weitergeben (`untertitel bauen`). Falsch erkannte Wörter mit `untertitel bauen --ersetzen '{"Klode":"Claude"}'` korrigieren.
- **Endkarte:** Baustein `endkarte.baustein` der Marke (Outro im Hochformat), `endkarte.dauer` Sekunden, so dass sie mit dem Video endet. Text: eine Aufforderung („Folg mir für mehr“), Hinweis: Name oder Handle.
- Bauchbinde nur, wenn Nutzer es will, dann in den ersten 3 s, aber nicht über dem Aufhänger-Text.
- Weiche Punch-ins (`punch-in`) höchstens `punchIn.hoechstensJeMinute` je Minute, an der Pointe.
- Nichts in die unteren 30 Prozent außer den Untertiteln, nichts in die oberen 12 Prozent (dort liegen die Bedienelemente der Apps).
