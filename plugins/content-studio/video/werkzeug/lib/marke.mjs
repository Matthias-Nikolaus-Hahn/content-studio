// Markenprofile (Spezifikation E4): aus marke.json mechanisch, aus design.md über Werte, die Claude liest.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { existiert, leseJson } from './dateien.mjs';
import { datenOrdner, markenQuellen } from './einstellungen.mjs';
import { vorschauHtml } from './marke-vorschau.mjs';

export const BAUSTEINE = ['bauchbinde', 'kapitelkarte', 'intro', 'outro', 'untertitel'];
export const NAME_MUSTER = /^[a-z0-9][a-z0-9-]*$/;

export const markenOrdner = (env = process.env) => env.VIDEO_STUDIO_MARKEN ?? path.join(datenOrdner({ env }), 'marken');
export const pruefsumme = (text) => createHash('sha256').update(text).digest('hex');

// Welche Rolle aus marke.json welche Profilfarbe wird; die erste vorhandene gewinnt.
export const FARB_ROLLEN = {
  bg: ['tief', 'dunkel', 'band'],
  flaeche: ['band', 'dunkel', 'tief'],
  fg: ['papier', 'hell', 'papier2'],
  brand: ['dunkel', 'band', 'tief'],
  accent: ['signal'],
  muted: ['gedaempft', 'mittel'],
  hell: ['papier', 'hell', 'papier2'],
};
const PFLICHT = ['bg', 'fg', 'accent'];
const ERSATZ = { flaeche: 'bg', brand: 'bg', muted: 'fg', hell: 'fg' };

// Was nur Videos brauchen. Steht nicht in der Markenquelle, bleibt beim Abgleich stehen.
export const VIDEO_ZUSAETZE = ['intro', 'bauchbinde', 'untertitel', 'stilwerte', 'bausteine', 'geloeschteBausteine', 'farbe', 'klang', 'titelGewicht'];
const VIDEO_LEER = () => ({ intro: null, bauchbinde: null, untertitel: null, stilwerte: {}, bausteine: { '16:9': {}, '9:16': {} } });

function ergaenzeFarben(farben) {
  const f = { ...farben };
  for (const [ziel, von] of Object.entries(ERSATZ)) f[ziel] ??= f[von];
  const fehlt = PFLICHT.filter((k) => !f[k]);
  if (fehlt.length) {
    throw new WerkzeugFehler(`Farbe fehlt: ${fehlt.join(', ')}`, {
      code: 2, hinweis: 'Rolle aus marke.json zuordnen, zum Beispiel --rollen accent=signal,bg=dunkel',
    });
  }
  return f;
}

function farbenAus(liste, eigene = {}) {
  const nachRolle = Object.fromEntries((liste ?? []).filter((f) => f.rolle && f.hex).map((f) => [f.rolle, f.hex]));
  const farben = {};
  const genutzt = {};
  for (const [ziel, rollen] of Object.entries(FARB_ROLLEN)) {
    const rolle = [eigene[ziel], ...rollen].filter(Boolean).find((r) => nachRolle[r]);
    if (rolle) {
      farben[ziel] = nachRolle[rolle];
      genutzt[ziel] = rolle;
    }
  }
  return { farben: ergaenzeFarben(farben), palette: nachRolle, genutzt };
}

const zahlAus = (text) => Number(/\b([1-9]00)\b/.exec(String(text ?? ''))?.[1]) || null;

function schriftenAus(schrift) {
  const dateien = schrift?.dateien ?? [];
  const eine = (teil, standard, ausText) => (teil?.familie ? {
    familie: teil.familie,
    gewicht: teil.gewicht ?? (ausText ? zahlAus(teil.text) : null) ?? standard,
    art: teil.art ?? null,
    dateien: dateien.filter((d) => d.familie === teil.familie)
      .map((d) => ({ datei: `assets/fonts/${d.datei}`, gewicht: d.gewicht ?? String(standard), stil: d.stil ?? 'normal' })),
  } : null);
  // Titel: Gewicht aus dem Text („Light 300“), Fließtext immer 400, wenn nichts angegeben ist.
  return { display: eine(schrift?.titel, 600, true), body: eine(schrift?.text, 400, false) };
}

