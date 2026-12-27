import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { WerkzeugFehler, zeile } from '../lib/ausgabe.mjs';
import { schreibeChatNachricht } from '../lib/chat.mjs';
import { offeneEreignisse } from '../lib/ereignisse.mjs';
import { lausche } from '../lib/lauschen.mjs';
import { leseProjekt } from '../lib/projekt.mjs';
import { aendereSitzung } from '../lib/sitzung.mjs';

async function projektOrdner(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  await leseProjekt(ordner);
  return ordner;
}

export async function lauschen({ optionen }) {
  const ordner = await projektOrdner(optionen, 'lauschen --projekt <ordner>');
  const ac = new AbortController();
  for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => ac.abort());
  return lausche({
    ordner,
    ausgabe: (z) => process.stdout.write(zeile(z)),
    signal: ac.signal,
    pulsMs: Number(optionen.puls ?? 15) * 1000,
  });
}

export async function offen({ optionen }) {
  const ordner = await projektOrdner(optionen, 'offen --projekt <ordner>');
  return { ereignisse: await offeneEreignisse(ordner) };
}

export async function antworten({ optionen }) {
  const ordner = await projektOrdner(optionen, 'antworten --projekt <ordner> --text "…" [--zu <nr>]');
  // Erst prüfen, dann schreiben: ein falsches --zu darf weder eine Chatzeile hinterlassen noch verarbeitet kippen.
  const zu = optionen.zu === undefined ? null : Number(optionen.zu);
  if (zu !== null && !(Number.isInteger(zu) && zu > 0)) {
    throw new WerkzeugFehler(`--zu braucht eine Ereignisnummer: ${optionen.zu}`, { code: 2, hinweis: 'Die Nummer steht als "nr" im Ereignis.' });
  }
  const text = optionen.datei ? await readFile(path.resolve(optionen.datei), 'utf8') : optionen.text;
  const nachricht = await schreibeChatNachricht(ordner, { von: 'claude', text: typeof text === 'string' ? text : '', ereignis: zu });
  // --zu n schließt auch alle kleineren Nummern (verarbeitet ist ein Zähler, keine Liste).
  await aendereSitzung(ordner, (s) => ({
    verarbeitet: Math.max(s.verarbeitet ?? 0, zu ?? 0),
    status: 'wartet', was: null, lebenszeichen: new Date().toISOString(),
  }));
  return { nr: nachricht.nr };
}

export async function status({ positionen, optionen }) {
  const ordner = await projektOrdner(optionen, 'status <wartet|arbeitet> --projekt <ordner> [--was "…"]');
  const [zustand] = positionen;
  if (!['wartet', 'arbeitet'].includes(zustand)) {
    throw new WerkzeugFehler(`Unbekannter Status: ${zustand ?? '(keiner)'}`, { code: 2, hinweis: 'wartet oder arbeitet' });
  }
  const neu = await aendereSitzung(ordner, {
    status: zustand, was: zustand === 'arbeitet' ? (optionen.was ?? null) : null, lebenszeichen: new Date().toISOString(),
  });
  return { status: neu.status, was: neu.was };
}
