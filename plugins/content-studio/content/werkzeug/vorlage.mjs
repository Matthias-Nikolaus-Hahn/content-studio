// Vorlagen laden und prüfen. Eine Vorlage kennt keine Marke: keine festen Farben, keine festen Schriften.
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';
import { WURZEL, StudioFehler, existiert, liesJson, pruefeKennung, KENNUNG } from './dateien.mjs';

export const vorlagenOrdner = (wurzel = WURZEL) => path.join(wurzel, 'vorlagen');

export async function ladeVorlage(kennung, ordner = vorlagenOrdner()) {
  pruefeKennung(kennung, 'Vorlage');
  const o = path.join(ordner, kennung);
  if (!(await existiert(path.join(o, 'vorlage.json')))) throw new StudioFehler(`Keine Vorlage „${kennung}“`, 404);
  const [daten, html, css] = await Promise.all([
    liesJson(path.join(o, 'vorlage.json')),
    readFile(path.join(o, 'vorlage.html'), 'utf8'),
    readFile(path.join(o, 'vorlage.css'), 'utf8'),
  ]);
  return { kennung, ...daten, html, css };
}

export async function listeVorlagen(ordner = vorlagenOrdner()) {
  const namen = (await readdir(ordner)).filter((n) => KENNUNG.test(n)).sort();
  const alle = [];
  for (const n of namen) if (await existiert(path.join(ordner, n, 'vorlage.json'))) alle.push(await ladeVorlage(n, ordner));
  return alle.sort((a, b) => (a.reihenfolge ?? 99) - (b.reihenfolge ?? 99));
}

// Gemeinsame Teile wie die Absender-Zeile: vorlagen/_teile/<name>.html, eingebunden mit {{> name}}.
export async function ladeTeile(ordner = vorlagenOrdner()) {
  const o = path.join(ordner, '_teile');
  const teile = {};
  for (const n of await readdir(o)) if (n.endsWith('.html')) teile[n.slice(0, -5)] = await readFile(path.join(o, n), 'utf8');
  return teile;
}

const FELDARTEN = ['text', 'liste', 'bild', 'auswahl'];

export function pruefeVorlage(v, formate, teile = {}) {
  const fehler = [];
  const html = v.html.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, n) => teile[n] ?? '');
  if (!v.name) fehler.push('vorlage.json: name fehlt');
  for (const f of v.formate ?? []) if (!formate[f]) fehler.push(`vorlage.json: Format „${f}“ gibt es nicht`);
  if (!v.formate?.length) fehler.push('vorlage.json: formate fehlt');
  for (const f of v.felder ?? []) {
    if (!KENNUNG.test(f.id ?? '')) fehler.push(`Feld-Kennung ungültig: ${f.id}`);
    if (!FELDARTEN.includes(f.art)) fehler.push(`Feld ${f.id}: Art „${f.art}“ gibt es nicht`);
    if (f.art !== 'bild' && !html.includes(`{{${f.id}}}`) && !html.includes(`{{#${f.id}}}`)) fehler.push(`Feld ${f.id} kommt in vorlage.html nicht vor`);
  }
  const css = v.css.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/border-(left|inline-start)/.test(css)) fehler.push('vorlage.css: Rand nur links ist nicht erlaubt (Boxen nie mit einseitigem linkem Rand)');
  if (/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css)) fehler.push('vorlage.css: feste Farbe gefunden, erlaubt sind nur die Variablen der Marke');
  for (const m of css.matchAll(/font-family\s*:\s*([^;}]+)/g)) {
    if (!/^var\(--f-(titel|text)\)$/.test(m[1].trim())) fehler.push(`vorlage.css: feste Schrift „${m[1].trim()}“, erlaubt sind var(--f-titel) und var(--f-text)`);
  }
  return fehler;
}

// Startwerte eines neuen Stücks: das Beispiel der Vorlage oder eine Vorgabe aus der Marke.
export function startwerte(v, marke, sprache = 'de') {
  const felder = {};
  for (const f of v.felder ?? []) {
    if (f.vorgabe === 'marke.name') felder[f.id] = marke.name;
    else if (f.vorgabe === 'marke.zusatz') felder[f.id] = marke.zusatz;
    else felder[f.id] = (sprache === 'en' && f.beispielEn) || (f.beispiel ?? '');
  }
  return felder;
}
