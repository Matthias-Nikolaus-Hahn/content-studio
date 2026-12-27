// Übersetzung der Oberfläche. Der deutsche Text ist der Schlüssel, Englisch steht in en.js; fehlt ein Eintrag, bleibt Deutsch.
import { EN } from './en.js';

export const sprache = globalThis.document?.documentElement.lang === 'en' ? 'en' : 'de';

const fuelle = (text, werte) => text.replace(/\{(\w+)\}/g, (alles, k) => (k in werte ? String(werte[k]) : alles));
const uebersetze = (text, s) => (s === 'en' && Object.hasOwn(EN, text) ? EN[text] : text);

export const t = (text, werte = {}) => fuelle(uebersetze(text, sprache), werte);

export const datum = (iso) => new Date(iso).toLocaleDateString(sprache === 'en' ? 'en-US' : 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

// Meldungen mit Variablen, die vom Server oder aus der Prüfung im Stück kommen. Je Muster: welche Platzhalter selbst
// Texte des Studios sind und mitübersetzt werden. Alle anderen (Namen, Zahlen, Pfade) bleiben, wie sie sind.
export const MUSTER = [
  ['Seite {n}: {text}', ['text']],
  ['„{name}“ besteht die Prüfung nicht: {text}', ['text']],
  ['„{feld}“ ist leer.', ['feld']],
  ['„{feld}“ ist länger als empfohlen ({n} von {max} Zeichen).', ['feld']],
  ['„{feld}“ hat {n} Punkte, empfohlen sind höchstens {max}.', ['feld']],
  ['Kontrast von Text zu Grund ist {k} : 1, empfohlen sind mindestens 4,5 : 1.', []],
  ['Ein Bild ist kleiner als seine Fläche ({bild} px für {flaeche} px).', []],
  ['Ohne Beitragstext: {namen}. Bitte am Stück eintragen, sonst steht der Beitrag ohne Text im Redaktionsplan.', []],
  ['Die Sammlung ist im Board, die Freigabe wurde aber nicht angelegt: {text}', ['text']],
  ['Hochladen fehlgeschlagen: {text}', ['text']],
  ['Vorlage „{vorlage}“ gibt es nicht im Format „{format}“', ['vorlage', 'format']],
  ['Format „{format}“ gibt es nicht', []],
  ['Seite {n} gibt es nicht', []],
  ['Kein Board „{name}“', []],
  ['Keine Vorlage „{name}“', []],
  ['Keine Marke „{name}“ gefunden (marke.json fehlt in {ordner})', []],
  ['marke.json: Farbrolle „{rolle}“ fehlt in gestaltung.farben', []],
  ['Höchstens {n} Seiten je Karussell', []],
  ['Kein Stück „{id}“ bei {marke}', []],
  ['{was} ungültig: {wert}', ['was']],
  ['Unbekannte Adresse im Stück: {adresse}', []],
  ['Unerwartete Antwort vom Projektboard: {antwort}', []],
];

const alsRegex = (muster) => new RegExp(`^${muster.split(/\{\w+\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)')}$`, 's');
const REGELN = MUSTER.map(([muster, mit]) => ({ muster, mit, regex: alsRegex(muster), namen: [...muster.matchAll(/\{(\w+)\}/g)].map((m) => m[1]) }));

export function meldung(text, s = sprache) {
  if (s !== 'en') return text;
  const fest = uebersetze(text, s);
  if (fest !== text) return fest;
  for (const { muster, mit, regex, namen } of REGELN) {
    const treffer = regex.exec(text);
    if (!treffer) continue;
    const werte = Object.fromEntries(namen.map((n, i) => [n, mit.includes(n) ? meldung(treffer[i + 1], s) : treffer[i + 1]]));
    return fuelle(uebersetze(muster, s), werte);
  }
  // Mehrere Meldungen hintereinander (durchgefallene Prüfung): Satz für Satz.
  const saetze = text.split(/(?<=\.) (?=„|Seite |Der |Ein )/);
  return saetze.length > 1 ? saetze.map((x) => meldung(x, s)).join(' ') : text;
}
