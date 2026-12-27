// Der deutsche Text ist der Schlüssel. Fehlt eine Übersetzung, erscheint Deutsch.
import { EN, MUSTER } from './en.js';

export const sprache = globalThis.document?.documentElement.lang === 'en' ? 'en' : 'de';
export const ORT = sprache === 'en' ? 'en-US' : 'de-DE';
export const t = (text, werte = {}) => ((sprache === 'en' && EN[text]) || text).replace(/\{(\w+)\}/g, (ganz, n) => werte[n] ?? ganz);

// Kurze Texte vom Server: Stand eines Videos, einer Marke, Fehlermeldungen.
export function meldung(text) {
  if (sprache !== 'en' || !text) return text;
  if (EN[text]) return EN[text];
  const [m, en] = MUSTER.map(([r, e]) => [text.match(r), e]).find(([x]) => x) ?? [];
  return m ? en.replace(/\$(\d)/g, (_, n) => m[n]) : text;
}
