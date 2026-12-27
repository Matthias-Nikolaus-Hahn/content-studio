// Videostile (docs/video-stil.md): Aufbau des fertigen Videos, unabhängig von der Marke.
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { existiert, leseJson } from './dateien.mjs';
import { STUDIO_ORDNER } from './einstellungen.mjs';
import { NAME_MUSTER } from './marke.mjs';

export const stileOrdner = (env = process.env) => env.VIDEO_STUDIO_STILE ?? path.join(STUDIO_ORDNER, 'videostile');

export async function leseStil(name, ordner = stileOrdner()) {
  const datei = path.join(ordner, String(name), 'stil.json');
  if (!NAME_MUSTER.test(String(name)) || !(await existiert(datei))) {
    throw new WerkzeugFehler(`Videostil ${name} nicht gefunden`, { hinweis: 'Vorhandene Stile: node werkzeug/cli.mjs stil liste' });
  }
  return leseJson(datei);
}

export async function listeStile(ordner = stileOrdner()) {
  let eintraege = [];
  try { eintraege = await readdir(ordner, { withFileTypes: true }); } catch { return []; }
  const stile = [];
  for (const e of eintraege) {
    const datei = path.join(ordner, e.name, 'stil.json');
    if (!e.isDirectory() || !NAME_MUSTER.test(e.name) || !(await existiert(datei))) continue;
    const s = await leseJson(datei);
    stile.push({ stil: s.stil, name: s.name, formate: s.formate, spuren: s.spuren, reihenfolge: s.reihenfolge ?? 99, kurz: s.kurz ?? '', beliebt: s.beliebt ?? null, aufteilung: s.reel?.aufteilung ?? null });
  }
  return stile.sort((a, b) => a.reihenfolge - b.reihenfolge || a.stil.localeCompare(b.stil));
}

const istObjekt = (x) => Boolean(x) && typeof x === 'object' && !Array.isArray(x);

export function tiefMischen(basis, darueber) {
  const ergebnis = { ...basis };
  for (const [k, v] of Object.entries(darueber ?? {})) {
    ergebnis[k] = istObjekt(v) && istObjekt(basis?.[k]) ? tiefMischen(basis[k], v) : v;
  }
  return ergebnis;
}

// Die Marke überschreibt einzelne Werte des Stils über profil.stilwerte[<stil>] (video-stil.md), ein Projekt
// danach nur für sich über projekt.stilwerte (etwa kreis.form "kasten").
export function stilMitMarke(stil, profil = null, projekt = null) {
  const mitMarke = tiefMischen(stil, profil?.stilwerte?.[stil.stil]);
  return { ...tiefMischen(mitMarke, projekt?.stilwerte), marke: profil?.marke ?? null };
}

// Ansichten aus anderen Stilen je Clip (Feinschnitt): fehlende Bausteine kommen aus dem Stil, der sie mitbringt.
// Bildschirm + Kamera im Querformat: Kasten aus kasten-screen, Kreis aus screencast-kreis.
// Nur Kamera im Querformat: Kasten aus kamera-kasten. Was der Projektstil selbst hat, bleibt unverändert.
export const ERGAENZUNG = {
  screencast: { kasten: 'kasten-screen', kreis: 'screencast-kreis' },
  kamera: { kasten: 'kamera-kasten' },
};
export function ergaenzungsArt(projekt) {
  if (projekt?.format === '9:16') return null;
  const namen = (projekt?.spuren ?? []).filter((s) => s.video).map((s) => s.name);
  if (namen.includes('bildschirm') && namen.includes('kamera')) return 'screencast';
  return namen.includes('kamera') ? 'kamera' : null;
}
export async function stilErgaenzen(stil, art, ordner = stileOrdner()) {
  if (!stil || !ERGAENZUNG[art]) return stil;
  const geladen = {};
  const ergebnis = { ...stil };
  for (const [teil, quelle] of Object.entries(ERGAENZUNG[art])) {
    if (ergebnis[teil]) continue;
    geladen[quelle] ??= await leseStil(quelle, ordner).catch(() => null);
    if (geladen[quelle]?.[teil]) ergebnis[teil] = geladen[quelle][teil];
  }
  return ergebnis;
}

export function fehlendeSpuren(stil, spuren) {
  const da = new Set((spuren ?? []).filter((s) => s.video).map((s) => s.name));
  return (stil.spuren ?? []).filter((n) => !da.has(n));
}
