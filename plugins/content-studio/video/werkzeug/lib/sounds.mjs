// Audio-Bibliothek für alle Marken: audio/sounds/<kategorie>/<datei> und audio/musik/<stimmung>/<datei>.
// Jeder Unterordner ist eine Kategorie (auch leer). Gelöschtes wandert nach audio/papierkorb/.
// Im Projekt zeigt "datei" relativ auf audio/, also "sounds/whoosh/whoosh.wav" oder "musik/ruhig/titel.mp3".
import path from 'node:path';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { datenOrdner } from './einstellungen.mjs';

export const audioOrdner = (env = process.env) => env.VIDEO_STUDIO_AUDIO ?? path.join(datenOrdner({ env }), 'audio');
export const AUDIO_ARTEN = ['sounds', 'musik'];
export const AUDIO_ENDUNGEN = ['.wav', '.mp3', '.m4a', '.ogg', '.aac', '.flac'];
export const SPUREN_TON = 3;
const KORB = 'papierkorb';
const istAudio = (n) => AUDIO_ENDUNGEN.includes(path.extname(n).toLowerCase()) && !n.startsWith('.');

async function eintraege(ordner) {
  try { return await readdir(ordner, { withFileTypes: true }); } catch { return []; }
}

async function dateienIn(ordner, art, kategorie, relativ) {
  const liste = [];
  for (const e of await eintraege(ordner)) {
    if (!e.isFile() || !istAudio(e.name)) continue;
    const info = await stat(path.join(ordner, e.name));
    liste.push({ art, kategorie, name: path.parse(e.name).name, datei: `${relativ}/${e.name}`, groesse: info.size });
  }
  return liste;
}

// { dateien: [...], kategorien: { sounds: [...], musik: [...] } }
export async function listeAudio(ordner = audioOrdner()) {
  const dateien = [];
  const kategorien = {};
  for (const art of AUDIO_ARTEN) {
    const basis = path.join(ordner, art);
    kategorien[art] = [];
    dateien.push(...(await dateienIn(basis, art, 'allgemein', art)));
    for (const e of await eintraege(basis)) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      kategorien[art].push(e.name);
      dateien.push(...(await dateienIn(path.join(basis, e.name), art, e.name, `${art}/${e.name}`)));
    }
    kategorien[art].sort((a, b) => a.localeCompare(b, 'de'));
  }
  dateien.sort((a, b) => a.art.localeCompare(b.art) || a.kategorie.localeCompare(b.kategorie, 'de') || a.name.localeCompare(b.name, 'de'));
  return { dateien, kategorien };
}

function teileVon(datei) {
  const teile = String(datei).split('/');
  if (teile.length < 2 || teile.length > 3 || !AUDIO_ARTEN.includes(teile[0])
    || teile.some((t) => !t || t === '.' || t === '..' || /[\\\0]/.test(t)) || !istAudio(teile.at(-1))) {
    throw new WerkzeugFehler(`Keine Audiodatei: ${datei}`, { code: 2, hinweis: 'Form: sounds/<kategorie>/<datei> oder musik/<stimmung>/<datei>' });
  }
  return teile;
}

export const audioPfad = (datei, ordner = audioOrdner()) => path.join(ordner, ...teileVon(datei));

export async function loescheAudio(datei, ordner = audioOrdner()) {
  const teile = teileVon(datei);
  const quelle = path.join(ordner, ...teile);
  try { await stat(quelle); } catch { throw new WerkzeugFehler(`Nicht gefunden: ${datei}`, { code: 2 }); }
  await mkdir(path.join(ordner, KORB), { recursive: true });
  const stempel = new Date().toISOString().replace(/[:.]/g, '-');
  const ziel = path.join(KORB, `${stempel}-${teile.join('-')}`);
  await rename(quelle, path.join(ordner, ziel));
  return { datei, papierkorb: ziel };
}

// Audio im Projekt: sounds.json im Projektordner, geschrieben nur über cli.mjs sound … oder die Ton-Phase im Studio.
export const PROJEKT_SOUNDS = 'sounds.json';

export async function leseProjektSounds(projektOrdner) {
  try {
    const liste = JSON.parse(await readFile(path.join(projektOrdner, PROJEKT_SOUNDS), 'utf8'));
    return Array.isArray(liste) ? liste : [];
  } catch { return []; }
}

