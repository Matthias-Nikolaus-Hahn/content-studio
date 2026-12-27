import path from 'node:path';
import { copyFile, mkdir } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { existiert, leseJson, schreibeJson } from './dateien.mjs';
import { PHASEN, leseProjekt, schreibeProjekt, setzePhase } from './projekt.mjs';
import { runden3 } from './zeit.mjs';

export const SCHNITT_DATEI = 'schnittliste.json';
export const VERLAUF_ORDNER = 'verlauf';
export const ANSICHTEN = ['kamera', 'bildschirm', 'bild-in-bild'];
export const ANSICHTEN_QUER = ['kasten-frei', 'kasten', 'bild-in-bild', 'kamera', 'bildschirm'];
// Ecke des Kamerakreises pro Clip (video-stil.md); ohne Angabe gilt die Ecke des Videostils.
// Blende am Anfang eines Clips (Übergang vom vorigen Clip): kreuz, schwarz, weiss, wisch, schiebe; dauer in Sekunden.
export const BLENDEN = ['kreuz', 'schwarz', 'weiss', 'wisch', 'schiebe'];
export const BLENDE_DAUER = { min: 0.1, max: 2, standard: 0.5 };
export const ECKEN = ['unten-rechts', 'unten-links', 'oben-rechts', 'oben-links'];
export const LUFT_MAX_MS = 2000;
// Wellenfarben der Kapitel aus studio-stil.md, in dieser Reihenfolge vergeben.
export const KAPITEL_FARBEN = ['#5b6cff', '#4aa8e0', '#a463f2', '#c2c84a', '#7cc95a', '#e07a5f'];
const TOLERANZ = 0.0005;

const istZahl = (x) => typeof x === 'number' && Number.isFinite(x);
const istLuft = (x) => Number.isInteger(x) && x >= 0 && x <= LUFT_MAX_MS;

// Mehrere Ansichten gibt es nur, wenn Kamera und Bildschirm da sind (Spezifikation E5).
export function erlaubteAnsichten(projekt) {
  const namen = (projekt.spuren ?? []).filter((s) => s.video).map((s) => s.name);
  const quer = projekt.format !== '9:16';
  // Querformat mit Bildschirm und Kamera: jede Ansicht der Videostile je Clip (kasten = Kasten + Screen,
  // kasten-frei = Kasten, bild-in-bild = Kreis, kamera = Sprecher), dazu Bildschirm. Die Ansicht geteilt gibt es seit 19.11.2026 nicht mehr.
  if (quer && namen.includes('kamera') && namen.includes('bildschirm')) return ANSICHTEN_QUER;
  if (namen.includes('kamera') && namen.includes('bildschirm')) return ANSICHTEN;
  // Nur Kamera im Querformat: Sprecher oder Kasten mit freier Fläche.
  if (quer && namen.includes('kamera')) return ['kamera', 'kasten'];
  return [namen[0] ?? 'kamera'];
}

// Ansicht neuer Clips: die des Projektstils.
export function startAnsicht(projekt) {
  const ansichten = erlaubteAnsichten(projekt);
  const wunsch = { 'kasten-screen': 'kasten', 'screencast-kreis': 'bild-in-bild' }[projekt.stil];
  if (wunsch && ansichten.includes(wunsch)) return wunsch;
  return ansichten.includes('bild-in-bild') ? 'bild-in-bild' : ansichten[0];
}

