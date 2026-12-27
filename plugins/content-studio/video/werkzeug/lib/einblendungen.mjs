// Einblendungen (Spezifikation „Datenformate“): Bausteine aus Marke oder Stil als HyperFrames-Kompositionen
// unter animation/compositions/, Werte fest eingesetzt, Liste in einblendungen.json, Gesamtkomposition index.html.
import path from 'node:path';
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { fokusImBild } from './arbeitsvideo.mjs';
import { existiert, leseJson, schreibeJson } from './dateien.mjs';
import { leseProfil, markenOrdner } from './marke.mjs';
import { nacheinander } from './nacheinander.mjs';
import { leseProjekt, projektPfad } from './projekt.mjs';
import { leseStil, stileOrdner, stilMitMarke } from './videostil.mjs';
import { runden3 } from './zeit.mjs';
import { freistellungEntfernen, maskeAktuell, pruefeEbene, sprecherFreistellen } from './sprecher.mjs';

export const EINBLENDUNGEN_DATEI = 'einblendungen.json';
export const ANIMATION = 'animation';
export const EFFEKTE = ['punch-in', 'abdunkeln'];
// Bis zu 5 Spuren wie Ebenen in HyperFrames: eine höhere Spur liegt im Bild vorne.
export const SPUREN_BILD = 5;
export const nachSpur = (liste) => liste.map((e, i) => [e, i]).sort((a, b) => (a[0].spur ?? 1) - (b[0].spur ?? 1) || a[1] - b[1]).map(([e]) => e);               // ohne Komposition, macht das Arbeitsvideo
const STANDARD_DAUER = { 'punch-in': 3 };
const NAME = /^[a-z0-9][a-z0-9-]*$/;
const schluessel = (ordner) => `${path.resolve(ordner)}|einblendungen`;

