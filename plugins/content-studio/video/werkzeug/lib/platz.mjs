import path from 'node:path';
import { stat, statfs } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';

export const gb = (bytes) => `${(bytes / 1024 ** 3).toFixed(1)} GB`;

export async function naechsterVorhandenerOrdner(pfad) {
  let aktuell = path.resolve(pfad);
  for (;;) {
    try {
      await stat(aktuell);
      return aktuell;
    } catch {
      const oben = path.dirname(aktuell);
      if (oben === aktuell) return aktuell;
      aktuell = oben;
    }
  }
}

export async function freierPlatz(ordner) {
  const s = await statfs(await naechsterVorhandenerOrdner(ordner));
  return Number(s.bavail) * Number(s.bsize);
}

export function platzReicht(frei, bedarf) {
  return frei >= 2 * bedarf;
}

export async function platzPruefen(ordner, bedarf, wofuer) {
  const frei = await freierPlatz(ordner);
  if (!platzReicht(frei, bedarf)) {
    throw new WerkzeugFehler(
      `Zu wenig Platz für ${wofuer}: frei ${gb(frei)}, gebraucht mindestens ${gb(2 * bedarf)} (doppelte erwartete Größe)`,
      { hinweis: 'Ablage in einstellungen.json auf eine größere Platte legen oder mit --trotzdem fortfahren' },
    );
  }
  return frei;
}
