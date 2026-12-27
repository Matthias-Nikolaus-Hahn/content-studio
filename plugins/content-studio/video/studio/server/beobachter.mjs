import path from 'node:path';
import { watch } from 'node:fs';

// Dateien, auf die das Studio reagiert (einblendungen.json für die Abnahme, Stufe 6).
export const BEOBACHTETE = new Set(['schnittliste.json', 'projekt.json', 'marker.json', 'chat.json', 'sitzung.json', 'lebenszeichen.json', 'einblendungen.json', 'sounds.json']);

// Ein fs.watch je Projektordner, solange mindestens ein Browser zuhört. schreibeJson schreibt über
// eine .tmp-Datei und benennt um; die .tmp-Namen fallen durch den Filter.
export function erstelleBeobachter({ verzoegerung = 80 } = {}) {
  const ordner = new Map();

  function senden(eintrag, datei) {
    const text = `event: datei\ndata: ${JSON.stringify({ datei })}\n\n`;
    for (const res of eintrag.kunden) res.write(text);
  }

  function anmelden(req, res, pfad) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(': verbunden\n\n');
    let eintrag = ordner.get(pfad);
    if (!eintrag) {
      eintrag = { kunden: new Set(), zeitgeber: new Map() };
      eintrag.waechter = watch(pfad, (art, name) => {
        const datei = name ? path.basename(String(name)) : null;
        if (!datei || !BEOBACHTETE.has(datei)) return;
        clearTimeout(eintrag.zeitgeber.get(datei));
        eintrag.zeitgeber.set(datei, setTimeout(() => senden(eintrag, datei), verzoegerung));
      });
      ordner.set(pfad, eintrag);
    }
    eintrag.kunden.add(res);
    const puls = setInterval(() => res.write(': puls\n\n'), 25000);
    req.on('close', () => {
      clearInterval(puls);
      eintrag.kunden.delete(res);
      if (eintrag.kunden.size === 0) {
        eintrag.waechter.close();
        for (const t of eintrag.zeitgeber.values()) clearTimeout(t);
        ordner.delete(pfad);
      }
    });
  }

  function schliessen() {
    for (const e of ordner.values()) {
      e.waechter.close();
      for (const t of e.zeitgeber.values()) clearTimeout(t);
      for (const res of e.kunden) res.end();
    }
    ordner.clear();
  }

  return { anmelden, schliessen };
}