export async function leseEinblendungen(ordner) {
  try {
    const liste = await leseJson(path.join(ordner, EINBLENDUNGEN_DATEI));
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

export async function leseArbeitsvideo(ordner) {
  try { return await leseJson(projektPfad(ordner, `${ANIMATION}/arbeitsvideo.json`)); } catch { return null; }
}

async function kontext(ordner) {
  const projekt = await leseProjekt(ordner);
  const profil = projekt.marke ? await leseProfil(projekt.marke).catch(() => null) : null;
  const stil = projekt.stil ? stilMitMarke(await leseStil(projekt.stil), profil, projekt) : null;
  return { projekt, profil, stil };
}

export const formatOrdner = (format) => (format === '9:16' ? '9x16' : '16x9');
const groesseVon = (format) => (format === '9:16' ? { breite: 1080, hoehe: 1920 } : { breite: 1920, hoehe: 1080 });

// Erst die Marke (bauchbinde, kapitelkarte, …) im Format des Projekts, dann der Stil (fokusrahmen, schlagwort).
// Im Hochformat nie still auf den 16:9-Baustein ausweichen (Review Focus 4, Plan Stufe 8).
function bausteinQuelle(name, { profil, stil, projekt }) {
  const format = projekt?.format ?? '16:9';
  const ausMarke = profil?.bausteine?.[format]?.[name];
  if (ausMarke) return path.join(markenOrdner(), profil.marke, ...ausMarke.split('/'));
  const ausStil = stil?.bausteine?.[name];
  // Die Bausteine der Stile sind für 16:9 gebaut (Prüfung Stufe 8, Befund 5), außer bei Stilen fürs Hochformat (reel-*).
  if (ausStil && format === '9:16' && stil.formate?.[0] !== '9:16') {
    throw new WerkzeugFehler(`Baustein ${name} gibt es im Stil ${stil.stil} nur für 16:9`, {
      code: 2, hinweis: 'Im Hochformat zeigt der Ausschnitt am Clip die wichtige Stelle; sonst eine freie Einblendung bauen',
    });
  }
  if (ausStil) return path.join(stileOrdner(), stil.stil, ...ausStil.split('/'));
  if (format === '9:16' && profil?.bausteine?.['16:9']?.[name]) {
    throw new WerkzeugFehler(`Baustein ${name} gibt es für 9:16 nicht in der Marke ${profil.marke}`, {
      code: 2, hinweis: `node werkzeug/cli.mjs marke vorschau ${profil.marke} legt die Bausteine 9:16 aus den Vorlagen an`,
    });
  }
  const moeglich = [...Object.keys(profil?.bausteine?.[format] ?? {}), ...Object.keys(stil?.bausteine ?? {}), ...EFFEKTE, 'frei'];
  throw new WerkzeugFehler(`Baustein ${name} gibt es für dieses Projekt nicht`, { code: 2, hinweis: `Möglich: ${moeglich.join(', ')}` });
}

const dauerAus = (html) => Number(/data-duration="([\d.]+)"/.exec(html)?.[1] ?? 4);

// Bausteine lesen ihre Werte aus der Adresse (Musterseite). Im Projekt stehen sie fest im Skript, damit
// HyperFrames und die Abnahme dasselbe zeigen. Ids werden eindeutig (e1-bauchbinde), Pfade zeigen in animation/.
export function festeWerte(html, { alt, neu, werte = {}, dauer }) {
  const text = new URLSearchParams(Object.entries(werte).map(([k, v]) => [k, String(v)])).toString();
  return html
    .replaceAll('../../theme.css', '../theme.css')
    .replaceAll('../../assets/', '../assets/')
    .replaceAll('new URLSearchParams(location.search)', `new URLSearchParams(${JSON.stringify(text).replaceAll('<', '\\u003c')})`)
    .replaceAll(`data-composition-id="${alt}"`, `data-composition-id="${neu}"`)
    .replaceAll(`__timelines['${alt}']`, `__timelines['${neu}']`)
    .replace(/data-duration="[^"]*"/g, `data-duration="${dauer}"`);
}

// Lage aus der Abnahme (Baustein im Bild verschoben oder skaliert): x, y in Pixeln des Bildes, skala um die linke obere Ecke.
// Steht als eigener Stilblock in der Komposition, damit Vorschau und HyperFrames-Render dasselbe zeigen.
const LAGE_BLOCK = /\n?<style data-lage>[\s\S]*?<\/style>/g;
export function pruefeLage(lage) {
  if (lage === null || lage === undefined) return lage ?? null;
  const [x, y, skala] = [lage.x, lage.y, lage.skala ?? 1].map(Number);
  if (![x, y, skala].every(Number.isFinite) || skala < 0.1 || skala > 5) {
    throw new WerkzeugFehler('lage braucht x, y in Pixeln und skala von 0.1 bis 5', { code: 2 });
  }
  const r = (z) => Math.round(z * 1000) / 1000;
  return { x: Math.round(x), y: Math.round(y), skala: r(skala) };
}
export function mitLage(html, komposition, lage) {
  const ohne = html.replace(LAGE_BLOCK, '');
  if (!lage) return ohne;
  const css = `[data-composition-id="${komposition}"] { transform: translate(${lage.x}px, ${lage.y}px) scale(${lage.skala}); transform-origin: 0 0; }`;
  return ohne.replace('</head>', `<style data-lage>${css}</style>\n</head>`);
}

export function indexHtml(liste, dauer, g = { breite: 1920, hoehe: 1080 }) {
  const d = runden3(dauer);
  const spuren = nachSpur(liste.filter((e) => e.datei)).map((e, i) => `  <div id="${e.id}" data-composition-id="${e.komposition}" `
    + `data-composition-src="${e.datei}" data-start="${e.start}" data-duration="${e.dauer}" data-track-index="${i + 1}"></div>`);
  return [
    '<!doctype html>',
    '<html lang="de">',
    '<head>',
    '<meta charset="UTF-8">',
    `<meta name="viewport" content="width=${g.breite}, height=${g.hoehe}">`,
    `<style>* { margin: 0; padding: 0; } html, body { width: ${g.breite}px; height: ${g.hoehe}px; overflow: hidden; background: #000; }</style>`,
    '</head>',
    '<body>',
    '<!-- Erzeugt von cli.mjs weitergeben-render und einblendung …, nicht von Hand ändern. -->',
    `<div id="root" data-composition-id="root" data-start="0" data-duration="${d}" data-width="${g.breite}" data-height="${g.hoehe}" data-fps="30">`,
    `  <video id="schnitt" class="clip" src="assets/schnitt.mp4" data-start="0" data-duration="${d}" data-track-index="0" data-has-audio="true" `
      + `playsinline style="position:absolute;left:0;top:0;width:${g.breite}px;height:${g.hoehe}px"></video>`,
    ...spuren,
    '</div>',
    // hyperframes check verlangt eine Zeitleiste der Wurzel; die Bewegung steckt in den Kompositionen.
    '<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>',
    "<script>window.__timelines = window.__timelines || {}; window.__timelines['root'] = gsap.timeline({ paused: true });</script>",
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

export async function schreibeIndex(ordner) {
  const info = await leseArbeitsvideo(ordner);
  if (!info) return;
  const projekt = await leseProjekt(ordner);
  await writeFile(projektPfad(ordner, `${ANIMATION}/index.html`), indexHtml(await leseEinblendungen(ordner), info.dauer, groesseVon(projekt.format)), 'utf8');
}

export async function animationAnlegen(ordner, profil) {
  const ziel = projektPfad(ordner, ANIMATION);
  await mkdir(path.join(ziel, 'compositions'), { recursive: true });
  if (!profil) return;
  const quelle = path.join(markenOrdner(), profil.marke);
  await copyFile(path.join(quelle, 'theme.css'), path.join(ziel, 'theme.css'));
  if (await existiert(path.join(quelle, 'assets'))) await cp(path.join(quelle, 'assets'), path.join(ziel, 'assets'), { recursive: true });
}

const fokusStandard = (stil) => (stil?.fokus
  ? { farbe: stil.fokus.rahmen.farbe, breite: stil.fokus.rahmen.breite, radius: stil.fokus.rahmen.radius, abdunkeln: stil.fokus.abdunkeln }
  : {});

// einblendungen.json behält den Bereich der Quelle (daraus zoomt das Arbeitsvideo); die Komposition zeichnet ihn
// im gezoomten Bild.
const imBild = (baustein, w, stil) => (baustein === 'fokusrahmen' && stil?.fokus?.zoom ? { ...w, ...fokusImBild(w, stil.fokus.zoom) } : w);

// Hintergrund abdunkeln, solange die Einblendung läuft (0 bis 0.9); der Sprecher bleibt per Personenmaske hell.
export const ABDUNKELN_MAX = 0.9;
export function pruefeAbdunkeln(wert) {
  if (wert === undefined || wert === null || wert === '') return 0;
  const a = Number(wert);
  if (!Number.isFinite(a) || a < 0 || a > ABDUNKELN_MAX) throw new WerkzeugFehler(`abdunkeln geht von 0 bis ${ABDUNKELN_MAX}`, { code: 2, hinweis: 'z. B. --abdunkeln 0.4 für 40 Prozent' });
  return Math.round(a * 100) / 100;
}
// Braucht die Einblendung die Personenmaske (hinter dem Sprecher oder Hintergrund abgedunkelt)?
export const brauchtMaske = (e) => e.ebene === 'hinter' || (e.abdunkeln ?? 0) > 0;

async function baue(ordner, { id, baustein, start, dauer, werte = {}, datei = null, name = null, ebene, maske = null, spur = 1, lage = null, abdunkeln = 0 }, k, info) {
  const { profil, stil } = k;
  const frei = baustein === 'frei';
  if (frei && !datei) {
    throw new WerkzeugFehler('Freie Einblendung braucht --datei <komposition.html>', {
      code: 2, hinweis: "Im HTML data-composition-id=\"frei\" und window.__timelines['frei'] verwenden",
    });
  }
  const kurz = frei ? (name ?? 'frei') : baustein;
  if (!NAME.test(String(kurz))) throw new WerkzeugFehler(`Name ${kurz} geht nicht`, { code: 2, hinweis: 'Nur a-z, 0-9 und -' });
  const html = EFFEKTE.includes(baustein) ? null : await readFile(frei ? path.resolve(datei) : bausteinQuelle(baustein, k), 'utf8');
  const s = runden3(Number(start ?? 0));
  // Abdunkeln ohne Angabe: vom Start bis zum Ende des Videos.
  const d = runden3(Number(dauer ?? (html ? dauerAus(html) : STANDARD_DAUER[baustein] ?? info.dauer - s)));
  if (!Number.isFinite(s) || s < 0 || !(d > 0)) throw new WerkzeugFehler('start ab 0 und dauer über 0 nötig', { code: 2 });
  if (s + d > info.dauer + 0.001) {
    throw new WerkzeugFehler(`Einblendung endet bei ${runden3(s + d)} s, das Arbeitsvideo ist nur ${info.dauer} s lang`, {
      code: 2, hinweis: 'start oder dauer kürzer wählen',
    });
  }
  const sp = Number(spur ?? 1);
  if (!Number.isInteger(sp) || sp < 1 || sp > SPUREN_BILD) throw new WerkzeugFehler(`spur geht von 1 bis ${SPUREN_BILD}`, { code: 2 });
  const w = { ...(baustein === 'fokusrahmen' ? fokusStandard(stil) : {}), ...werte, dauer: d };
  const eintrag = {
    id, start: s, dauer: d, spur: sp, baustein: frei ? null : baustein, name: frei ? kurz : null, werte: w,
    datei: null, komposition: null, ebene: pruefeEbene(ebene), maske: null, geaendert: new Date().toISOString(),
  };
  const l = html ? pruefeLage(lage) : null;
  if (l) eintrag.lage = l;
  const ab = pruefeAbdunkeln(baustein === 'abdunkeln' && !abdunkeln ? 0.4 : abdunkeln);
  if (ab) eintrag.abdunkeln = ab;
  if (eintrag.ebene === 'hinter' && !html) throw new WerkzeugFehler(`${baustein} hat kein Bild, Ebene hinter geht nur mit Komposition`, { code: 2 });
  if (ab && !html && baustein !== 'abdunkeln') throw new WerkzeugFehler(`${baustein} hat kein Bild, abdunkeln geht nur mit Komposition`, { code: 2 });
  if (html) {
    eintrag.komposition = `${id}-${kurz}`;
    eintrag.datei = `compositions/${eintrag.komposition}.html`;
    if (!(await existiert(projektPfad(ordner, `${ANIMATION}/theme.css`)))) await animationAnlegen(ordner, profil);
    await mkdir(projektPfad(ordner, `${ANIMATION}/compositions`), { recursive: true });
    await writeFile(projektPfad(ordner, `${ANIMATION}/${eintrag.datei}`),
      mitLage(festeWerte(html, { alt: frei ? 'frei' : baustein, neu: eintrag.komposition, werte: imBild(baustein, w, stil), dauer: d }), eintrag.komposition, l), 'utf8');
  }
  // Hinter dem Sprecher oder abgedunkelt: Maske nur neu rechnen, wenn sich Zeitraum oder Arbeitsvideo geändert haben.
  if (brauchtMaske(eintrag)) {
    eintrag.maske = maskeAktuell({ ...eintrag, maske }, info) ? maske : await sprecherFreistellen(ordner, eintrag, info);
  } else if (maske) {
    await freistellungEntfernen(ordner, eintrag);
  }
  return eintrag;
}

async function speichere(ordner, liste, info, projekt) {
  await schreibeJson(path.join(ordner, EINBLENDUNGEN_DATEI), liste);
  await writeFile(projektPfad(ordner, `${ANIMATION}/index.html`), indexHtml(liste, info.dauer, groesseVon(projekt?.format)), 'utf8');
}

async function vorbereiten(ordner) {
  const info = await leseArbeitsvideo(ordner);
  if (!info) {
    throw new WerkzeugFehler('Noch kein Arbeitsvideo', { hinweis: `node werkzeug/cli.mjs weitergeben-render --projekt "${ordner}"` });
  }
  return { info, k: await kontext(ordner), liste: await leseEinblendungen(ordner) };
}

export function neueEinblendung(ordner, angaben) {
  return nacheinander(schluessel(ordner), async () => {
    const { info, k, liste } = await vorbereiten(ordner);
    const nr = liste.reduce((m, e) => Math.max(m, Number(/^e(\d+)$/.exec(e.id)?.[1] ?? 0)), 0) + 1;
    const eintrag = await baue(ordner, { ...angaben, id: `e${nr}` }, k, info);
    liste.push(eintrag);
    await speichere(ordner, liste, info, k.projekt);
    return eintrag;
  });
}

function finde(liste, id) {
  const i = liste.findIndex((e) => e.id === id);
  if (i < 0) throw new WerkzeugFehler(`Einblendung ${id} gibt es nicht`, { code: 2, hinweis: 'node werkzeug/cli.mjs einblendung liste --projekt <ordner>' });
  return i;
}

// Freie Einblendungen ohne neue --datei bauen aus ihrer eigenen Komposition neu (Id ist dort schon eingesetzt).
export function aendereEinblendung(ordner, id, { start, dauer, werte, datei, ebene, spur, lage, abdunkeln } = {}) {
  return nacheinander(schluessel(ordner), async () => {
    const { info, k, liste } = await vorbereiten(ordner);
    const i = finde(liste, id);
    const alt = liste[i];
    const quelle = datei ?? (alt.baustein ? null : projektPfad(ordner, `${ANIMATION}/${alt.datei}`));
    liste[i] = await baue(ordner, {
      id, baustein: alt.baustein ?? 'frei', name: alt.name, datei: quelle,
      start: start ?? alt.start, dauer: dauer ?? alt.dauer, werte: { ...alt.werte, ...(werte ?? {}) },
      ebene: ebene ?? alt.ebene, maske: alt.maske ?? null, spur: spur ?? alt.spur,
      lage: lage === undefined ? alt.lage ?? null : lage,
      abdunkeln: abdunkeln === undefined ? alt.abdunkeln ?? 0 : abdunkeln,
    }, k, info);
    await speichere(ordner, liste, info, k.projekt);
    return liste[i];
  });
}

// Nach neuem Arbeitsvideo oder vor der Endfassung: Masken der Einblendungen hinter dem Sprecher nachziehen.
export function maskenAuffrischen(ordner) {
  return nacheinander(schluessel(ordner), async () => {
    const info = await leseArbeitsvideo(ordner);
    const liste = await leseEinblendungen(ordner);
    let neu = 0;
    for (const e of liste) {
      if (!brauchtMaske(e) || maskeAktuell(e, info)) continue;
      e.maske = await sprecherFreistellen(ordner, e, info);
      e.geaendert = new Date().toISOString();
      neu += 1;
    }
    if (neu) await schreibeJson(path.join(ordner, EINBLENDUNGEN_DATEI), liste);
    return neu;
  });
}

export function entferneEinblendung(ordner, id) {
  return nacheinander(schluessel(ordner), async () => {
    const { info, k, liste } = await vorbereiten(ordner);
    const [weg] = liste.splice(finde(liste, id), 1);
    if (weg.datei) await rm(projektPfad(ordner, `${ANIMATION}/${weg.datei}`), { force: true });
    if (weg.maske) await freistellungEntfernen(ordner, weg);
    await speichere(ordner, liste, info, k.projekt);
    return { entfernt: id };
  });
}
