// Farbkorrektur und Look nur auf der Kameraspur (docs/plan-farbe-und-klang.md). Looks sind .cube-Dateien in looks/,
// etwa aus DaVinci („Generate LUT“). Neutrale Werte erzeugen keinen Filter.
import path from 'node:path';
import { WerkzeugFehler } from './ausgabe.mjs';
import { datenOrdner } from './einstellungen.mjs';

export const LOOKS_ORDNER = path.join(datenOrdner(), 'looks');
export const NEUTRAL = { look: null, staerke: 1, belichtung: 0, kontrast: 1, saettigung: 1, gamma: 1, temperatur: 6500 };
const n = (x) => Number(Number(x).toFixed(3));

export function lookPfad(look) {
  if (String(look).split('/').some((t) => !t || t === '.' || t === '..')) throw new WerkzeugFehler(`Ungültiger Look: ${look}`, { code: 2 });
  return path.join(LOOKS_ORDNER, `${look}.cube`);
}

// Pfad für eine Filteroption im Graphen: außen in '…' (Graph-Ebene), innen Doppelpunkt und Backslash escapt (Options-Ebene).
export function filterPfad(p) {
  if (p.includes("'")) throw new WerkzeugFehler(`Pfad mit Apostroph geht im Filter nicht: ${p}`, { hinweis: 'Look-Datei oder Ordner umbenennen' });
  return `'${p.replace(/[\\:]/g, (c) => `\\${c}`)}'`;
}

// Kette von [ein] nach [aus] als Graph-Zeilen; null, wenn nichts zu tun ist.
export function farbGraph(farbe, ein, aus) {
  const f = { ...NEUTRAL, ...(farbe ?? {}) };
  const z = [];
  let von = ein;
  const schritt = (filter) => {
    const ziel = `${aus}f${z.length}`;
    z.push(`[${von}]${filter}[${ziel}]`);
    von = ziel;
  };
  if (f.look && f.staerke > 0) {
    const lut = `lut3d=file=${filterPfad(lookPfad(f.look))}:interp=tetrahedral`;
    if (f.staerke >= 1) schritt(lut);
    else {
      z.push(`[${von}]split[${aus}o][${aus}l]`, `[${aus}l]${lut}[${aus}g]`);
      von = `${aus}m`;
      z.push(`[${aus}o][${aus}g]blend=all_mode=normal:all_opacity=${n(f.staerke)}[${von}]`);
    }
  }
  if (f.belichtung !== 0 || f.kontrast !== 1 || f.saettigung !== 1 || f.gamma !== 1) {
    schritt(`eq=brightness=${n(f.belichtung)}:contrast=${n(f.kontrast)}:saturation=${n(f.saettigung)}:gamma=${n(f.gamma)}`);
  }
  if (f.temperatur !== 6500) schritt(`colortemperature=temperature=${Math.round(f.temperatur)}`);
  if (!z.length) return null;
  // Letztes Label auf [aus] umbenennen.
  z[z.length - 1] = z[z.length - 1].replace(/\[[^\]]+\]$/, `[${aus}]`);
  return z;
}
