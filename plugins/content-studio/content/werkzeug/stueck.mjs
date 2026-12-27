// Ein Stück ist eine ausgefüllte Vorlage: stuecke/<marke>/<datum>-<name>/stueck.json, dazu bilder/ und ausgabe/.
import path from 'node:path';
import { createHash } from 'node:crypto';
import { readdir, mkdir, cp, writeFile } from 'node:fs/promises';
import { WURZEL, StudioFehler, existiert, liesJson, schreibeJson, pruefeKennung, kennungAus, KENNUNG } from './dateien.mjs';
import { liesEinstellungen } from './einstellungen.mjs';

export const stueckeOrdner = (wurzel = WURZEL) => liesEinstellungen({ wurzel }).stuecke;

export function stueckOrdner(marke, id, ordner = stueckeOrdner()) {
  return path.join(ordner, pruefeKennung(marke, 'Marke'), pruefeKennung(id, 'Stück'));
}

export const HOECHSTENS_SEITEN = 20;
// Beitragstext (Caption) fürs Posten: Das Projektboard nimmt 5000 Zeichen an, Instagram zeigt höchstens 2200.
export const BEITRAGSTEXT_MAX = 5000;
export const BEITRAGSTEXT_INSTAGRAM = 2200;
const beitragstext = (wert) => String(wert ?? '').replace(/\r\n?/g, '\n').trim().slice(0, BEITRAGSTEXT_MAX);

// Die Seiten eines Stücks. Ein einzelnes Stück ist eine Seite, ein Karussell hat „seiten“ in der stueck.json.
export const seitenVon = (s) => s.seiten ?? [{ vorlage: s.vorlage, felder: s.felder ?? {} }];

function pruefeSeiten(seiten) {
  if (!Array.isArray(seiten) || !seiten.length) throw new StudioFehler('Ein Karussell braucht mindestens eine Seite');
  if (seiten.length > HOECHSTENS_SEITEN) throw new StudioFehler(`Höchstens ${HOECHSTENS_SEITEN} Seiten je Karussell`);
  return seiten.map((x) => {
    const felder = {};
    for (const [k, w] of Object.entries(x?.felder ?? {})) felder[pruefeKennung(k, 'Feld')] = String(w ?? '');
    return { vorlage: pruefeKennung(x?.vorlage, 'Vorlage'), felder };
  });
}

const heute = () => new Date().toLocaleDateString('sv-SE');

async function freieKennung(marke, wunsch, ordner) {
  let id = wunsch;
  for (let n = 2; await existiert(path.join(ordner, marke, id)); n += 1) id = `${wunsch}-${n}`;
  return id;
}

export async function liesStueck(marke, id, ordner = stueckeOrdner()) {
  const datei = path.join(stueckOrdner(marke, id, ordner), 'stueck.json');
  if (!(await existiert(datei))) throw new StudioFehler(`Kein Stück „${id}“ bei ${marke}`, 404);
  return { id, marke, ...(await liesJson(datei)) };
}

export async function listeStuecke(marke, ordner = stueckeOrdner()) {
  pruefeKennung(marke, 'Marke');
  let namen = [];
  try { namen = await readdir(path.join(ordner, marke)); } catch { return []; }
  const alle = [];
  for (const n of namen) {
    if (KENNUNG.test(n) && await existiert(path.join(ordner, marke, n, 'stueck.json'))) alle.push(await liesStueck(marke, n, ordner));
  }
  return alle.sort((a, b) => String(b.geaendert).localeCompare(String(a.geaendert)));
}

// Mit „seiten“ entsteht ein Karussell, sonst ein einzelnes Stück aus einer Vorlage.
export async function neuesStueck({ marke, vorlage, felder, name, seiten, format, variante }, ordner = stueckeOrdner()) {
  pruefeKennung(marke, 'Marke');
  if (seiten) {
    const titel = name || 'Karussell';
    const id = await freieKennung(marke, `${heute()}-${kennungAus(titel)}`, ordner);
    const jetzt = new Date().toISOString();
    const daten = { name: titel, format, variante: variante ?? 'dunkel', seiten: pruefeSeiten(seiten), erstellt: jetzt, geaendert: jetzt };
    await schreibeJson(path.join(ordner, marke, id, 'stueck.json'), daten);
    return { id, marke, ...daten };
  }
  const titel = name || vorlage.name;
  const id = await freieKennung(marke, `${heute()}-${kennungAus(titel)}`, ordner);
  const jetzt = new Date().toISOString();
  const daten = { name: titel, vorlage: vorlage.kennung, format: vorlage.formate[0], variante: (vorlage.varianten ?? ['dunkel'])[0], felder, erstellt: jetzt, geaendert: jetzt };
  await schreibeJson(path.join(ordner, marke, id, 'stueck.json'), daten);
  return { id, marke, ...daten };
}

