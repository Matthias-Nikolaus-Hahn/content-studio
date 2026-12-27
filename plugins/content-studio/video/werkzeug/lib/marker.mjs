import path from 'node:path';
import { WerkzeugFehler } from './ausgabe.mjs';
import { leseJson, schreibeJson } from './dateien.mjs';
import { nacheinander } from './nacheinander.mjs';
import { runden3 } from './zeit.mjs';

export const MARKER_DATEI = 'marker.json';

export async function leseMarker(ordner) {
  try {
    const liste = await leseJson(path.join(ordner, MARKER_DATEI));
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

const schluessel = (ordner) => `${path.resolve(ordner)}|marker`;

// achse 'quelle': zeit liegt auf der gemeinsamen Zeitachse der Rohaufnahme, damit der Marker beim
// Weiterschneiden an seiner Stelle im Material bleibt.
export function setzeMarker(ordner, { zeit, bis = null, text, entwurf = null, von = 'nutzer', achse = 'quelle' }) {
  return nacheinander(schluessel(ordner), async () => {
    if (typeof zeit !== 'number' || !Number.isFinite(zeit) || zeit < 0) throw new WerkzeugFehler('Marker braucht eine Zeit ab 0', { code: 2 });
    if (!String(text ?? '').trim()) throw new WerkzeugFehler('Marker braucht einen Text', { code: 2 });
    const liste = await leseMarker(ordner);
    const nr = liste.reduce((m, x) => Math.max(m, Number(/^m(\d+)$/.exec(x.id)?.[1] ?? 0)), 0) + 1;
    const marker = {
      id: `m${nr}`, zeit: runden3(zeit), bis: typeof bis === 'number' ? runden3(bis) : null,
      text: String(text), entwurf, status: 'offen', von, achse,
    };
    liste.push(marker);
    await schreibeJson(path.join(ordner, MARKER_DATEI), liste);
    return marker;
  });
}

export function markiereMarker(ordner, id, status = 'umgesetzt') {
  return nacheinander(schluessel(ordner), async () => {
    if (!['offen', 'umgesetzt'].includes(status)) throw new WerkzeugFehler(`Unbekannter Status: ${status}`, { code: 2 });
    const liste = await leseMarker(ordner);
    const marker = liste.find((m) => m.id === id);
    if (!marker) throw new WerkzeugFehler(`Marker ${id} gibt es nicht`, { code: 2, hinweis: 'node werkzeug/cli.mjs marker liste --projekt <ordner>' });
    marker.status = status;
    await schreibeJson(path.join(ordner, MARKER_DATEI), liste);
    return marker;
  });
}
// „Feedback speichern“ schickt die offenen Marker des aktuellen Entwurfs (gleiche Regel im Studio, lib/abnahme.js).
export const offeneMarker = (liste, entwurf) => liste.filter((m) => m.status === 'offen' && (m.entwurf ?? null) === (entwurf ?? null));
