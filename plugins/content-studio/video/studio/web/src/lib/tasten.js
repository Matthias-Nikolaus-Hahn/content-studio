import { t } from './sprache.js';

const TASTEN = {
  ' ': 'abspielen', ArrowLeft: 'bildZurueck', ArrowRight: 'bildVor',
  j: 'rueckwaerts', k: 'halt', l: 'vorwaerts',
  s: 'teilen', q: 'kuerzeAnfang', w: 'kuerzeEnde', Delete: 'loeschen', Backspace: 'loeschen', Escape: 'abwaehlen',
  m: 'marker', f: 'marker', '?': 'hilfe',
};

export function aktionFuerTaste(e) {
  const ziel = e.target;
  if (ziel && (['INPUT', 'TEXTAREA', 'SELECT'].includes(ziel.tagName) || ziel.isContentEditable)) return null;
  const strg = e.metaKey || e.ctrlKey;
  const taste = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (strg && taste === 'z') return e.shiftKey ? 'wiederholen' : 'rueckgaengig';
  if (strg && taste === 'y') return 'wiederholen';
  if (strg || e.altKey) return null;
  return TASTEN[taste] ?? null;
}

export const TASTEN_HILFE = [
  [t('Leertaste'), t('Abspielen und anhalten')],
  ['J / K / L', t('Zurückspulen (mehrfach: schneller), Halt, Abspielen (mehrfach: schneller)')],
  ['← / →', t('Ein Bild zurück oder vor')],
  ['S', t('Clip am Abspielkopf teilen')],
  ['Q', t('Anfang bis zum Abspielkopf kürzen')],
  ['W', t('Ende ab dem Abspielkopf kürzen')],
  [t('Entf'), t('Gewählten Clip löschen, in der Animation den gewählten Baustein')],
  ['Esc', t('Baustein abwählen')],
  [t('M oder F'), t('Marker / Feedback (ab Stufe 4)')],
  [t('Strg/Cmd + Z'), t('Rückgängig')],
  [t('Umschalt + Strg/Cmd + Z'), t('Wiederholen')],
  [t('Strg/Cmd + Mausrad'), t('Zeitleiste zoomen')],
  ['?', t('Diese Hilfe')],
];
