import path from 'node:path';
import { appendFile, readFile } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { nacheinander } from './nacheinander.mjs';
import { leseProjekt } from './projekt.mjs';
import { leseSitzung } from './sitzung.mjs';
import { runden3 } from './zeit.mjs';

export const EREIGNIS_DATEI = 'ereignisse.jsonl';
export const ARTEN = ['chat', 'weitergeben', 'marker', 'feedback', 'abnehmen', 'feinschnitt', 'nachbessern', 'schnitt-geaendert'];

const zahl = (x) => (typeof x === 'number' && Number.isFinite(x) ? runden3(x) : null);

export async function leseEreignisse(ordner) {
  let text;
  try {
    text = await readFile(path.join(ordner, EREIGNIS_DATEI), 'utf8');
  } catch (f) {
    if (f.code === 'ENOENT') return [];
    throw f;
  }
  const liste = [];
  for (const z of text.split('\n')) {
    if (!z.trim()) continue;
    try { liste.push(JSON.parse(z)); } catch { /* halb geschriebene Zeile: beim nächsten Lesen ist sie ganz */ }
  }
  return liste;
}

export function haengeEreignisAn(ordner, daten) {
  return nacheinander(`${path.resolve(ordner)}|ereignisse`, () => anhaengen(ordner, daten));
}

async function anhaengen(ordner, { art, text = '', abspielkopf = null, quelle = null, clip = null, entwurf, marker }) {
  if (!ARTEN.includes(art)) {
    throw new WerkzeugFehler(`Unbekannte Ereignisart: ${art}`, { code: 2, hinweis: `Erlaubt: ${ARTEN.join(', ')}` });
  }
  const projekt = await leseProjekt(ordner);
  const alle = await leseEreignisse(ordner);
  const ereignis = {
    nr: alle.reduce((m, e) => Math.max(m, e.nr ?? 0), 0) + 1,
    zeit: new Date().toISOString(),
    art,
    text: String(text ?? ''),
    abspielkopf: zahl(abspielkopf),
    quelle: zahl(quelle),
    clip: clip ?? null,
    phase: projekt.phase,
    entwurf: entwurf ?? projekt.entwurf ?? null,
  };
  if (marker) ereignis.marker = marker;
  await appendFile(path.join(ordner, EREIGNIS_DATEI), `${JSON.stringify(ereignis)}\n`, 'utf8');
  return ereignis;
}

export async function offeneEreignisse(ordner) {
  const { verarbeitet } = await leseSitzung(ordner);
  return (await leseEreignisse(ordner)).filter((e) => e.nr > (verarbeitet ?? 0));
}
