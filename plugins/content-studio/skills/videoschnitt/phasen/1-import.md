# Phase 1: Import

1. `CLI import "<quelle>" --marke <marke> --format <16:9|9:16> [--name "<name>"]`. Die Quellart (Screen-Studio-Paket, Ordner, Datei) erkennt das Werkzeug selbst. Bei einem Ordner mit unklaren Dateien meldet es das; dann mit Nutzer klären und `--spuren kamera=a.mp4,bildschirm=b.mp4` angeben.
2. Ausgabe lesen: `projekt` (Ordner), `spuren` mit `versatz`, `hinweise`. Bei `stilVorgeschlagen: true` Nutzer den Videostil in einem Satz nennen (`screencast-kreis`: Kamerakreis über dem Bildschirm; `kamera-kasten`: nur Kamera, bildfüllend oder als Hochkant-Kasten links oder rechts mit freier Fläche für Animationen; `sprecher`: nur Kamera; `reel`: Hochformat) und fragen, ob er passt. Soll es ein anderer sein, `stil` in `projekt.json` nicht von Hand ändern, sondern neu importieren mit `--stil <stil>`. Bei `stil: null` (nur Bildschirm) nachfragen.
3. Weiter mit `2-vorbereitung.md`.
