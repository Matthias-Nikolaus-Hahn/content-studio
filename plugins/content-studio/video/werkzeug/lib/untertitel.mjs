// Eingebrannte Untertitel (Spezifikation Stufe 8, video-stil.md „reel“): Blöcke aus den Wort-Zeitstempeln nach den
// Regeln von chunk_words in video-use/helpers/render.py. Gezeichnet werden sie vom Baustein untertitel der Marke als
// HyperFrames-Einblendung (ffmpeg hat hier weder libass noch drawtext, Entscheidung 1 im Plan Stufe 8).
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { FPS } from './arbeitsvideo.mjs';
import { leseJson } from './dateien.mjs';
import { aendereEinblendung, leseArbeitsvideo, leseEinblendungen, neueEinblendung } from './einblendungen.mjs';
import { leseProfil, markenOrdner } from './marke.mjs';
import { leseProjekt, projektPfad } from './projekt.mjs';
import { leseSchnitt } from './schnitt.mjs';
import { leseStil, stilMitMarke } from './videostil.mjs';
import { rastern, segmente } from '../../studio/web/src/lib/zeitachse.js';

export const UNTERTITEL_REGELN = { woerter: 2, hoechstens: 3, mindestens: 0.35, pause: 0.3, grossbuchstaben: true, unten: 0.3 };
// Querformat: längere Blöcke in normaler Schreibweise, unten im Bild (gilt, wenn der Stil nichts anderes sagt).
export const UNTERTITEL_QUER = { woerter: 3, hoechstens: 6, mindestens: 0.7, pause: 0.3, grossbuchstaben: false, unten: 0.1 };
const SATZZEICHEN = new Set(['.', ',', '!', '?', ';', ':']);
const n = (x) => Number(Number(x).toFixed(3));

// Nur Wörter, deren Beginn in einem Segment liegt; das Ende höchstens bis zum Schnitt. Herausgeschnittenes fällt weg.
export function woerterImSchnitt(woerter, segs) {
  const liste = [];
  for (const s of segs) {
    for (const w of woerter) {
      const t = String(w.w ?? '').trim();
      // Mindestens 50 ms des Worts im Clip: ein Wort, das erst in der Luft nach aus beginnt, ist herausgeschnitten
      // (Prüfung Stufe 8, Befund 3); so bleibt auch ende sicher hinter start.
      if (!t || !(w.start >= s.von && w.start < s.bis - 0.05)) continue;
      const start = s.start + (w.start - s.von);
      liste.push({ t, start: n(start), ende: n(Math.min(s.ende, s.start + (w.ende - s.von))), seg: s.index });
    }
  }
  return liste;
}

const wort = (t, letztes, r) => {
  const sauber = letztes ? t.replace(/[,;:]+$/, '') : t;
  return r.grossbuchstaben ? sauber.toLocaleUpperCase('de-DE') : sauber;
};

export function bloecke(woerter, r = UNTERTITEL_REGELN) {
  const aus = [];
  let akt = [];
  woerter.forEach((w, i) => {
    akt.push(w);
    const naechstes = woerter[i + 1];
    const luecke = naechstes ? naechstes.start - w.ende : 0;
    const dauer = w.ende - akt[0].start;
    if (!naechstes || naechstes.seg !== w.seg || SATZZEICHEN.has(w.t.at(-1)) || luecke >= r.pause
      || akt.length >= r.hoechstens || (akt.length >= r.woerter && dauer >= r.mindestens)) {
      aus.push({
        start: akt[0].start, ende: akt.at(-1).ende,
        woerter: akt.map((x, j) => ({ t: wort(x.t, j === akt.length - 1, r), s: x.start })),
      });
      akt = [];
    }
  });
  return aus;
}

export const untertitelWerte = (liste, r = UNTERTITEL_REGELN) => ({ bloecke: JSON.stringify(liste), unten: r.unten });

// Korrekturen (--ersetzen) stehen in der Einblendung und gelten beim nächsten Neubau weiter (Befund 4).
export function ersetzungen(alt, neu = {}) {
  let frueher = {};
  try { frueher = JSON.parse(alt?.werte?.ersetzen ?? '{}'); } catch { frueher = {}; }
  return { ...frueher, ...neu };
}

// Eine Einblendung „untertitel“ über die ganze Länge; ein zweiter Aufruf ersetzt ihre Werte.
export async function untertitelBauen(ordner, { ersetzen = {} } = {}) {
  const projekt = await leseProjekt(ordner);
  const info = await leseArbeitsvideo(ordner);
  if (!info) throw new WerkzeugFehler('Noch kein Arbeitsvideo', { hinweis: `node werkzeug/cli.mjs weitergeben-render --projekt "${ordner}"` });
  const profil = projekt.marke ? await leseProfil(projekt.marke).catch(() => null) : null;
  const format = projekt.format ?? '16:9';
  const rel = profil?.bausteine?.[format]?.untertitel;
  const html = rel ? await readFile(path.join(markenOrdner(), profil.marke, ...rel.split('/')), 'utf8').catch(() => '') : '';
  if (!html.includes("get('bloecke')")) {
    throw new WerkzeugFehler(`Der Baustein untertitel der Marke ${projekt.marke} kann für ${format} keine Blöcke zeigen`, {
      hinweis: `Baustein aus werkzeug/vorlagen/bausteine übernehmen, dann node werkzeug/cli.mjs marke vorschau ${projekt.marke}`,
    });
  }
  const stil = projekt.stil ? stilMitMarke(await leseStil(projekt.stil), profil, projekt) : null;
  const r = { ...(format === '9:16' ? UNTERTITEL_REGELN : UNTERTITEL_QUER), ...(stil?.untertitel ?? {}) };
  const schnitt = await leseSchnitt(ordner);
  const { woerter } = await leseJson(projektPfad(ordner, projekt.transkript?.woerter ?? 'transkript/woerter.json'));
  const alt = (await leseEinblendungen(ordner)).find((e) => e.baustein === 'untertitel');
  const alle = ersetzungen(alt, ersetzen);
  const korrigiert = woerter.map((w) => ({ ...w, w: Object.hasOwn(alle, w.w) ? alle[w.w] : w.w }));
  const imSchnitt = woerterImSchnitt(korrigiert, rastern(segmente(schnitt, projekt.dauer), FPS));
  const liste = bloecke(imSchnitt, r);
  const werte = { ...untertitelWerte(liste, r), ersetzen: JSON.stringify(alle) };
  const e = alt
    ? await aendereEinblendung(ordner, alt.id, { start: 0, dauer: info.dauer, werte })
    : await neueEinblendung(ordner, { baustein: 'untertitel', start: 0, dauer: info.dauer, werte });
  return { einblendung: e.id, bloecke: liste.length, woerter: imSchnitt.length };
}