export function pruefeSchnittliste(liste, { dauer, ansichten = ANSICHTEN } = {}) {
  if (!liste || typeof liste !== 'object' || Array.isArray(liste)) return ['Schnittliste ist kein Objekt'];
  const p = [];
  const version = liste.version ?? 0;
  if (!Number.isInteger(version) || version < 0) p.push('version muss eine ganze Zahl ab 0 sein');
  if (!['16:9', '9:16'].includes(liste.format)) p.push(`format muss 16:9 oder 9:16 sein, ist ${liste.format}`);
  if (!istLuft(liste.luftStandardMs)) p.push(`luftStandardMs muss zwischen 0 und ${LUFT_MAX_MS} liegen`);
  if (!Array.isArray(liste.kapitel)) p.push('kapitel fehlt');
  if (!Array.isArray(liste.clips)) p.push('clips fehlt');
  if (p.length) return p;

  const kapitelIds = new Set();
  for (const k of liste.kapitel) {
    if (typeof k?.id !== 'string' || !k.id) { p.push('Kapitel ohne id'); continue; }
    if (kapitelIds.has(k.id)) p.push(`Kapitel ${k.id} doppelt`);
    kapitelIds.add(k.id);
    if (typeof k.name !== 'string' || !k.name.trim()) p.push(`Kapitel ${k.id}: name fehlt`);
  }
  const clipIds = new Set();
  for (const c of liste.clips) {
    if (typeof c?.id !== 'string' || !c.id) { p.push('Clip ohne id'); continue; }
    const n = `Clip ${c.id}`;
    if (clipIds.has(c.id)) p.push(`${n} doppelt`);
    clipIds.add(c.id);
    if (!kapitelIds.has(c.kapitel)) p.push(`${n}: Kapitel ${c.kapitel} gibt es nicht`);
    if (!istZahl(c.ein) || !istZahl(c.aus)) { p.push(`${n}: ein und aus müssen Zahlen sein`); continue; }
    if (c.ein < 0) p.push(`${n}: ein (${c.ein}) liegt vor dem Anfang der Aufnahme`);
    if (c.ein >= c.aus) p.push(`${n}: ein (${c.ein}) muss kleiner als aus (${c.aus}) sein`);
    if (istZahl(dauer) && c.aus > dauer + TOLERANZ) p.push(`${n}: aus (${c.aus}) liegt hinter dem Ende der Aufnahme (${dauer})`);
    for (const f of ['luftVorMs', 'luftNachMs']) if (!istLuft(c[f])) p.push(`${n}: ${f} muss zwischen 0 und ${LUFT_MAX_MS} liegen`);
    if (!ansichten.includes(c.ansicht)) p.push(`${n}: Ansicht ${c.ansicht} nicht möglich (erlaubt: ${ansichten.join(', ')})`);
    const a = c.ausschnitt;
    if (a !== null && a !== undefined && !(istZahl(a.x) && istZahl(a.y) && istZahl(a.zoom))) p.push(`${n}: ausschnitt braucht x, y und zoom`);
    const b = c.blende;
    if (b !== null && b !== undefined && !(BLENDEN.includes(b.art) && istZahl(b.dauer) && b.dauer >= BLENDE_DAUER.min && b.dauer <= BLENDE_DAUER.max)) {
      p.push(`${n}: blende braucht art (${BLENDEN.join(', ')}) und dauer zwischen ${BLENDE_DAUER.min} und ${BLENDE_DAUER.max} s`);
    }
    if (c.ecke !== null && c.ecke !== undefined && !ECKEN.includes(c.ecke)) p.push(`${n}: Ecke ${c.ecke} gibt es nicht (erlaubt: ${ECKEN.join(', ')})`);
  }
  // Reihenfolge der Liste ist die Abspielreihenfolge; überlappen dürfen die Clips in der Quelle trotzdem nicht.
  const sortiert = liste.clips.filter((c) => istZahl(c?.ein) && istZahl(c?.aus) && c.ein < c.aus).sort((a, b) => a.ein - b.ein);
  for (let i = 1; i < sortiert.length; i++) {
    if (sortiert[i].ein < sortiert[i - 1].aus - TOLERANZ) p.push(`Clip ${sortiert[i - 1].id} und Clip ${sortiert[i].id} überlappen`);
  }
  return p;
}

export function normalisiere(liste) {
  return {
    version: liste.version ?? 0,
    format: liste.format,
    luftStandardMs: liste.luftStandardMs,
    kapitel: liste.kapitel.map((k) => ({ id: k.id, name: k.name.trim(), farbe: k.farbe ?? null })),
    clips: liste.clips.map((c) => ({
      id: c.id, kapitel: c.kapitel, ein: runden3(c.ein), aus: runden3(c.aus),
      luftVorMs: c.luftVorMs, luftNachMs: c.luftNachMs, ansicht: c.ansicht,
      ausschnitt: c.ausschnitt ?? null, ...(c.ecke ? { ecke: c.ecke } : {}),
      ...(c.blende ? { blende: { art: c.blende.art, dauer: runden3(c.blende.dauer) } } : {}), notiz: c.notiz ?? '',
    })),
  };
}

export async function leseSchnitt(ordner) {
  const datei = path.join(ordner, SCHNITT_DATEI);
  return (await existiert(datei)) ? leseJson(datei) : null;
}

// Ohne Doppelpunkte, damit der Name auch unter Windows geht.
export function verlaufName(datum, version) {
  return `schnittliste-${datum.toISOString().replace(/[:.]/g, '-')}-v${version}.json`;
}

// Eine Warteschlange je Projekt: Schreibvorgänge im selben Prozess (Server) laufen nacheinander.
const warteschlangen = new Map();

