import path from 'node:path';
import { readdir, stat } from 'node:fs/promises';
import { WerkzeugFehler } from '../ausgabe.mjs';
import { MEDIEN, einzelSpur, spurenZuordnen, zusatzFinden } from './ordner.mjs';
import { screenStudioLesen } from './screenstudio.mjs';

export async function quellArt(pfad) {
  let s;
  try {
    s = await stat(pfad);
  } catch {
    throw new WerkzeugFehler(`Quelle nicht gefunden: ${pfad}`);
  }
  if (s.isDirectory()) return pfad.toLowerCase().endsWith('.screenstudio') ? 'screenstudio' : 'ordner';
  if (MEDIEN.has(path.extname(pfad).toLowerCase())) return 'datei';
  throw new WerkzeugFehler(`Unbekannte Quellart: ${pfad}`, { hinweis: 'Erwartet: Video- oder Tondatei, Ordner mit Spuren oder .screenstudio-Paket' });
}

export async function quelleLesen(art, pfad, zuordnung) {
  if (art === 'screenstudio') return screenStudioLesen(pfad);
  if (art === 'datei') return { spuren: [{ name: einzelSpur(pfad, zuordnung), quelle: pfad, hls: false }], zusatz: [] };
  const dateien = await readdir(pfad);
  return {
    spuren: spurenZuordnen(dateien, zuordnung).map((s) => ({ name: s.name, quelle: path.join(pfad, s.datei), hls: false })),
    zusatz: zusatzFinden(dateien).map((z) => ({ von: path.join(pfad, z.datei), nach: z.nach })),
  };
}

export function standardName(pfad) {
  return path.basename(pfad).replace(/\.(screenstudio|[a-z0-9]{2,4})$/i, '');
}