export async function speichereStueck(marke, id, aenderung, ordner = stueckeOrdner()) {
  const alt = await liesStueck(marke, id, ordner);
  const daten = {
    name: String(aenderung.name ?? alt.name).slice(0, 80),
    ...(alt.seiten ? {} : { vorlage: alt.vorlage }),
    format: aenderung.format ?? alt.format,
    variante: aenderung.variante ?? alt.variante,
    ...(alt.seiten
      ? { seiten: aenderung.seiten ? pruefeSeiten(aenderung.seiten) : alt.seiten }
      : { felder: { ...alt.felder, ...(aenderung.felder ?? {}) } }),
    // Der Text, der beim Posten unter dem Bild steht. Geht als „text“ in die sammlung.json.
    beitragstext: beitragstext(aenderung.beitragstext ?? alt.beitragstext),
    erstellt: alt.erstellt,
    geaendert: new Date().toISOString(),
    ...(alt.board ? { board: alt.board } : {}),
    // design: null stellt das Stück wieder auf seine Vorlage um.
    ...(alt.design && aenderung.design !== null ? { design: alt.design } : {}),
  };
  await schreibeJson(path.join(stueckOrdner(marke, id, ordner), 'stueck.json'), daten);
  return { id, marke, ...daten };
}

export async function dupliziereStueck(marke, id, ordner = stueckeOrdner()) {
  const alt = await liesStueck(marke, id, ordner);
  const neu = await freieKennung(marke, `${heute()}-${kennungAus(alt.name)}`, ordner);
  await mkdir(path.join(ordner, marke, neu), { recursive: true });
  if (await existiert(path.join(ordner, marke, id, 'bilder'))) await cp(path.join(ordner, marke, id, 'bilder'), path.join(ordner, marke, neu, 'bilder'), { recursive: true });
  const jetzt = new Date().toISOString();
  const { id: _i, marke: _m, board: _b, design: _d, ...daten } = alt;
  await schreibeJson(path.join(ordner, marke, neu, 'stueck.json'), { ...daten, erstellt: jetzt, geaendert: jetzt });
  return liesStueck(marke, neu, ordner);
}

const BILDARTEN = { '.jpg': 1, '.jpeg': 1, '.png': 1, '.webp': 1, '.avif': 1, '.svg': 1 };

// seite (ab 1) nur beim Karussell: Das Bild gehört dann zu dieser Seite.
export async function speichereBild(marke, id, feld, dateiname, daten, ordner = stueckeOrdner(), seite = null) {
  pruefeKennung(feld, 'Feld');
  const endung = path.extname(dateiname).toLowerCase();
  if (!BILDARTEN[endung]) throw new StudioFehler('Bildformat nicht erlaubt (JPG, PNG, WebP, AVIF oder SVG)');
  const alt = await liesStueck(marke, id, ordner);
  // Beim Karussell trägt der Name einen Fingerabdruck des Inhalts, damit sich Seiten nicht gegenseitig Bilder überschreiben.
  const abdruck = alt.seiten ? `${createHash('sha1').update(daten).digest('hex').slice(0, 6)}-` : '';
  const name = `${feld}-${abdruck}${kennungAus(path.basename(dateiname, endung))}${endung}`;
  const ziel = path.join(stueckOrdner(marke, id, ordner), 'bilder');
  await mkdir(ziel, { recursive: true });
  await writeFile(path.join(ziel, name), daten);
  if (!alt.seiten) return speichereStueck(marke, id, { felder: { [feld]: name } }, ordner);
  const nr = Number(seite);
  if (!alt.seiten[nr - 1]) throw new StudioFehler(`Seite ${seite} gibt es nicht`);
  const seiten = alt.seiten.map((x, i) => (i === nr - 1 ? { ...x, felder: { ...x.felder, [feld]: name } } : x));
  return speichereStueck(marke, id, { seiten }, ordner);
}

// Vermerkt am Stück, als welche Version es aufs Projektboard ging. Ändert das Datum der Bearbeitung nicht.
export async function merkeBoard(marke, id, eintrag, ordner = stueckeOrdner()) {
  const { id: _i, marke: _m, ...daten } = await liesStueck(marke, id, ordner);
  daten.board = [eintrag, ...(daten.board ?? [])];
  await schreibeJson(path.join(stueckOrdner(marke, id, ordner), 'stueck.json'), daten);
}

// Vermerkt, dass das Stück jetzt den Stand aus Claude Design zeigt (design/geholt.json).
export async function merkeDesign(marke, id, eintrag, ordner = stueckeOrdner()) {
  const { id: _i, marke: _m, ...daten } = await liesStueck(marke, id, ordner);
  daten.design = eintrag;
  daten.geaendert = new Date().toISOString();
  await schreibeJson(path.join(stueckOrdner(marke, id, ordner), 'stueck.json'), daten);
}
