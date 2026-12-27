# Phase 4: Studio öffnen und zuhören

1. Läuft das Studio? `CLI adresse` nennt `laeuft`, `adresse` und den Befehl `start`. Alle Links beginnen mit `<adresse>`.
   - Nein: `node "<studio>/studio/server/start.mjs"` oder, wenn `start` auf die Hülle zeigt, den Befehl aus `start` mit `run_in_background` starten und `CLI adresse` noch einmal aufrufen. Meldet das Programm einen belegten Port: Nutzer sagen, welches Programm ihn hält (`lsof -nP -iTCP:<port>` auf dem Mac), nichts selbst beenden.
2. Lauschen mit dem Monitor-Werkzeug starten (`timeout_ms` auf das Maximum, 30 Minuten; nach Ablauf neu starten, solange Nutzer im Studio arbeitet), Befehl `node "<studio>/werkzeug/cli.mjs" lauschen --projekt "<p>"`, Beschreibung `Video Studio: <projektname>`. Läuft für dieses Projekt schon einer, keinen zweiten starten.
3. Die erste Zeile nennt `offen`. Sind Ereignisse offen, folgen sie sofort einzeln: jedes nach der Ereignis-Regel bearbeiten.
4. Nach dem Rohschnitt: `CLI antworten --projekt <p> --text "Der Rohschnitt steht: <n> Clips, <Länge>. Schau ihn dir im Studio an, ich höre im Chat mit."` und Nutzer im Terminal den Link nennen: `<adresse>/#/projekt/<ordnername>`.
5. Weiter mit `5-feinschnitt.md`, sobald Ereignisse kommen.