const RUHIG = ['ruhig', 'souverän', 'klar', 'präzise', 'zurückhaltend', 'seriös'];
const LEBHAFT = ['lebendig', 'mutig', 'frech', 'energisch', 'verspielt', 'laut'];

// Startwert für die Bewegung, Claude schlägt im Skill-Schritt „Marke einrichten“ den endgültigen vor.
export function tempoVorschlag(wirkung) {
  const w = wirkung.map((x) => String(x).toLowerCase());
  const ruhig = w.filter((x) => RUHIG.includes(x)).length;
  const lebhaft = w.filter((x) => LEBHAFT.includes(x)).length;
  if (lebhaft > ruhig) return { beat: 0.4, kurve: 'power3.out' };
  if (ruhig > lebhaft) return { beat: 0.6, kurve: 'power2.out' };
  return { beat: 0.5, kurve: 'power2.out' };
}

export function profilAusMarkeJson(daten, { marke, pfad, text, rollen = {} }) {
  const g = daten.gestaltung ?? {};
  const { farben, palette, genutzt } = farbenAus(g.farben, rollen);
  const wirkung = (daten.wirkung?.woerter ?? []).map((w) => w.wort).filter(Boolean);
  return {
    version: 1,
    marke,
    name: daten.meta?.kunde ?? marke,
    quelle: { art: 'marke.json', pfad, version: daten.meta?.version ?? null, datum: daten.meta?.datum ?? null, pruefsumme: pruefsumme(text) },
    farbRollen: genutzt,
    farben,
    palette,
    verlauf: g.verlauf ?? null,
    schriften: schriftenAus(g.schrift),
    logo: { hell: g.marke?.logoHell ? `assets/${g.marke.logoHell}` : null, dunkel: g.marke?.logoDunkel ? `assets/${g.marke.logoDunkel}` : null },
    ecken: { bild: g.ecken?.bild ?? 8, knopf: g.ecken?.knopf ?? 8 },
    tempo: { ...tempoVorschlag(wirkung), wirkung },
    ...VIDEO_LEER(),
  };
}

// design.md hat kein festes Format: Claude liest die Werte und übergibt sie als JSON (Form in marke-einrichten.md).
// Schrift- und Logodateien stehen dort als absolute Pfade und werden nach assets/ kopiert.
export function profilAusWerten(w, { marke, pfad, text }) {
  const kopien = [];
  const datei = (von, unter) => {
    if (!von) return null;
    const nach = `assets/${unter}/${path.basename(von)}`;
    if (!kopien.some((k) => k.nach === nach)) kopien.push({ von, nach });
    return nach;
  };
  const schrift = (s) => (s?.familie ? {
    familie: s.familie, gewicht: s.gewicht ?? 400, art: s.art ?? null,
    dateien: (s.dateien ?? []).map((d) => ({ datei: datei(d.datei, 'fonts'), gewicht: d.gewicht ?? String(s.gewicht ?? 400), stil: d.stil ?? 'normal' })),
  } : null);
  const wirkung = w.wirkung ?? [];
  const profil = {
    version: 1,
    marke,
    name: w.name ?? marke,
    quelle: { art: 'design.md', pfad, version: null, datum: null, pruefsumme: pruefsumme(text) },
    farbRollen: {},
    farben: ergaenzeFarben(w.farben ?? {}),
    palette: {},
    verlauf: w.verlauf ?? null,
    schriften: { display: schrift(w.schriften?.display), body: schrift(w.schriften?.body) },
    logo: { hell: datei(w.logo?.hell, 'logo'), dunkel: datei(w.logo?.dunkel, 'logo') },
    ecken: { bild: w.ecken?.bild ?? 8, knopf: w.ecken?.knopf ?? 8 },
    tempo: { ...tempoVorschlag(wirkung), wirkung },
    ...VIDEO_LEER(),
  };
  return { profil, kopien };
}

