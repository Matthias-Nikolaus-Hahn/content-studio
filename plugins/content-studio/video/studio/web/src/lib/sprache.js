// Zweisprachige Oberfläche (de/en). Die Sprache setzt der Server beim Ausliefern als <html lang>; umschalten braucht
// nur ein Neuladen. Der deutsche Text ist der Schlüssel, fehlt ein Eintrag in en.js, erscheint Deutsch.
import { EN, MUSTER } from './en.js';

export const sprache = typeof document !== 'undefined' && document.documentElement.lang === 'en' ? 'en' : 'de';
export const gebiet = sprache === 'en' ? 'en-US' : 'de-DE';

export function t(text, werte) {
  const roh = sprache === 'en' && Object.hasOwn(EN, text) ? EN[text] : text;
  return werte ? roh.replace(/\{(\w+)\}/g, (alles, name) => (Object.hasOwn(werte, name) ? werte[name] : alles)) : roh;
}

// Ein Satz mit einem Element mittendrin (etwa <code>): liefert den Text davor und danach.
export const um = (text, name) => t(text).split(`{${name}}`);

// Feste Meldungen vom Server (Fehler, Hinweise) kommen auf Deutsch. Solche mit Namen oder Zahlen stehen in MUSTER.
const regeln = MUSTER.map((schluessel) => {
  const namen = [];
  const teile = schluessel.split(/\{(\w+)\}/).map((teil, i) => {
    if (i % 2) { namen.push(teil); return '(.*?)'; }
    return teil.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  return { schluessel, namen, regel: new RegExp(`^${teile.join('')}$`, 's') };
});

export function meldungText(text) {
  if (sprache !== 'en' || !text) return text;
  if (Object.hasOwn(EN, text)) return EN[text];
  for (const { schluessel, namen, regel } of regeln) {
    const treffer = regel.exec(text);
    // Ein Wert kann selbst eine Meldung sein („Nicht gerechnet: …“).
    if (treffer) return t(schluessel, Object.fromEntries(namen.map((n, i) => [n, meldungText(treffer[i + 1])])));
  }
  return text;
}
