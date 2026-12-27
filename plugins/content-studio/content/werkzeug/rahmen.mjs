// Setzt Marke, Vorlage und Stück zu einer HTML-Seite in genau der Pixelgröße des Formats zusammen.
// Vorschau im Studio und Ausgabe als PNG oder PDF benutzen dieselbe Seite.
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { WURZEL, StudioFehler } from './dateien.mjs';
import { tokens, schriftCss } from './marke.mjs';

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Text aus einem Feld: HTML entschärfen, *Wort* wird zur Betonung, Zeilenwechsel bleiben.
export function text(wert) {
  if (wert == null) return '';
  return escape(wert).replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
}

const wert = (pfad, ctx) => (pfad === '.' ? ctx['.'] : pfad.split('.').reduce((o, k) => o?.[k], ctx));
const leer = (w) => w == null || w === '' || w === false || (Array.isArray(w) && !w.length);

// Kleine Platzhalter-Sprache: {{feld}}, {{#feld}}…{{/feld}} (wenn gefüllt, bei Listen je Eintrag mit {{.}} und {{nr}}),
// {{^feld}}…{{/feld}} (wenn leer), {{> teil}}.
export function fuelle(vorlage, ctx, teile = {}) {
  let t = vorlage.replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, n) => teile[n] ?? '');
  t = t.replace(/\{\{([#^])([\w.]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_, art, pfad, innen) => {
    const w = wert(pfad, ctx);
    if (art === '^') return leer(w) ? fuelle(innen, ctx) : '';
    if (leer(w)) return '';
    if (Array.isArray(w)) return w.map((x, i) => fuelle(innen, { ...ctx, '.': x, nr: String(i + 1).padStart(2, '0') })).join('');
    return fuelle(innen, ctx);
  });
  return t.replace(/\{\{([\w.]+)\}\}/g, (_, pfad) => text(wert(pfad, ctx)));
}

const initialen = (name) => String(name ?? '').replace(/\*/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

// Feldinhalte so aufbereiten, wie die Vorlage sie braucht: Listen als Zeilen, Bilder als Adresse.
export function inhalt(vorlage, felder, { marke, variante, bildBasis }) {
  const ctx = {};
  for (const f of vorlage.felder ?? []) {
    const w = felder?.[f.id] ?? '';
    if (f.art === 'liste') ctx[f.id] = String(w).split('\n').map((z) => z.trim()).filter(Boolean);
    else if (f.art === 'bild') ctx[f.id] = w && bildBasis ? `${bildBasis}/${encodeURIComponent(w)}` : '';
    else ctx[f.id] = String(w).trim();
  }
  ctx.initialen = initialen(ctx.person);
  ctx.marke = { name: marke.name, logo: marke.logo[variante] ?? '', portraet: marke.portraet ?? '', zusatz: marke.zusatz };
  return ctx;
}

let basisCss, seitenSkript;
async function grundlagen() {
  basisCss ??= await readFile(path.join(WURZEL, 'werkzeug', 'basis.css'), 'utf8');
  seitenSkript ??= await readFile(path.join(WURZEL, 'werkzeug', 'seite.js'), 'utf8');
  return { basisCss, seitenSkript };
}

// seiten: [{ vorlage, felder, bildBasis }]. Ein einzelnes Stück hat eine Seite, ein Karussell mehrere.
// nurSeite (ab 1) liefert nur diese eine Seite, sonst stehen alle untereinander.
export async function baueSeite({ marke, vorlage, felder, seiten, formate, format, variante, teile = {}, bildBasis = '', nurSeite = null }) {
  const alle = seiten ?? [{ vorlage, felder, bildBasis }];
  const f = formate[format];
  if (!f) throw new StudioFehler(`Format „${format}“ gibt es nicht`);
  for (const s of alle) if (!s.vorlage.formate.includes(format)) throw new StudioFehler(`Vorlage „${s.vorlage.name}“ gibt es nicht im Format „${format}“`);
  if (nurSeite != null && !alle[nurSeite - 1]) throw new StudioFehler(`Seite ${nurSeite} gibt es nicht`, 404);
  // Hell und dunkel gilt für das ganze Stück; maßgeblich ist, was alle Seiten können.
  const moeglich = ['dunkel', 'hell'].filter((x) => alle.every((s) => (s.vorlage.varianten ?? ['dunkel']).includes(x)));
  const v = moeglich.includes(variante) ? variante : (moeglich[0] ?? 'dunkel');
  const { basisCss: basis, seitenSkript: skript } = await grundlagen();
  const variablen = Object.entries(tokens(marke.daten, v)).map(([k, w]) => `  ${k}: ${w};`).join('\n');
  const sicher = f.sicher ?? {};
  const css = [...new Map(alle.map((s) => [s.vorlage.kennung, s.vorlage.css])).values()].join('\n');
  const zwei = (n) => String(n).padStart(2, '0');
  const koerper = alle.map((s, i) => {
    if (nurSeite != null && nurSeite !== i + 1) return '';
    const innen = fuelle(s.vorlage.html, inhalt(s.vorlage, s.felder, { marke, variante: v, bildBasis: s.bildBasis ?? bildBasis }), teile);
    const zahl = alle.length > 1 ? `<span class="seitenzahl">${zwei(i + 1)} / ${zwei(alle.length)}${i + 1 < alle.length ? ' →' : ''}</span>` : '';
    return `<div class="seite" data-seite="${i + 1}" data-vorlage="${s.vorlage.kennung}">\n${innen}${zahl}</div>`;
  }).join('\n');
  const titel = alle.length > 1 ? 'Karussell' : alle[0].vorlage.name;
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${escape(titel)} · ${escape(marke.name)}</title>
<style>
${schriftCss(marke.daten, marke.kennung)}
:root {
${variablen}
  --breite: ${f.breite}px;
  --hoehe: ${f.hoehe}px;
  --e: ${f.breite / 100}px;
  --sicher-oben: ${sicher.oben ?? 0}px;
  --sicher-rechts: ${sicher.rechts ?? 0}px;
  --sicher-unten: ${sicher.unten ?? 0}px;
  --sicher-links: ${sicher.links ?? 0}px;
}
@page { size: ${f.breite}px ${f.hoehe}px; margin: 0; }
${basis}
${css}
</style>
</head>
<body data-vorlage="${alle[0].vorlage.kennung}" data-format="${format}" data-gruppe="${escape(f.gruppe ?? '')}" data-variante="${v}" data-seiten="${alle.length}" data-betonung="${escape(marke.betonung)}">
${koerper}
<script>${skript}</script>
</body>
</html>
`;
}

// Seite eines Stücks, das aus Claude Design zurückkam: Gestaltung und Inhalt stehen fest, Vorlage und Felder wirken nicht.
// Sie läuft durch dieselbe Prüfung und Ausgabe wie jede andere Seite.
export async function baueFertigeSeite({ stand, format, name, nurSeite = null }) {
  if (nurSeite != null && !stand.seiten[nurSeite - 1]) throw new StudioFehler(`Seite ${nurSeite} gibt es nicht`, 404);
  const { seitenSkript: skript } = await grundlagen();
  const koerper = stand.seiten.filter((_, i) => nurSeite == null || nurSeite === i + 1).join('\n');
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${escape(name)} · aus Claude Design</title>
<style>
@page { size: ${format.breite}px ${format.hoehe}px; margin: 0; }
html, body { width: ${format.breite}px; }
html { overflow: hidden; }
${stand.css}
</style>
</head>
<body class="cs-stueck"${stand.merkmale} data-herkunft="claude-design">
${koerper}
<script>${skript}</script>
</body>
</html>
`;
}
