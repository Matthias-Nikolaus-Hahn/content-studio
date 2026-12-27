# Animationsregeln

Gilt für alle Einblendungen im Video Studio. Grundlage: die Animationsregeln aus video-use (übersetzt) und die Videostile. Neue Regeln kommen nur nach Bestätigung durch Nutzer dazu.

## HyperFrames-Vertrag
- Jede Komposition ist 1920 × 1080, Hintergrund durchsichtig, Wurzel `<div id="root" data-composition-id="…" data-start="0" data-duration="…" data-width="1920" data-height="1080">`.
- Die Bewegung steckt in einer GSAP-Zeitleiste in `window.__timelines['<id>']`, pausiert. Das Studio und HyperFrames setzen sie auf die Zeit, nichts läuft von selbst.
- Farben, Schriften, Ecken und Tempo nur über `var(--…)` aus `../theme.css`. Bilder nur aus `../assets/`.
- Freie Kompositionen nutzen beim Bauen die Id `frei` (`data-composition-id="frei"`, `window.__timelines['frei']`); `einblendung neu frei` setzt die echte Id ein.

## Zeit
- Einblendungen liegen auf der Schnittzeit. Wortzeiten aus `transkript/woerter.json` sind Quellzeit: in `animation/arbeitsvideo.json` den Clip suchen, in dem `von <= q <= bis` gilt, dann `t = start + (q - von)`.
- Höhepunkt auf das Wort: Die Einblendung so früh starten, dass der fertige Zustand genau auf dem Schlüsselwort steht (Startzeit = Wortzeit minus Einblendzeit).
- Eins nach dem anderen: nie zwei neue Dinge gleichzeitig ins Bild bringen. Ein Element, kurze Pause, das nächste.
- Länge ändern heißt nur den stehenden Mittelteil dehnen oder kürzen. Einblenden und Ausblenden behalten Dauer, Kurve und Dynamik: Das Einblenden läuft vom Start weg, das Ausblenden hängt am Ende der gewählten Dauer (`dauer` aus den Werten oder `data-duration` der Wurzel), nie an einer fest eingetragenen Zeit. Gilt für Bausteine und frei gebaute Einblendungen.
- Text bleibt mindestens 2 s ganz sichtbar, längere Zeilen 1 s je 15 Zeichen.

## Ort
- Nie unter den Kamerakreis legen (Stil `screencast-kreis`: rechts unten, etwa x > 0,77 und y > 0,53 der Bildfläche).
- Bauchbinde zu Beginn, wenn Nutzer oder der Kunde zum ersten Mal spricht; Kapitelkarte am Anfang jedes Kapitels außer dem ersten (`kapitel[].start` in `arbeitsvideo.json`).
- Schrift mindestens 40 px hoch, Kontrast nach dem Theme, kein Text über unruhigen Bildstellen ohne Fläche dahinter.

## Ebene: vor oder hinter dem Sprecher
- Jede Einblendung hat `ebene`: `vorne` (Standard) oder `hinter`. Bei `hinter` liegt der freigestellte Sprecher über der Einblendung (Maske aus Apple Vision, `animation/assets/maske-<id>.mp4`).
- `hinter` passt für große Wörter, Kurven, Icons und Flächen, die bis an den Sprecher heranreichen oder hinter ihm durchlaufen. Lesbares (Bauchbinde, Listen, Tabellen mit Zahlen) bleibt `vorne` oder steht ganz neben dem Sprecher.
- Was hinter dem Sprecher liegt, muss auch halb verdeckt noch verständlich sein: das Wichtige seitlich, nur Linien und Ränder hinter den Körper.
- Nur bei Kamerabild mit Person (Stil `sprecher`), nicht über Bildschirmaufnahmen.

## Screen Studio: Mauszeiger und Zooms bleiben
- Bei Aufnahmen aus einem Screen-Studio-Paket bleiben der Mauszeiger und die dort gesetzten Zooms immer im Video, im Arbeitsvideo wie in der Endfassung. Nie weglassen, abschalten oder durch eigene ersetzen, außer Nutzer sagt es ausdrücklich für ein Video.
- Vor dem ersten Entwurf prüfen: `projekt.json` hat an der Bildschirmspur das Feld `maus`, und `quelle/screenstudio.json` liegt im Projekt. Fehlt eines, `cli.mjs maus --projekt <p>` und danach `weitergeben-render`.
- Eigener Fokus kommt nur dazu, wo Screen Studio keinen Zoom hat. Nie einen Fokus auf einen Zoom aus Screen Studio legen.

## Fokus und Punch-in
- Fokus nur, wo im Transkript auf eine Stelle gezeigt wird oder ein Mausklick liegt (`cli.mjs klicks`). Höchstens ein Fokus gleichzeitig, mindestens 2 s, Bereich mit etwas Luft um die Stelle.
- Punch-in (Stil Sprecher) an betonten Stellen, höchstens `punchIn.hoechstensJeMinute` je Minute, nie zwei direkt hintereinander.
- Nach jeder Änderung an Fokus oder Punch-in das Arbeitsvideo neu rechnen (`weitergeben-render`), weil der Zoom dort eingebrannt ist.

## Frei gebaute Einblendungen
- Nur, wenn kein Baustein passt (Zahl, Liste, Ablauf, Vergleich). Je Einblendung ein Unteragent, alle gleichzeitig, Modell Opus (Gestaltung).
- Der Auftrag ist in sich vollständig: was gezeigt wird, Start und Dauer, Wortlaut, Pfad zu `animation/theme.css`, diese Regeln, Ausgabe als eine HTML-Datei nach `animation/entwurf-<name>.html`.

## Bestätigte Regeln aus fertigen Videos

- Im Stil screencast-kreis bleibt der Kamerakreis über bildfüllenden Einblendungen wie der Kapitelkarte sichtbar (runde Aussparung an der Stelle des Kreises)
