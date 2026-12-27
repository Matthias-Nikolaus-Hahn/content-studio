import { t } from './sprache.js';
import { quelleZuSchnitt } from './zeitachse.js';

// Gleiche Regel wie werkzeug/lib/sitzung.mjs (Spezifikation E1: 60 s ohne Lebenszeichen).
export const GRENZE_MS = 60000;

export function verbindung(sitzung, jetzt = Date.now(), grenzeMs = GRENZE_MS) {
  const zeit = sitzung?.lebenszeichen ? Date.parse(sitzung.lebenszeichen) : NaN;
  const verbunden = Number.isFinite(zeit) && jetzt - zeit < grenzeMs;
  return { verbunden, status: verbunden ? (sitzung.status ?? 'wartet') : 'getrennt', was: verbunden ? (sitzung.was ?? null) : null };
}

// Das Lebenszeichen liegt in lebenszeichen.json (Puls von lauschen), der Rest in sitzung.json; das jüngere gilt.
export function sitzungMitPuls(sitzung, puls) {
  const s = sitzung && typeof sitzung === 'object' ? { ...sitzung } : {};
  if (puls?.lebenszeichen && (!s.lebenszeichen || puls.lebenszeichen > s.lebenszeichen)) s.lebenszeichen = puls.lebenszeichen;
  return s;
}

export function statusText(v) {
  if (!v.verbunden) return t('Claude ist nicht verbunden');
  return v.status === 'arbeitet' ? `${t('arbeitet')}${v.was ? `: ${v.was}` : ''}` : t('wartet');
}

// Marker im Feinschnitt liegen auf der Quellzeit (achse 'quelle', ältere ohne achse ebenso).
export function markerSchnittzeit(marker, segs) {
  if (marker.achse && marker.achse !== 'quelle') return marker.zeit;
  return quelleZuSchnitt(segs, marker.zeit);
}
