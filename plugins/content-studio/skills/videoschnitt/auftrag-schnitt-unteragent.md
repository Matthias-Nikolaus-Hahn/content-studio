# Auftrag für den Schnitt-Unteragenten (Auswahl zwischen Anläufen)

Übernommen und angepasst aus video-use („Editor sub-agent brief“). Claude füllt die Platzhalter in spitzen Klammern und gibt den Text einem Unteragenten auf Sonnet.

```
Du schneidest ein <Art des Videos, z. B. Erklärvideo zu Profiling>. Wähle für jede Aussage den besten
Anlauf und ordne die Aussagen nach dem Aufbau, nicht nach der Reihenfolge der Aufnahme.

EINGABEN:
  - Gepacktes Transkript: <Pfad zu takes_packed.md> (Phrasen mit [start-end] in Sekunden)
  - Wortgenaues Transkript für die Grenzen: <Pfad zu woerter.json>
  - Worum es geht: <zwei Sätze von Nutzer>
  - Sprecher: Vorname Nachname, <Vortragsstil>
  - Aufbau: <z. B. Einstieg → Problem → Lösung → Beispiel → Schluss>
  - Bekannte Versprecher: <Liste aus dem Vorab-Durchgang>
  - Ziellänge: <Sekunden>

REGELN:
  - ein und aus liegen auf Wortgrenzen aus woerter.json (start des ersten, ende des letzten Wortes).
  - Pausen ab 0,4 s sind die besten Schnittstellen.
  - Bei mehreren vollständigen Anläufen gewinnt im Zweifel der letzte.
  - Wörter mit p unter 0,5 nie allein als Versprecher werten.
  - Unvermeidbare Versprecher bleiben drin, wenn es keinen besseren Anlauf gibt; dann in "notiz" vermerken.
  - Zu lang: eine Aussage weglassen oder Enden kürzen, Gesamtlänge melden.

AUSGABE (nur JSON, kein Text davor oder danach):
  [{"ein": 23.48, "aus": 31.02, "kapitel": "Einstieg", "zitat": "Heute geht es um …", "notiz": "zweiter Anlauf"}, …]
Danach eine Zeile: Gesamtlänge in Sekunden.
```

Claude macht daraus die Schnittliste: je Eintrag ein Clip (`id` `c1`, `c2`, …), Kapitel als `k1`, `k2`, … mit den Namen in Reihenfolge des ersten Auftretens, `luftVorMs` und `luftNachMs` 120, `ansicht` nach den Schnittregeln.
