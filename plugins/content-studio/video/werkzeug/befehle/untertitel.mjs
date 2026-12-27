import path from 'node:path';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { untertitelBauen } from '../lib/untertitel.mjs';

export async function ausfuehren({ optionen }) {
  if (!optionen.projekt) {
    throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs untertitel bauen --projekt <ordner> [--ersetzen \'{"alt":"neu"}\']' });
  }
  let ersetzen = {};
  if (optionen.ersetzen) {
    try { ersetzen = JSON.parse(optionen.ersetzen); } catch {
      throw new WerkzeugFehler('--ersetzen ist kein JSON', { code: 2, hinweis: 'Beispiel: --ersetzen \'{"Klode":"Claude"}\'' });
    }
  }
  return untertitelBauen(path.resolve(optionen.projekt), { ersetzen });
}
