# Kasten + Screen

Variante von „Kasten“ für Aufnahmen mit Bildschirm und Kamera. Auf einem eigenen Hintergrund steht links die Kamera als Hochkant-Kasten mit runden Ecken, rechts daneben die Bildschirmaufnahme als breiter Kasten mit runden Ecken. Beide gleich hoch und senkrecht mittig. Braucht die Spuren `bildschirm` und `kamera`, Format 16:9.

## Maße bei 1920 × 1080
- Kamera-Kasten: x 77, y 162, 424 × 756.
- Bildschirm-Kasten: x 568, y 162, 1275 × 756. Die Aufnahme füllt den Kasten; was über- oder untersteht, wird abgeschnitten (`bildschirm.ausschnitt` steuert, welcher Teil bleibt).
- Ränder links und rechts je 4 % der Breite, Abstand zwischen den Kästen 3,5 %.

## Ansichten pro Clip
- `kasten`: beide Kästen (Standard).
- `kamera`: Kamera bildfüllend, für Einstieg, Schluss und persönliche Sätze.
- `bildschirm`: Bildschirm bildfüllend, wenn Details lesbar sein müssen.
- Seite über das Feld `ecke` am Clip: endet es auf `rechts`, steht die Kamera rechts und der Bildschirm links.

## Übergänge
- Zwischen `kasten` und `kamera` wächst der Kamera-Kasten zum Vollbild oder schrumpft dorthin zurück (`kasten.uebergang`, Standard 1,2 s, 0 schaltet ihn ab). Zu und von `bildschirm` wird hart geschnitten.

## Hintergrund
- `kasten.grund.farbe` oder `kasten.grund.bild` (Pfad relativ zu `~/.video-studio/eigenes`). Eine Marke setzt ihn über `stilwerte.kasten-screen.kasten.grund` im Profil.

## Einblendungen
- Nie über die beiden Kästen. Platz ist oben (y 0 bis 150) und unten (y 930 bis 1080), oder in der Ansicht `kamera`.
