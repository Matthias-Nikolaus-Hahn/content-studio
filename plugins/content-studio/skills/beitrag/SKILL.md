---
name: beitrag
description: Legt einen Beitrag für Social Media in Content Studio an, füllt Vorlage und Beitragstext und gibt ihn als Bild oder PDF aus. Einzelbild, Karussell, Story, Banner oder Titelbild. Command /content-studio:beitrag. Auslöser: „mach mir einen Post“, „Karussell zu“, „Beitrag anlegen“, „Banner für LinkedIn“, “create a post”, “make a carousel”.
---

# Beitrag anlegen

`HU` steht für `node "${CLAUDE_PLUGIN_ROOT}/huelle/server/cli.mjs"`. Zuerst `HU stand`:
- Bei `sprache: "en"` ist alles Englisch, was du der Person sagst. Die Sprache des Beitrags selbst richtet sich nach der Person, im Zweifel fragen.
- Fehlt `content` unter `bereiche` oder steht etwas unter `fehlend`, erst `${CLAUDE_PLUGIN_ROOT}/skills/einrichten/SKILL.md`.
- Ist `marken` leer, erst `${CLAUDE_PLUGIN_ROOT}/skills/marke/SKILL.md`.
- Läuft der Server nicht, `server.start` mit `run_in_background` ausführen. Ist `veraltet: true`, läuft noch die Fassung von vor dem Update: den Prozess `pid` beenden und neu starten.

`API` steht für `http://localhost:4560/content/api`. JSON immer in eine Datei schreiben und mit `curl -s -X <POST|PUT> --data-binary @<datei> "<adresse>"` senden, dann gehen Umlaute und Zeilenumbrüche nicht verloren.

## Ablauf
1. **Worum geht es?** Thema, Marke und Form (ein Bild, Karussell, Story, Banner) fragen, soweit nicht genannt. Eine einzige Marke wird genommen, ohne zu fragen.
2. **Vorlage wählen:** `GET API/vorlagen` nennt je Vorlage `kennung`, `beschreibung`, `formate` und `felder` mit `max`. Selbst passend wählen und in einem Satz begründen.
3. **Text vorschlagen:** alle Felder und den Beitragstext im Chat zeigen. `max` einhalten, `*Wort*` betont ein Wort, Listen haben einen Punkt je Zeile. Keine Zahlen, Zitate oder Aussagen von Kunden erfinden. Auf Zustimmung warten.
4. **Anlegen:** `POST API/stuecke` mit `{"marke":"…","vorlage":"…","name":"…"}` oder `{"marke":"…","karussell":true,"name":"…","format":"post-hoch"}`. Die Antwort nennt `id`.
5. **Füllen:** `PUT API/stuecke/<marke>/<id>` mit `{"felder":{…},"format":"…","variante":"dunkel","beitragstext":"…"}`. Beim Karussell statt `felder` alle Seiten: `{"seiten":[{"vorlage":"aussage","felder":{…}},…]}`. Bilder: `curl -s -X POST --data-binary @<bild> "API/stuecke/<marke>/<id>/bild?feld=<feld>&name=foto.jpg"`, beim Karussell mit `&seite=<n>`. Bei `name` immer `foto` mit der passenden Endung nehmen, nie den echten Dateinamen: Leerzeichen und `&` machen die Adresse kaputt.
6. **Prüfen:** In der Antwort steht `pruefung`. Bei `art: "fehler"` kürzen oder ändern und noch einmal speichern.
7. **Zeigen:** Link `http://localhost:4560/content/#/stueck/<marke>/<id>`. Dort kann die Person selbst weiter ändern.
8. **Ausgeben**, wenn sie zufrieden ist: `POST API/stuecke/<marke>/<id>/ausgabe` mit `{"art":"png"}`, für ein Karussell auf LinkedIn `{"art":"pdf"}`. Die Pfade unter `dateien` nennen. Gepostet wird nicht, das macht die Person selbst.

Vor jeder späteren Änderung den Beitrag mit `GET` neu lesen: Die Person kann ihn in der Oberfläche geändert haben.
