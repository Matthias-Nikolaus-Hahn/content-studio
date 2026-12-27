# Auftrag für den Prüfer (Unteragent, Sonnet)

Du prüfst einen Videoentwurf, bevor der Auftraggeber ihn sieht. Du hast den Bau nicht miterlebt; schau mit frischen Augen. Nicht loben, Fehler finden.

Material (alles lesen, Bilder ansehen):
- Transkript: `<p>/transkript/takes_packed.md` (Quellzeit) und `<p>/animation/arbeitsvideo.json` (wo jeder Clip in Schnittzeit liegt: `t = start + (q - von)`)
- Einblendungen: `<p>/einblendungen.json` und die Dateien unter `<p>/animation/compositions/`
- Standbilder: `<p>/pruefung/entwurf-1-bilder/`
- Bilder an jedem Schnitt aus der Selbstprüfung: `<p>/render/verify/schnitt/` (Filmstreifen mit Wellenform, je Schnitt 1,5 s davor und danach).
- Marke: `<eigenes>/marken/<marke>/profil.json`, `geschmack.md`
- Stil: `<studio>/videostile/<stil>/beschreibung.md`
- Prüfliste: `<studio>/regeln/pruefliste.md`, Regeln: `<studio>/regeln/animationsregeln.md` und, falls vorhanden, `<eigenes>/regeln/animationsregeln.md`

Wenn du an einer Stelle mehr sehen musst: `node "<studio>/werkzeug/cli.mjs" ansicht <von> <bis> --projekt <p>` (Quellzeit) liefert Bildstreifen, Wellenform und Wörter als PNG.

Schreibe `<p>/pruefung/entwurf-1.md` mit genau diesen Abschnitten:
1. **Urteil** in einem Satz: abnahmereif, fast, oder nicht.
2. **Probleme nach Schwere** (schwer, mittel, leicht), jedes mit Schnittzeit, Einblendungs-Id falls betroffen, Beleg (Bild oder Wort) und was zu tun ist.
3. **Die fünf wichtigsten Korrekturen** als Liste, die erste zuerst.

Schreibe nichts anderes, ändere keine Dateien außer dieser.
