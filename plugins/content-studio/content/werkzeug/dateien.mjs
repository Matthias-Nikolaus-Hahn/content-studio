import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';

export const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Kennungen für Marken, Vorlagen und Stücke: nur Kleinbuchstaben, Ziffern, Bindestrich.
export const KENNUNG = /^[a-z0-9][a-z0-9-]*$/;

export class StudioFehler extends Error {
  constructor(text, status = 400) { super(text); this.status = status; }
}

export function pruefeKennung(wert, was = 'Kennung') {
  if (typeof wert !== 'string' || !KENNUNG.test(wert)) throw new StudioFehler(`${was} ungültig: ${wert}`);
  return wert;
}

export async function existiert(datei) {
  try { await access(datei); return true; } catch { return false; }
}

export async function liesJson(datei) {
  return JSON.parse(await readFile(datei, 'utf8'));
}

export async function schreibeJson(datei, daten) {
  await mkdir(path.dirname(datei), { recursive: true });
  await writeFile(datei, `${JSON.stringify(daten, null, 2)}\n`);
}

// Aus „Mein erster Post!“ wird „mein-erster-post“.
export function kennungAus(text) {
  const k = String(text).toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return k || 'stueck';
}
