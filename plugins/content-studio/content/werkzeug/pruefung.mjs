// Prüfung der Inhalte vor der Ausgabe. Was nur der Browser sehen kann (Text läuft über, Bild fehlt), prüft seite.js.
import { tokens, kontrast } from './marke.mjs';

export function pruefeInhalt({ vorlage, felder, marke, variante }) {
  const liste = [];
  for (const f of vorlage.felder ?? []) {
    const w = String(felder?.[f.id] ?? '').trim();
    if (f.pflicht && !w) liste.push({ art: 'fehler', feld: f.id, text: `„${f.name}“ ist leer.` });
    if (f.art === 'text' && f.max && w.replace(/\*/g, '').length > f.max) {
      liste.push({ art: 'warnung', feld: f.id, text: `„${f.name}“ ist länger als empfohlen (${w.replace(/\*/g, '').length} von ${f.max} Zeichen).` });
    }
    if (f.art === 'liste') {
      const zeilen = w.split('\n').filter((z) => z.trim()).length;
      if (f.maxZeilen && zeilen > f.maxZeilen) liste.push({ art: 'warnung', feld: f.id, text: `„${f.name}“ hat ${zeilen} Punkte, empfohlen sind höchstens ${f.maxZeilen}.` });
    }
  }
  const t = tokens(marke.daten, variante);
  const k = kontrast(t['--c-grund'], t['--c-text']);
  if (k < 4.5) liste.push({ art: 'warnung', text: `Kontrast von Text zu Grund ist ${k.toFixed(1)} : 1, empfohlen sind mindestens 4,5 : 1.` });
  return liste;
}

export const hatFehler = (liste) => liste.some((e) => e.art === 'fehler');
