// Die Musterseite einer Marke (vorschau.html) liegt als fertige Datei im Markenordner. Auf Englisch übersetzt das
// Studio ihre festen Texte nach dem Laden; Name, Farben und Bausteine der Marke bleiben, wie sie sind.
import { meldungText, sprache } from './sprache.js';

// Im hellen Modus hellt das Studio nur den Rahmen der Seite auf, nicht die Farben und Bausteine der Marke.
const HELL = `
  body { background: #f6f6f5; color: #161616; }
  .leise { color: #5f5f66; }
  h2 { color: #8a5c00; }
  .weg { border-color: #dcdcd9; color: #5f5f66; }
`;

export function uebersetzeMusterseite(dokument) {
  if (dokument?.head && document.documentElement.dataset.modus === 'hell') {
    dokument.head.append(Object.assign(dokument.createElement('style'), { textContent: HELL }));
  }
  if (sprache !== 'en' || !dokument) return;
  dokument.documentElement.lang = 'en';
  for (const el of dokument.querySelectorAll('h2, .display, .body, .raster > p, .weg')) el.textContent = meldungText(el.textContent.trim());
  for (const el of dokument.querySelectorAll('.weg')) el.title = meldungText(el.title);
  const kopf = dokument.querySelector('h1 + .leise');
  if (kopf) kopf.textContent = meldungText(kopf.textContent.trim());
}
