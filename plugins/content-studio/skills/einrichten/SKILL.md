---
name: einrichten
description: Richtet Content Studio auf diesem Rechner ein oder rüstet einen Bereich nach. Fragt zuerst nach Deutsch oder Englisch, dann nach Videos, Beiträgen oder beidem, prüft, was fehlt, installiert nach Rückfrage und hilft bei der ersten Marke. Auch zum Reparieren und Aktualisieren. Auslöser: „Content Studio einrichten“, „Richte im Studio den Bereich Video ein“, „Richte im Studio den Bereich Beiträge ein“, „Studio startet nicht“, „Aktualisiere Content Studio“, “update Content Studio”, „Programm fehlt“, “set up the studio”, “set up the video section”, “set up the posts section”.
---

# Content Studio einrichten

`HU` steht für `node "${CLAUDE_PLUGIN_ROOT}/huelle/server/cli.mjs"`, `CLI` für `node "${CLAUDE_PLUGIN_ROOT}/video/werkzeug/cli.mjs"`. In Befehlen immer die vollen Pfade einsetzen. Jeder Befehl gibt eine JSON-Zeile aus.

Sprich die Person mit Du an, in einfachen Worten. Melde Ergebnisse, keine Zwischenstände. Installiert wird nur nach einem klaren Ja. Vorhandenes bleibt, wie es ist. Die Einrichtung lässt sich jederzeit wiederholen und macht dort weiter, wo etwas fehlt.

## Aktualisieren
Nur wenn die Person danach fragt, dann statt der Einrichtung:
`PLUGIN` steht für `"${CLAUDE_CODE_EXECPATH:-claude}" plugin`. So geht es auch in der App, wenn `claude` nicht extra installiert ist.
1. `PLUGIN marketplace list --json` zeigt bei `content-studio-marktplatz`, ob die Quelle ein Ordner oder GitHub ist.
2. Bei einem Ordner in `~/Downloads` nach der neuesten `content-studio-*.zip` oder einem schon entpackten Ordner `content-studio` suchen (auch `content-studio 2`). Die Nummer steht in `plugins/content-studio/.claude-plugin/plugin.json`. Ist sie nicht höher als die bisherige, das sagen und aufhören. Sonst die ZIP-Datei in einen leeren Zwischenordner entpacken, den bisherigen Ordner in `content-studio-alt` umbenennen und den neuen an dieselbe Stelle legen. Gibt es `content-studio-alt` schon, vorher fragen, ob er weg kann.
3. `PLUGIN marketplace update content-studio-marktplatz`, danach `PLUGIN update content-studio@content-studio-marktplatz`. Erst der zweite Befehl holt die neue Fassung.
4. Die Person bitten, eine neue Sitzung zu starten. Läuft das Studio noch, danach Schritt 6. Marken, Videos, Beiträge und Einstellungen bleiben unverändert.

## 1. Sprache
Als Allererstes, zweisprachig und mit `AskUserQuestion`: „Deutsch oder Englisch? / German or English?“ mit „Deutsch“ und „English“. Danach `HU waehlen --sprache de` oder `en`. Zeigt `HU stand` schon eine `sprache`, nicht noch einmal fragen.

Ab hier alles in der gewählten Sprache, auch Fragen, Tabellen und Fehlermeldungen. Steht `sprache` auf `en`, übersetzt du alles aus dieser Datei.

## 2. Node
`node --version`. Fehlt es oder ist es älter als 22, nach Rückfrage installieren (Mac `brew install node`, Windows `winget install OpenJS.NodeJS.LTS`). Ohne Node laufen `HU` und `CLI` nicht, dann diesen Schritt vor Schritt 1 machen.

Meldet auf dem Mac `brew --version` nichts, die Person bitten, Homebrew selbst nach https://brew.sh im Programm „Terminal“ zu installieren, weil dabei das Mac-Passwort gefragt wird. Das Passwort nie im Chat erfragen.

## 3. Bereiche
Fragen: „Was möchtest du machen?“ mit „Videos und Beiträge“, „Nur Videos“, „Nur Beiträge“. In die Beschreibung: Videos brauchen rund 3 GB an Programmen und 20 GB freien Platz, Beiträge fast nichts. Dann `HU waehlen --bereiche video,content` (oder nur einer). Hat die Person den Bereich schon genannt, nicht fragen. Der zweite Bereich lässt sich später dazuholen.

