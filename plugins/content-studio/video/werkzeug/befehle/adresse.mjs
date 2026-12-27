import os from 'node:os';
import path from 'node:path';
import { existiert, leseJson } from '../lib/dateien.mjs';
import { KUNDENFASSUNG, STUDIO_ORDNER } from '../lib/einstellungen.mjs';
import { studioAdresse } from '../lib/adresse.mjs';

// Im Plugin liegt die Hülle daneben. Sonst trägt sie beim Start ihren Ordner in ~/.studio/einstellungen.json ein.
export async function startDatei({ kundenfassung = KUNDENFASSUNG, studioOrdner = STUDIO_ORDNER, home = os.homedir() } = {}) {
  const e = await leseJson(path.join(home, '.studio', 'einstellungen.json')).catch(() => ({}));
  const wege = [kundenfassung && path.join(studioOrdner, '..', 'huelle'), e.huelle].filter(Boolean).map((o) => path.join(o, 'server', 'start.mjs'));
  for (const w of wege) if (await existiert(w)) return w;
  return path.join(studioOrdner, 'studio', 'server', 'start.mjs');
}

export async function ausfuehren() {
  return { ok: true, ...(await studioAdresse()), start: `node "${await startDatei()}"` };
}
