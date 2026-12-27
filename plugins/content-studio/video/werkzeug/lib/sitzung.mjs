import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { schreibeJson } from './dateien.mjs';

export const SITZUNG_DATEI = 'sitzung.json';
// Das Lebenszeichen hat eine eigene Datei: Der Puls von `lauschen` (alle 15 s, eigener Prozess) schreibt nur sie
// und kann so `verarbeitet` und `status` in sitzung.json nicht mit einem alten Stand überschreiben.
export const LEBENSZEICHEN_DATEI = 'lebenszeichen.json';
export const GRENZE_MS = 60000;   // Spezifikation E1: kein Lebenszeichen seit 60 s → nicht verbunden
const LEER = { lebenszeichen: null, status: 'wartet', was: null, verarbeitet: 0 };

// Fehlt die Datei oder ist sie kaputt: leer. Andere Lesefehler (Windows: EPERM/EBUSY während des Umbenennens)
// kurz wiederholen und sonst werfen, damit nie `verarbeitet: 0` zurückgeschrieben wird.
async function leseDatei(datei) {
  for (let versuch = 0; ; versuch++) {
    try {
      return JSON.parse(await readFile(datei, 'utf8'));
    } catch (f) {
      if (f.code === 'ENOENT' || f instanceof SyntaxError) return null;
      if (versuch >= 3) throw f;
      await new Promise((ok) => setTimeout(ok, 25));
    }
  }
}

export async function leseSitzung(ordner) {
  const [sitzung, puls] = await Promise.all([
    leseDatei(path.join(ordner, SITZUNG_DATEI)),
    leseDatei(path.join(ordner, LEBENSZEICHEN_DATEI)),
  ]);
  const s = { ...LEER, ...(sitzung && typeof sitzung === 'object' ? sitzung : {}) };
  if (puls?.lebenszeichen && (!s.lebenszeichen || puls.lebenszeichen > s.lebenszeichen)) s.lebenszeichen = puls.lebenszeichen;
  return s;
}

// `aenderung` ist ein Objekt oder eine Funktion (frischer Stand → Objekt), damit z. B. max(verarbeitet, zu)
// auf dem gerade gelesenen Stand rechnet. Das Lebenszeichen geht in seine eigene Datei; sitzung.json wird nur
// geschrieben, wenn sich dort etwas ändert.
export async function aendereSitzung(ordner, aenderung) {
  const alt = await leseSitzung(ordner);
  const { lebenszeichen, ...rest } = typeof aenderung === 'function' ? aenderung(alt) : aenderung;
  if (lebenszeichen !== undefined) await schreibeJson(path.join(ordner, LEBENSZEICHEN_DATEI), { lebenszeichen });
  if (Object.keys(rest).length) {
    const { lebenszeichen: _, ...ohne } = { ...alt, ...rest };
    await schreibeJson(path.join(ordner, SITZUNG_DATEI), ohne);
  }
  return { ...alt, ...rest, ...(lebenszeichen !== undefined ? { lebenszeichen } : {}) };
}

export function verbindung(sitzung, jetzt = Date.now(), grenzeMs = GRENZE_MS) {
  const zeit = sitzung?.lebenszeichen ? Date.parse(sitzung.lebenszeichen) : NaN;
  const verbunden = Number.isFinite(zeit) && jetzt - zeit < grenzeMs;
  return { verbunden, status: verbunden ? (sitzung.status ?? 'wartet') : 'getrennt', was: verbunden ? (sitzung.was ?? null) : null };
}