const zahlOder = (x, name, { min = -Infinity, max = Infinity } = {}) => {
  if (x === undefined || x === null || x === '') return undefined;
  const z = Number(x);
  if (!Number.isFinite(z) || z < min || z > max) throw new WerkzeugFehler(`${name} ist keine gültige Zahl (${x})`, { code: 2 });
  return z;
};

// Prüft und säubert die Felder eines Eintrags; undefined fällt weg.
function eintragAus(alt, neu) {
  const e = { ...alt, ...neu };
  const ziel = [e.einblendung, e.zeit !== undefined && e.zeit !== null, e.klicks].filter(Boolean).length;
  if (ziel !== 1) throw new WerkzeugFehler('Genau eins angeben: --einblendung <id>, --zeit <s> oder --klicks', { code: 2 });
  if (e.am && !['start', 'ende'].includes(e.am)) throw new WerkzeugFehler('--am ist start oder ende', { code: 2 });
  return Object.fromEntries(Object.entries({
    id: e.id, datei: e.datei, spur: zahlOder(e.spur, 'spur', { min: 1, max: SPUREN_TON }) ?? 1,
    einblendung: e.einblendung || undefined, am: e.einblendung ? (e.am ?? 'start') : undefined,
    zeit: e.einblendung || e.klicks ? undefined : zahlOder(e.zeit, 'zeit', { min: 0 }),
    klicks: e.klicks ? true : undefined,
    pegel: zahlOder(e.pegel, 'pegel', { min: -60, max: 12 }), versatz: zahlOder(e.versatz, 'versatz'),
    dauer: zahlOder(e.dauer, 'dauer', { min: 0.05 }), einblenden: zahlOder(e.einblenden, 'einblenden', { min: 0 }),
    ausblenden: zahlOder(e.ausblenden, 'ausblenden', { min: 0 }),
  }).filter(([, v]) => v !== undefined));
}

export async function setzeSound(projektOrdner, angaben, bibliothek = audioOrdner()) {
  const vorhanden = (await listeAudio(bibliothek)).dateien.map((s) => s.datei);
  if (!vorhanden.includes(angaben.datei)) {
    throw new WerkzeugFehler(`${angaben.datei ?? '(keine Datei)'} gibt es nicht in der Audio-Bibliothek`, { code: 2, hinweis: `Möglich: ${vorhanden.join(', ')}` });
  }
  const liste = await leseProjektSounds(projektOrdner);
  const nr = liste.reduce((m, s) => Math.max(m, Number(/^s(\d+)$/.exec(s.id)?.[1] ?? 0)), 0) + 1;
  const eintrag = eintragAus({}, { ...angaben, id: `s${nr}` });
  liste.push(eintrag);
  await schreibeListe(projektOrdner, liste);
  return eintrag;
}

// Aus der Ton-Phase: Spur, Zeit, Länge, Pegel. Ein Sound an einer Einblendung wird beim Verschieben zur festen Zeit.
export async function aendereSound(projektOrdner, id, aenderung) {
  const liste = await leseProjektSounds(projektOrdner);
  const i = liste.findIndex((s) => s.id === id);
  if (i < 0) throw new WerkzeugFehler(`Sound ${id} gibt es im Projekt nicht`, { code: 2 });
  const neu = { ...aenderung };
  if (neu.zeit !== undefined) Object.assign(neu, { einblendung: undefined, am: undefined, klicks: undefined, versatz: undefined });
  liste[i] = eintragAus(liste[i], neu);
  await schreibeListe(projektOrdner, liste);
  return liste[i];
}

export async function entferneSound(projektOrdner, id) {
  const liste = await leseProjektSounds(projektOrdner);
  const rest = liste.filter((s) => s.id !== id);
  if (rest.length === liste.length) throw new WerkzeugFehler(`Sound ${id} gibt es im Projekt nicht`, { code: 2 });
  await schreibeListe(projektOrdner, rest);
  return { entfernt: id };
}

async function schreibeListe(projektOrdner, liste) {
  const ziel = path.join(projektOrdner, PROJEKT_SOUNDS);
  await writeFile(`${ziel}.tmp`, `${JSON.stringify(liste, null, 2)}\n`, 'utf8');
  await rename(`${ziel}.tmp`, ziel);
}
