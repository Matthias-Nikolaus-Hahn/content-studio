import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { existiert, leseJson, schreibeJson } from './dateien.mjs';

export const PHASEN = [
  'angelegt', 'transkribiert', 'rohschnitt', 'feinschnitt', 'farbe', 'weitergegeben',
  'animation', 'pruefung', 'anordnen', 'ton', 'abnahme', 'rendern', 'fertig',
];
// Nach Claudes Entwurf arbeitet Nutzer selbst: anordnen (im Studio „Animation“: Bausteine auf bis zu 5 Spuren),
// ton (Sounds und Musik auf bis zu 3 Audiospuren), abnahme (nur ansehen und Feedback). Zwischen diesen frei wechseln.
export const ENTWURF_PHASEN = ['anordnen', 'ton', 'abnahme'];
export async function wechsleEntwurfsPhase(ordner, ziel) {
  const projekt = await leseProjekt(ordner);
  if (!ENTWURF_PHASEN.includes(ziel) || !ENTWURF_PHASEN.includes(projekt.phase)) {
    throw new WerkzeugFehler(`Wechsel von ${projekt.phase} nach ${ziel} geht nicht`, { code: 2, hinweis: `Nur zwischen ${ENTWURF_PHASEN.join(', ')}` });
  }
  projekt.phase = ziel;
  await schreibeProjekt(ordner, projekt);
  return projekt;
}

// Feinschnitt und Farbe (Look nur auf der Kamera, vor dem Weitergeben) frei hin und her, sonst wie oben.
export async function wechslePhase(ordner, ziel) {
  const projekt = await leseProjekt(ordner);
  const paar = ['feinschnitt', 'farbe'];
  if (paar.includes(ziel) && paar.includes(projekt.phase)) {
    projekt.phase = ziel;
    await schreibeProjekt(ordner, projekt);
    return projekt;
  }
  return wechsleEntwurfsPhase(ordner, ziel);
}

const UNTERORDNER = ['quelle', 'proxy', 'transkript', 'render'];

export function kurzname(text) {
  const ersetzt = String(text).toLowerCase()
    .replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue').replaceAll('ß', 'ss')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40).replace(/-+$/g, '');
  return ersetzt || 'video';
}

export function projektOrdnerName(datum, kurz) {
  const zwei = (n) => String(n).padStart(2, '0');
  return `${datum.getFullYear()}-${zwei(datum.getMonth() + 1)}-${zwei(datum.getDate())}-${kurz}`;
}

export async function projektAnlegen(ablage, { name, datum = new Date() }) {
  const basis = projektOrdnerName(datum, kurzname(name));
  let ordner = path.join(ablage, basis);
  for (let n = 2; await existiert(ordner); n++) ordner = path.join(ablage, `${basis}-${n}`);
  for (const u of UNTERORDNER) await mkdir(path.join(ordner, u), { recursive: true });
  return ordner;
}

export function projektPfad(ordner, relativ) {
  if (path.isAbsolute(String(relativ))) return String(relativ);
  return path.join(ordner, ...String(relativ).split('/'));
}

export async function leseProjekt(ordner) {
  const datei = path.join(ordner, 'projekt.json');
  if (!(await existiert(datei))) {
    throw new WerkzeugFehler(`Kein Videoprojekt: ${datei} fehlt`, { hinweis: 'Pfad mit --projekt angeben oder zuerst node werkzeug/cli.mjs import ausführen' });
  }
  return leseJson(datei);
}

export async function schreibeProjekt(ordner, projekt) {
  await schreibeJson(path.join(ordner, 'projekt.json'), projekt);
}

export async function setzePhase(ordner, phase) {
  const ziel = PHASEN.indexOf(phase);
  if (ziel < 0) throw new WerkzeugFehler(`Unbekannte Phase: ${phase}`);
  const projekt = await leseProjekt(ordner);
  if (ziel > PHASEN.indexOf(projekt.phase)) {
    projekt.phase = phase;
    await schreibeProjekt(ordner, projekt);
  }
  return projekt;
}

// Zurück in den Feinschnitt, wenn Nutzer nach dem ersten Entwurf doch noch selbst schneiden will. Einblendungen
// und Entwurfszähler bleiben; nach dem erneuten Weitergeben rechnet Claude das Arbeitsvideo neu und schiebt sie.
export const ZURUECK_IN_FEINSCHNITT_AUS = ['farbe', 'weitergegeben', 'animation', 'pruefung', 'anordnen', 'ton', 'abnahme'];
export async function zurueckInFeinschnitt(ordner) {
  const projekt = await leseProjekt(ordner);
  if (!ZURUECK_IN_FEINSCHNITT_AUS.includes(projekt.phase)) {
    throw new WerkzeugFehler(`Zurück in den Feinschnitt geht nur aus ${ZURUECK_IN_FEINSCHNITT_AUS.join(', ')} (Phase ist ${projekt.phase})`, { code: 2 });
  }
  projekt.phase = 'feinschnitt';
  await schreibeProjekt(ordner, projekt);
  return projekt;
}

// Nachbessern nach der Endfassung (Stufe 8): von fertig zurück in die Abnahme.
// Danach läuft es wie beim Feedback in der Abnahme: Claude baut Entwurf n+1, Abnehmen, neu rendern.
export async function zurueckInAbnahme(ordner) {
  const projekt = await leseProjekt(ordner);
  if (projekt.phase !== 'fertig') throw new WerkzeugFehler(`Zurück in die Abnahme geht nur aus fertig (Phase ist ${projekt.phase})`, { code: 2 });
  projekt.phase = 'abnahme';
  await schreibeProjekt(ordner, projekt);
  return projekt;
}

// Phase 2 „transkribiert“ heißt laut Spezifikation: Proxy, woerter.json, scribe.json
// und takes_packed.md liegen vor. Wird von proxy und transkript packen aufgerufen.
export async function phaseNachVorbereitung(ordner) {
  const projekt = await leseProjekt(ordner);
  if (projekt.phase === 'angelegt' && projekt.proxy && projekt.transkript?.gepackt) {
    return (await setzePhase(ordner, 'transkribiert')).phase;
  }
  return projekt.phase;
}