## 4. Prüfen und installieren
- Beiträge: `HU stand`, das Fehlende steht unter `fehlend`, der Befehl im `hinweis`.
- Videos: `CLI einrichtung`. Exit-Code 3 mit `ok: false` ist beim ersten Mal normal. Ist weniger als 20 GB frei (Hinweis bei `ablage`), fragen, ob die Videos auf eine andere Platte sollen, dann nur `ablage` in `~/.video-studio/einstellungen.json` ändern.

Alles Fehlende in **einer** Tabelle zeigen und einmal um Zustimmung bitten:

| Name | Wofür | Größe grob |
|---|---|---|
| `playwright-core` | Beiträge als Bild oder PDF ausgeben | 10 MB |
| `browser` | nur ohne Google Chrome: ein Browser zum Ausgeben | 300 MB |
| `ffmpeg`, `ffprobe`, `libx264` | Video lesen und rechnen | 100 MB |
| `whisper` | Gesprochenes in Text umwandeln, auf diesem Rechner | klein |
| `whisper-modell` | Sprachmodell dazu | 1,6 GB |
| `vad-modell` | erkennt Sprechpausen | 1 MB |
| `uv`, `python` | Bildstreifen und Auswertung | 400 MB |
| `hyperframes` | Einblendungen und Untertitel | 160 MB |
| `chrome` | zeichnet die Einblendungen | 150 MB |

Reihenfolge:
1. `playwright-core`, danach `HU stand`. Steht dann `browser` unter `fehlend`, anbieten: Google Chrome selbst installieren oder den Befehl aus `hinweis` ausführen.
2. Programme mit den Befehlen aus `hinweis`. `uv` wird für `python` gebraucht.
3. Modelle: Ordner von `wert` anlegen, `curl -L --fail -o "<wert>.teil" "<adresse aus hinweis>"`, erst nach Erfolg umbenennen. Das große Modell mit `run_in_background`.
4. `python`: beide Befehle aus `hinweis`, `<python aus wert>` ersetzen.
5. `hyperframes`, danach `chrome`. HyperFrames sammelt Nutzungsdaten. Das sagen und anbieten, es abzuschalten: `node "<umgebung>/node_modules/hyperframes/bin/hyperframes.mjs" telemetry disable` (`<umgebung>` steht in `CLI einrichtung` unter `ordner`).

Danach beide Prüfungen wiederholen. Nach zwei vergeblichen Versuchen am selben Punkt aufhören und sagen, was nicht ging, mit der genauen Meldung.

Unter Windows findet eine laufende Sitzung neue Programme oft erst nach einem Neustart von Claude Code. whisper.cpp wird dort entpackt, der Pfad zu `whisper-cli.exe` kommt in die Einstellungen unter `whisper.programm`.

## 5. Erste Marke
Fragen: „Ich habe ein Markenpaket bekommen“, „Neue Marke anlegen“, „Später“. Bei den ersten beiden `${CLAUDE_PLUGIN_ROOT}/skills/marke/SKILL.md` lesen und durchgehen.

## 6. Starten
`HU stand` nennt unter `server` den Startbefehl. Ist `veraltet: true`, läuft noch die Fassung von vor dem Update: den Prozess `pid` beenden und neu starten. Läuft nichts, `start` mit `run_in_background` ausführen und den Link `http://localhost:4560` nennen. Nach dem Nachrüsten eines Bereichs die Hülle ebenso neu starten.

Bei Videos eine Probe anbieten (eigene Aufnahme mit Sprache, 10 bis 30 Sekunden): `CLI import "<datei>" --marke <marke> --name Probe`, dann mit `--projekt <p>` `proxy`, `transkribieren`, `transkript packen`. Die ersten Worte zeigen.

## 7. Abschluss
In wenigen Sätzen: was eingerichtet ist, was offen blieb, wo Marken (`~/Marken`), Videos (`~/Videoprojekte`) und Beiträge (`~/Beitraege`) liegen. Nächster Schritt: `/content-studio:videoschnitt` für ein Video, `/content-studio:beitrag` für einen Beitrag.