// Für marke.json: alle Dateien liegen unter <ordner der marke.json>/assets/ mit demselben Pfad wie im Profil.
export function kopienFuer(profil, assets) {
  const pfade = [
    ...[profil.schriften?.display, profil.schriften?.body].filter(Boolean).flatMap((s) => s.dateien.map((d) => d.datei)),
    profil.logo?.hell, profil.logo?.dunkel,
  ].filter(Boolean);
  return [...new Set(pfade)].map((nach) => ({ von: path.join(assets, ...nach.replace(/^assets\//, '').split('/')), nach }));
}

// Neue Werte aus der Quelle, die Video-Zusätze und das eingestellte Tempo von vorher.
export function abgleichenProfil(alt, neu) {
  const behalten = Object.fromEntries(VIDEO_ZUSAETZE.filter((k) => alt[k] !== undefined).map((k) => [k, alt[k]]));
  return {
    ...neu,
    ...behalten,
    tempo: { ...neu.tempo, beat: alt.tempo?.beat ?? neu.tempo.beat, kurve: alt.tempo?.kurve ?? neu.tempo.kurve },
  };
}

const KOPF = '/* Erzeugt von cli.mjs marke ableiten|abgleichen|vorschau aus profil.json. Nicht von Hand ändern. */';

export function themeCss(p) {
  const f = p.farben;
  const s = p.schriften ?? {};
  const familie = (x) => (x ? `'${x.familie}', system-ui, sans-serif` : 'system-ui, sans-serif');
  const gesehen = new Set();
  const faces = [];
  for (const x of [s.display, s.body].filter(Boolean)) {
    for (const d of x.dateien ?? []) {
      if (gesehen.has(d.datei)) continue;
      gesehen.add(d.datei);
      faces.push(`@font-face { font-family: '${x.familie}'; src: url('${d.datei}') format('woff2'); font-weight: ${d.gewicht ?? 400}; font-style: ${d.stil ?? 'normal'}; font-display: block; }`);
    }
  }
  const werte = {
    '--bg': f.bg, '--fg': f.fg, '--brand': f.brand, '--accent': f.accent, '--muted': f.muted, '--surface': f.flaeche, '--light': f.hell,
    '--font-display': familie(s.display), '--font-body': familie(s.body ?? s.display),
    '--weight-display': p.titelGewicht ?? s.display?.gewicht ?? 600, '--weight-body': s.body?.gewicht ?? 400,
    '--radius': `${p.ecken?.bild ?? 8}px`, '--radius-pill': `${p.ecken?.knopf ?? 8}px`,
    '--dur-beat': `${p.tempo?.beat ?? 0.5}s`, '--ease': p.tempo?.kurve ?? 'power2.out',
    '--gradient': p.verlauf ?? `linear-gradient(90deg, ${f.accent}, ${f.accent})`,
  };
  return [KOPF, ...faces, ':root {', ...Object.entries(werte).map(([k, v]) => `  ${k}: ${v};`), '}', ''].join('\n');
}

export async function leseProfil(marke, ordner = markenOrdner()) {
  const datei = path.join(ordner, String(marke), 'profil.json');
  if (!NAME_MUSTER.test(String(marke)) || !(await existiert(datei))) {
    throw new WerkzeugFehler(`Marke ${marke} nicht gefunden`, { hinweis: 'Vorhandene Marken: node werkzeug/cli.mjs marke liste' });
  }
  return leseJson(datei);
}

// Quellen aus dem Marken-Ordner stehen ohne festen Pfad im Profil („ort“: „marken“, „pfad“: „<marke>/marke.json“),
// damit sie auf jedem Rechner gefunden werden. Ältere Profile haben den vollen Pfad.
export const quellePfad = (quelle, basis) => (quelle.ort === 'marken' ? path.join(basis, ...quelle.pfad.split('/')) : quelle.pfad);

export function quelleOrt(datei, basis) {
  const rel = path.relative(basis, datei);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return { pfad: datei };
  return { ort: 'marken', pfad: rel.split(path.sep).join('/') };
}

export async function quelleStand(profil, basis = null) {
  try {
    const datei = quellePfad(profil.quelle, basis ?? (await markenQuellen()));
    return pruefsumme(await readFile(datei, 'utf8')) === profil.quelle.pruefsumme ? 'gleich' : 'geaendert';
  } catch {
    return 'fehlt';
  }
}

export async function listeMarken(ordner = markenOrdner()) {
  let eintraege = [];
  try { eintraege = await readdir(ordner, { withFileTypes: true }); } catch { return []; }
  const marken = [];
  for (const e of eintraege) {
    if (!e.isDirectory() || !NAME_MUSTER.test(e.name)) continue;
    const datei = path.join(ordner, e.name, 'profil.json');
    if (!(await existiert(datei))) continue;
    try {
      const p = await leseJson(datei);
      marken.push({ marke: e.name, name: p.name, quelle: await quelleStand(p), farben: p.farben });
    } catch {
      marken.push({ marke: e.name, name: e.name, quelle: 'unlesbar', farben: {} });
    }
  }
  return marken.sort((a, b) => a.marke.localeCompare(b.marke));
}

// Marken mit marke.json im Marken-Ordner, für die es noch kein Video-Profil gibt.
export async function markenOhneProfil(basis, ordner = markenOrdner()) {
  const eintraege = await readdir(basis, { withFileTypes: true }).catch(() => []);
  const liste = [];
  for (const e of eintraege) {
    if (!NAME_MUSTER.test(e.name) || (await existiert(path.join(ordner, e.name, 'profil.json')))) continue;
    const daten = await leseJson(path.join(basis, e.name, 'marke.json')).catch(() => null);
    if (daten) liste.push({ marke: e.name, name: daten.meta?.kunde ?? e.name });
  }
  return liste.sort((a, b) => a.marke.localeCompare(b.marke));
}

export function parseRollen(text) {
  if (!text || text === true) return {};
  return Object.fromEntries(String(text).split(',').map((t) => t.split('=').map((x) => x.trim())).filter(([k, v]) => k && v));
}

// Baustein einer Marke löschen: Eintrag aus dem Profil, Datei in den Papierkorb der Marke (nicht endgültig weg),
// Musterseite neu. Der Name wird gemerkt, damit abgleichen und vorschau ihn nicht aus den Vorlagen zurückholen.
// Projekte, die den Baustein schon benutzen, behalten ihre eigene Kopie.
export async function loescheBaustein(marke, name, format, ordner = markenOrdner()) {
  if (!['16:9', '9:16'].includes(format)) throw new WerkzeugFehler(`Format ${format} gibt es nicht`, { code: 2 });
  const profil = await leseProfil(marke, ordner);
  const relativ = profil.bausteine?.[format]?.[name];
  if (!relativ) throw new WerkzeugFehler(`Baustein ${name} (${format}) gibt es in der Marke ${marke} nicht`, { code: 2 });
  const basis = path.join(ordner, marke);
  const datei = path.resolve(basis, relativ);
  if (!datei.startsWith(path.join(basis, 'bausteine') + path.sep)) throw new WerkzeugFehler('Baustein liegt außerhalb der Marke', { code: 2 });
  let papierkorb = null;
  if (await existiert(datei)) {
    const korb = path.join(basis, 'papierkorb');
    await mkdir(korb, { recursive: true });
    const stempel = new Date().toISOString().replace(/[:.]/g, '-');
    papierkorb = path.join('papierkorb', `${stempel}-${format.replace(':', 'x')}-${name}.html`);
    await rename(datei, path.join(basis, papierkorb));
  }
  delete profil.bausteine[format][name];
  const weg = profil.geloeschteBausteine ?? {};
  weg[format] = [...new Set([...(weg[format] ?? []), name])];
  profil.geloeschteBausteine = weg;
  await writeFile(path.join(basis, 'profil.json'), `${JSON.stringify(profil, null, 2)}\n`, 'utf8');
  await writeFile(path.join(basis, 'vorschau.html'), vorschauHtml(profil), 'utf8');
  return { marke, name, format, papierkorb };
}
