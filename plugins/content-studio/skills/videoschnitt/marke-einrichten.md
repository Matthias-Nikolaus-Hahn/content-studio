# Marke einrichten

Wenn ein Projekt eine Marke braucht, die `CLI marke liste` noch nicht kennt, oder Nutzer eine neue Marke anlegen will.

## 1. Quelle anlegen
Jede Marke steht in `<Marken>/<marke>/marke.json`, Dateien daneben unter `assets/logo/` und `assets/fonts/`. Der Ordnername nur aus Kleinbuchstaben, Ziffern und Bindestrich.

1. `CLI marke liste`: Unter `ohneProfil` stehen Marken, die schon eine `marke.json` haben. Dann weiter mit Schritt 2.
2. Sonst fragen, was da ist: Website, Logo-Dateien, Farben, Schriftdateien. Die Website darf gelesen werden, um Farben und Schriften zu finden.
3. Die gefundenen Werte in einer kurzen Tabelle zeigen: Farben mit Rolle, Schriften, Logos, Ecken, Verlauf, drei Wörter zur Wirkung. Was geraten ist, so kennzeichnen. **Auf Bestätigung warten.**
4. Danach Ordner und `marke.json` schreiben, Aufbau wie in `beispiel-marke.json` neben dieser Datei. Logos und Schriften nach `assets/` kopieren, nicht verschieben. Gibt es dort schon eine `marke.json`, nie ohne Rückfrage überschreiben.

Hinweise zu den Feldern:
- Pflicht sind die Farbrollen `dunkel`, `papier` und `signal`. Freiwillig: `tief`, `band` (dunkle Fläche), `papier2`, `hell`, `mittel` (Begleittext auf Dunkel), `gedaempft` (Begleittext auf Hell).
- `logoHell` ist das helle Logo für dunklen Grund, `logoDunkel` das dunkle für hellen Grund. In Videos wird das helle gebraucht. Fehlt es, das sagen und das Feld weglassen.
- `verlauf` nur, wenn die Marke einen hat.
- Nichts erfinden. Schriften nur verwenden, wenn der Nutzer sie nutzen darf; ohne eigene Schriftdateien eine freie Schrift vorschlagen.

## 2. Ableiten
- `CLI marke ableiten <marke>` liest `<Marken>/<marke>/marke.json` und legt das Video-Profil an. Liegt die Datei woanders: `CLI marke ableiten <pfad>/marke.json <marke>`.
- Meldet der Befehl `Farbe fehlt`, mit `--rollen accent=<rolle>` zuordnen. Die Rollen stehen in marke.json unter `gestaltung.farben[].rolle`.
- Steht etwas unter `fehlend`, dem Nutzer die Dateien nennen. Das Profil ist trotzdem angelegt.
- Soll nur im Video ein anderes Titelgewicht gelten, `titelGewicht` im Profil setzen; es bleibt beim Abgleich erhalten.

## 3. Video-Zusätze vorschlagen
Was die Markenquelle nicht kennt, in höchstens acht Zeilen vorschlagen und auf die Bestätigung von Nutzer warten:
- Tempo: `tempo.beat` (Sekunden je Bewegung) und `tempo.kurve` (GSAP-Kurve), passend zu den Wirkungswörtern. Ruhige Marken etwa 0,6 s und `power2.out`, lebhafte etwa 0,4 s und `power3.out`.
- Bauchbinde, Intro und Untertitel-Look in je einem Satz.
- Stilwerte, die die Marke überschreibt, meist die Farbe des Fokusrahmens: `stilwerte["screencast-kreis"].fokus.rahmen.farbe`. Was der Stil vorgibt, zeigt `CLI stil zeigen <stil>`.

Nach der Bestätigung in `<eigenes>/marken/<marke>/profil.json` eintragen (`tempo`, `bauchbinde`, `intro`, `untertitel`, `stilwerte`).

## 4. Bausteine anpassen
Die fünf Bausteine in `<eigenes>/marken/<marke>/bausteine/16x9/` sind Vorlagen, die nur die Werte aus `theme.css` nutzen. Nach den bestätigten Zusätzen anpassen (Bewegung, Anordnung, Logo). Dabei:
- `data-composition-id`, die `data-wert`-Felder und `window.__timelines[…]` nicht umbenennen. Das Werkzeug setzt darüber die Werte ein.
- Farben und Schriften nur über die Variablen aus `theme.css`, nie fest eintragen.
- Mit Opus bauen.

## 5. Ansehen lassen
`CLI marke vorschau <marke>` schreibt `theme.css` und `vorschau.html` neu. Nutzer den Link nennen: <adresse>/#/marken/<marke> (`<adresse>` aus `CLI adresse`). Den Stil mit der Marke zeigt <adresse>/#/stile/<stil>. Kommt Feedback, umsetzen und wieder `marke vorschau`.

## Markenquelle geändert
Zeigt das Studio „Markenquelle geändert“: `CLI marke abgleichen <marke>`. Farben, Schriften und Logos kommen neu, die Video-Zusätze und angepassten Bausteine bleiben.
