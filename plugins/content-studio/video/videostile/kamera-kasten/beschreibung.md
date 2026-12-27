# Kasten

Für reine Kameravideos (Sprecher, Erklärvideo) ohne Bildschirmaufnahme. Die Kamera ist entweder bildfüllend oder steht als Hochkant-Kasten mit runden Ecken links oder rechts auf einem eigenen Hintergrund. Die andere Seite bleibt frei für Animationen, Listen, Zahlen und Folien. Braucht die Spur `kamera`, Format 16:9.

## Ansichten pro Clip
- `kamera`: Kamera bildfüllend, für Einstieg, Schluss und persönliche Sätze.
- `kasten`: Kasten plus freie Fläche. An jeder Stelle mit Liste, Zahl, Vergleich oder Ablauf setzen und die Animation in die Fläche bauen, nie über den Kasten.
- Seite des Kastens am Clip über das Feld `ecke`: endet es auf `links`, steht der Kasten links, auf `rechts` rechts. Ohne Angabe gilt `kasten.seite`.

## Marker aus dem Studio
- Steht an einem Marker „Kasten zu Vollbild“ oder „Vollbild zu Kasten“ (auch „Kasten“, „Vollbild“, „ab hier Kasten“): den Clip an der Markerstelle teilen, am nächsten Satz- oder Wortende davor oder danach, und dem Teil ab dort die Ansicht `kamera` oder `kasten` geben. Nennt der Marker eine Seite („Kasten rechts“), `ecke` passend setzen. Den Übergang muss man nicht eigens anlegen, er entsteht am Wechsel von selbst.
- Gilt bis zum nächsten Marker dieser Art oder bis Nutzer etwas anderes sagt.

## Übergänge
- Zwischen `kamera` und `kasten` läuft automatisch ein Übergang (`kasten.uebergang`, Standard 1,2 s, 0 schaltet ihn ab): Der Kasten wächst zum Vollbild oder das Vollbild schrumpft zum Kasten, mit weichem Anfang und Ende. Er liegt immer am Anfang des neuen Clips, darum dort keine wichtige Einblendung in der ersten Sekunde.

## Hintergrund
- `kasten.grund.farbe` oder `kasten.grund.bild` (Pfad relativ zu `~/.video-studio/eigenes`, etwa `marken/<marke>/assets/grund.jpg`). Eine Marke setzt ihn über `stilwerte.kamera-kasten.kasten.grund` im Profil.

## Freie Fläche für Animationen
- Bei 1920 × 1080 und Kasten links etwa x 680 bis 1795, y 130 bis 950; bei Kasten rechts x 124 bis 1240.
