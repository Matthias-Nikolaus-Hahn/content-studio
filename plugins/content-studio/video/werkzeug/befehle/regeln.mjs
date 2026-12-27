import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { leseChat, schreibeChatNachricht } from '../lib/chat.mjs';
import { existiert, leseJson, schreibeJson } from '../lib/dateien.mjs';
import {
  LERNEN_DATEI, ZIELE, deutschesDatum, leseFassung, lernMaterial, pruefeVorschlaege, regelAnhaengen, zielDatei,
} from '../lib/lernen.mjs';
import { leseMarker } from '../lib/marker.mjs';
import { leseProjekt, projektPfad } from '../lib/projekt.mjs';
import { leseSchnitt } from '../lib/schnitt.mjs';

async function ordnerAus(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  await leseProjekt(ordner);
  return ordner;
}

export async function vorschlagen({ optionen }) {
  const ordner = await ordnerAus(optionen, 'regeln vorschlagen --projekt <ordner> [--datei vorschlaege.json]');
  if (!optionen.datei) {
    const projekt = await leseProjekt(ordner);
    const roh = projekt.rohschnittVersion ? await leseFassung(ordner, projekt.rohschnittVersion) : null;
    return {
      rohschnitt: roh?.version ?? null,
      material: lernMaterial({ roh, final: await leseSchnitt(ordner), marker: await leseMarker(ordner), chat: await leseChat(ordner) }),
      hinweis: 'Vorschläge als JSON-Liste schreiben ([{"ziel":"schnitt|animation|marke","text":"…","beleg":"…"}]), dann regeln vorschlagen --datei <datei>',
    };
  }
  let liste;
  try {
    liste = JSON.parse(await readFile(path.resolve(optionen.datei), 'utf8'));
  } catch {
    throw new WerkzeugFehler(`${optionen.datei} ist keine lesbare JSON-Datei`, { code: 2 });
  }
  const probleme = pruefeVorschlaege(liste);
  if (probleme.length) throw new WerkzeugFehler(`Vorschläge ungültig: ${probleme[0]}`, { code: 2 });
  // Frühere Vorschläge bleiben stehen, neue zählen weiter: sonst würde ein altes r1 nach erneutem Vorschlagen
  // ein zweites Mal übernommen (Prüfung Stufe 7).
  const datei = projektPfad(ordner, LERNEN_DATEI);
  const frueher = (await existiert(datei)) ? (await leseJson(datei)).vorschlaege ?? [] : [];
  const start = Math.max(0, ...frueher.map((v) => Number(String(v.id).slice(1)) || 0));
  const vorschlaege = liste.map((v, i) => ({
    id: `r${start + i + 1}`, ziel: v.ziel, text: String(v.text).replace(/\s+/g, ' ').trim(), beleg: String(v.beleg ?? ''), status: 'offen',
  }));
  await schreibeJson(datei, { version: 1, erstellt: new Date().toISOString(), vorschlaege: [...frueher, ...vorschlaege] });
  await schreibeChatNachricht(ordner, {
    von: 'claude',
    text: [
      'Vorschläge für neue Regeln aus diesem Video. Schreib mir, welche gelten sollen (zum Beispiel „r1 ja, r2 nein“):',
      ...vorschlaege.map((v) => `${v.id} (${ZIELE[v.ziel]}): ${v.text}`),
    ].join('\n'),
  });
  return { vorschlaege };
}

const ids = (x) => (x === undefined || x === true ? [] : String(x).split(',').map((s) => s.trim()).filter(Boolean));

export async function uebernehmen({ optionen }) {
  const ordner = await ordnerAus(optionen, 'regeln uebernehmen --projekt <ordner> --bestaetigt r1,r3 [--gestrichen r2]');
  const datei = projektPfad(ordner, LERNEN_DATEI);
  if (!(await existiert(datei))) throw new WerkzeugFehler('Noch keine Vorschläge', { hinweis: 'Erst regeln vorschlagen --datei <datei>' });
  const lernen = await leseJson(datei);
  const projekt = await leseProjekt(ordner);
  const ja = ids(optionen.bestaetigt);
  const nein = ids(optionen.gestrichen);
  const bekannt = new Set(lernen.vorschlaege.map((v) => v.id));
  const fremd = [...ja, ...nein].filter((id) => !bekannt.has(id));
  if (fremd.length) throw new WerkzeugFehler(`Unbekannte Vorschläge: ${fremd.join(', ')}`, { code: 2, hinweis: `Vorhanden: ${[...bekannt].join(', ')}` });

  const uebernommen = [];
  for (const v of lernen.vorschlaege) {
    if (ja.includes(v.id) && v.status !== 'uebernommen') {
      if (v.ziel === 'marke' && !projekt.marke) throw new WerkzeugFehler(`${v.id} gehört zur Marke, das Projekt hat keine`, { code: 2 });
      const ziel = zielDatei(v.ziel, projekt.marke);
      const alt = (await existiert(ziel)) ? await readFile(ziel, 'utf8') : '';
      await mkdir(path.dirname(ziel), { recursive: true });
      await writeFile(ziel, regelAnhaengen(alt, `- ${v.text} (${projekt.name}, ${deutschesDatum()})`), 'utf8');
      v.status = 'uebernommen';
      v.datei = ziel;
      uebernommen.push({ id: v.id, datei: ziel });
    }
    if (nein.includes(v.id) && v.status !== 'uebernommen') v.status = 'gestrichen';
  }
  await schreibeJson(datei, lernen);
  return {
    uebernommen,
    gestrichen: lernen.vorschlaege.filter((v) => v.status === 'gestrichen').map((v) => v.id),
    offen: lernen.vorschlaege.filter((v) => v.status === 'offen').map((v) => v.id),
  };
}
