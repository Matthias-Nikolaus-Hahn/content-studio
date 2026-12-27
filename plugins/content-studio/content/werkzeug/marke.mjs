// Liest eine Marke direkt aus ihrer marke.json. Das Studio kopiert nichts und führt kein eigenes Profil.
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { WURZEL, StudioFehler, existiert, liesJson, pruefeKennung, KENNUNG } from './dateien.mjs';
import { liesEinstellungen } from './einstellungen.mjs';

export async function markenOrdner(wurzel = WURZEL) {
  return liesEinstellungen({ wurzel }).markenOrdner;
}

// Die erste Fundstelle gewinnt: in der Reihenfolge der Einstellungen.
export async function findeMarke(kennung, ordner) {
  pruefeKennung(kennung, 'Marke');
  for (const o of ordner) {
    if (await existiert(path.join(o, kennung, 'marke.json'))) return path.join(o, kennung);
  }
  throw new StudioFehler(`Keine Marke „${kennung}“ gefunden (marke.json fehlt in ${ordner.join(' und ')})`, 404);
}

export async function listeMarken(ordner) {
  const gefunden = new Map();
  for (const o of ordner) {
    let namen = [];
    try { namen = await readdir(o); } catch { continue; }
    for (const n of namen.sort()) {
      if (!KENNUNG.test(n) || gefunden.has(n) || !(await existiert(path.join(o, n, 'marke.json')))) continue;
      // Eine unlesbare marke.json legt die Liste nicht lahm; den Grund meldet ladeMarke.
      const daten = (await liesJson(path.join(o, n, 'marke.json')).catch(() => null)) ?? {};
      gefunden.set(n, { kennung: n, name: String(daten.meta?.kurzname ?? daten.meta?.kunde ?? n), version: daten.meta?.version ?? null, quelle: path.join(o, n) });
    }
  }
  return [...gefunden.values()];
}

function rollen(daten) {
  const f = Object.fromEntries((daten.gestaltung?.farben ?? []).map((x) => [x.rolle, x.hex]));
  for (const pflicht of ['dunkel', 'papier', 'signal']) {
    if (!f[pflicht]) throw new StudioFehler(`marke.json: Farbrolle „${pflicht}“ fehlt in gestaltung.farben`);
  }
  return f;
}

// Die Variablen, die Vorlagen benutzen dürfen. „dunkel“ und „hell“ tauschen Grund und Text.
export function tokens(daten, variante = 'dunkel') {
  const f = rollen(daten);
  const s = daten.gestaltung.schrift ?? {};
  const ersatz = (art) => (art === 'sans' ? 'system-ui, sans-serif' : 'Georgia, serif');
  const dunkel = variante !== 'hell';
  const signal = dunkel ? f.signal : (f['signal-papier'] ?? f.signal);
  return {
    '--c-grund': dunkel ? f.dunkel : f.papier,
    '--c-text': dunkel ? f.papier : f.dunkel,
    '--c-flaeche': dunkel ? (f.band ?? f.tief ?? f.dunkel) : (f.papier2 ?? f.hell ?? f.papier),
    '--c-signal': signal,
    // Schrift auf einer Fläche in der Signalfarbe: die helle Farbe der Marke, wenn sie dort lesbar ist (3 : 1 für große Schrift), sonst die dunkle.
    '--c-auf-signal': kontrast(f.papier, signal) >= 3 ? f.papier : f.dunkel,
    '--c-gedaempft': 'color-mix(in srgb, var(--c-text) 62%, var(--c-grund))',
    '--c-linie': 'color-mix(in srgb, var(--c-text) 16%, var(--c-grund))',
    '--verlauf': daten.gestaltung.verlauf ?? `linear-gradient(90deg, ${signal}, ${signal})`,
    '--f-titel': `'${s.titel?.familie ?? 'serif'}', ${ersatz(s.titel?.art ?? 'serif')}`,
    '--f-text': `'${s.text?.familie ?? 'sans-serif'}', system-ui, sans-serif`,
    '--g-titel': String(s.titel?.gewicht ?? 300),
    // Eigene Schrift für das betonte Wort (schrift.akzent), sonst die Schrift, in der das Wort steht.
    '--f-betonung': s.akzent?.familie ? `'${s.akzent.familie}', ${ersatz(s.akzent.art ?? 'serif')}` : 'inherit',
    '--g-betonung': s.akzent?.gewicht ? String(s.akzent.gewicht) : 'inherit',
    '--ecke-bild': `${daten.gestaltung.ecken?.bild ?? 0}px`,
    '--ecke-knopf': `${daten.gestaltung.ecken?.knopf ?? 0}px`,
  };
}

// Wie *Wort* aussieht: Verlauf, wenn die Marke einen hat; kursiv bei Serifen; sonst Signalfarbe.
export function betonung(daten, grafik = {}) {
  if (grafik.betonung) return grafik.betonung;
  if (daten.gestaltung.verlauf) return 'verlauf';
  return (daten.gestaltung.schrift?.titel?.art ?? 'serif') === 'serif' ? 'kursiv' : 'farbe';
}

export function schriftCss(daten, kennung) {
  return (daten.gestaltung.schrift?.dateien ?? []).map((d) =>
    `@font-face { font-family: '${d.familie}'; src: url('/marke/${kennung}/assets/fonts/${d.datei}') format('woff2'); font-weight: ${d.gewicht ?? '400'}; font-style: ${d.stil ?? 'normal'}; font-display: block; }`
  ).join('\n');
}

export async function ladeMarke(kennung, { wurzel = WURZEL, ordner } = {}) {
  const quelle = await findeMarke(kennung, ordner ?? await markenOrdner(wurzel));
  const daten = await liesJson(path.join(quelle, 'marke.json'));
  rollen(daten);
  const grafikDatei = path.join(liesEinstellungen({ wurzel }).grafik, kennung, 'grafik.json');
  const grafik = (await existiert(grafikDatei)) ? await liesJson(grafikDatei) : {};
  const asset = (pfad) => (pfad ? `/marke/${kennung}/assets/${pfad}` : null);
  const m = daten.gestaltung.marke ?? {};
  return {
    kennung, quelle, daten, grafik,
    name: daten.meta?.kurzname ?? daten.meta?.kunde ?? kennung,
    betonung: betonung(daten, grafik),
    // Auf dunklem Grund die helle Fassung des Logos, auf hellem die dunkle.
    logo: { dunkel: asset(m.logoHell), hell: asset(m.logoDunkel) },
    portraet: asset(grafik.portraet),
    zusatz: grafik.absenderZusatz ?? '',
  };
}

// Kontrast nach WCAG, für die Prüfung vor der Ausgabe.
function leuchtdichte(hex) {
  const h = hex.replace('#', '');
  const voll = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(voll.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function kontrast(a, b) {
  const [h, d] = [leuchtdichte(a), leuchtdichte(b)].sort((x, y) => y - x);
  return (h + 0.05) / (d + 0.05);
}
