// Einstellungen des Studios: werkzeug/einstellungen.json, einzelne Werte überschreibbar durch die Datei
// in CONTENT_STUDIO_EINSTELLUNGEN. Relative Pfade gelten ab dem Studio-Ordner, ~ ist der Benutzerordner.
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { WURZEL } from './dateien.mjs';

const lies = (datei) => JSON.parse(readFileSync(datei, 'utf8'));
const pfad = (wurzel, p) => (p === '~' || p.startsWith('~/') ? path.join(os.homedir(), p.slice(1)) : path.resolve(wurzel, p));

export function liesEinstellungen({ wurzel = WURZEL, env = process.env } = {}) {
  const standard = lies(path.join(wurzel, 'werkzeug', 'einstellungen.json'));
  const eigene = env.CONTENT_STUDIO_EINSTELLUNGEN ? lies(env.CONTENT_STUDIO_EINSTELLUNGEN) : {};
  const e = { ...standard, ...eigene, funktionen: { ...standard.funktionen, ...eigene.funktionen } };
  return { ...e, markenOrdner: e.markenOrdner.map((o) => pfad(wurzel, o)), stuecke: pfad(wurzel, e.stuecke), grafik: pfad(wurzel, e.grafik) };
}
