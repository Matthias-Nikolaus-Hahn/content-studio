import { WerkzeugFehler } from './ausgabe.mjs';
import { runden3 } from './zeit.mjs';

export function spurFuerAnsicht(projekt, name) {
  const gesucht = name ?? projekt.hauptton;
  const spur = projekt.spuren.find((s) => s.name === gesucht);
  if (!spur) {
    throw new WerkzeugFehler(`Spur ${gesucht} gibt es nicht`, { code: 2, hinweis: `Spuren: ${projekt.spuren.map((s) => s.name).join(', ')}` });
  }
  return spur;
}

// timeline_view.py liest die Spurdatei, also müssen die Wörter auf deren Zeit (Quellzeit − versatz).
// Nur Wörter bis 1 s um den Bereich, sonst beschriftet es unnötig viel.
export function verschobeneWoerter(woerter, versatz, von, bis) {
  return woerter
    .filter((w) => w.ende >= von - 1 && w.start <= bis + 1)
    .map((w) => ({ ...w, start: runden3(w.start - versatz), ende: runden3(w.ende - versatz) }));
}

export const ansichtName = (spur, von, bis) => `${spur}_${von.toFixed(2)}-${bis.toFixed(2)}.png`;
// Eigene Wortdatei je Bereich, damit parallele Aufrufe sich nicht die Beschriftung überschreiben.
export const ansichtTranskriptName = (spur, von, bis) => `${spur}_${von.toFixed(2)}-${bis.toFixed(2)}-scribe.json`;

export function ansichtArgumente({ skript, video, von, bis, ziel, transkript, bilder = 10 }) {
  return [skript, video, String(von), String(bis), '-o', ziel, '--n-frames', String(bilder), '--transcript', transkript];
}