export function schreibeSchnitt(ordner, liste, optionen = {}) {
  const schluessel = path.resolve(ordner);
  const vorher = warteschlangen.get(schluessel) ?? Promise.resolve();
  const jetzt = vorher.catch(() => {}).then(() => schreibeJetzt(schluessel, liste, optionen));
  warteschlangen.set(schluessel, jetzt);
  return jetzt;
}

async function schreibeJetzt(ordner, liste, { von = 'claude' } = {}) {
  const projekt = await leseProjekt(ordner);
  const aktuell = await leseSchnitt(ordner);
  const ist = aktuell?.version ?? 0;
  const basis = liste?.version ?? 0;
  if (basis !== ist) {
    const f = new WerkzeugFehler(`Schnittliste ist inzwischen bei Version ${ist}, geschrieben wurde auf Version ${basis}`, {
      code: 4, art: 'konflikt', hinweis: 'Neu lesen (schnitt lesen) und die Änderung auf dem neuen Stand wiederholen',
    });
    f.aktuell = aktuell;
    throw f;
  }
  const probleme = pruefeSchnittliste(liste, { dauer: projekt.dauer, ansichten: erlaubteAnsichten(projekt) });
  if (probleme.length) {
    const f = new WerkzeugFehler(`Schnittliste ungültig: ${probleme[0]}`, {
      code: 5, art: 'ungueltig', hinweis: probleme.length > 1 ? `${probleme.length} Probleme, alle unter "probleme"` : null,
    });
    f.probleme = probleme;
    throw f;
  }
  if (aktuell) {
    const ziel = path.join(ordner, VERLAUF_ORDNER, verlaufName(new Date(), ist));
    await mkdir(path.dirname(ziel), { recursive: true });
    await copyFile(path.join(ordner, SCHNITT_DATEI), ziel);
  }
  const neu = { ...normalisiere(liste), version: ist + 1 };
  await schreibeJson(path.join(ordner, SCHNITT_DATEI), neu);
  // Lernen (Stufe 7): die letzte Fassung von Claude vor dem Feinschnitt merken; regeln vorschlagen vergleicht sie
  // am Ende mit dem Ergebnis.
  if (von !== 'studio' && PHASEN.indexOf(projekt.phase) <= PHASEN.indexOf('rohschnitt')) {
    await schreibeProjekt(ordner, { ...(await leseProjekt(ordner)), rohschnittVersion: neu.version });
  }
  await setzePhase(ordner, von === 'studio' ? 'feinschnitt' : 'rohschnitt');
  return neu;
}

// Mechanischer Startschnitt: ein Clip je Phrase, getrennt an Pausen ab `pauseAb` Sekunden.
// `kapitelAlle` > 0 legt alle n Sekunden Quellzeit ein neues Kapitel an (zum Ausprobieren der Farben).
export function schnittAusWoertern(woerter, {
  dauer, pauseAb = 1, luftMs = 120, kapitelAlle = 0, ansicht = 'kamera', format = '16:9',
} = {}) {
  const bereiche = [];
  for (const w of woerter) {
    const letzter = bereiche.at(-1);
    if (!letzter || w.start - letzter.aus >= pauseAb) bereiche.push({ ein: w.start, aus: w.ende });
    else letzter.aus = Math.max(letzter.aus, w.ende);
  }
  const kapitel = [];
  const kapitelZuNr = new Map();
  const kapitelFuer = (ein) => {
    const nr = kapitelAlle > 0 ? Math.floor(ein / kapitelAlle) : 0;
    if (!kapitelZuNr.has(nr)) {
      const i = kapitel.length;
      kapitel.push({ id: `k${i + 1}`, name: `Kapitel ${i + 1}`, farbe: KAPITEL_FARBEN[i % KAPITEL_FARBEN.length] });
      kapitelZuNr.set(nr, `k${i + 1}`);
    }
    return kapitelZuNr.get(nr);
  };
  const clips = bereiche.map((b, i) => ({
    id: `c${i + 1}`, kapitel: kapitelFuer(b.ein), ein: runden3(b.ein), aus: runden3(Math.min(b.aus, dauer ?? b.aus)),
    luftVorMs: luftMs, luftNachMs: luftMs, ansicht, ausschnitt: null, notiz: '',
  }));
  if (!kapitel.length) kapitel.push({ id: 'k1', name: 'Kapitel 1', farbe: KAPITEL_FARBEN[0] });
  return { version: 0, format, luftStandardMs: luftMs, kapitel, clips };
}
