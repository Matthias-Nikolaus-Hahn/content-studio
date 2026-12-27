// Sprache der Oberfläche: Feld „sprache“ in ~/.studio/einstellungen.json (gilt für alle Studios), „de“ oder „en“.
// Wird nicht zwischengespeichert, so reicht nach dem Umschalten ein Neuladen.
import os from 'node:os';
import path from 'node:path';
import { readFile } from 'node:fs/promises';

export async function leseSprache({ datei = path.join(os.homedir(), '.studio', 'einstellungen.json') } = {}) {
  let wert = process.env.STUDIO_SPRACHE;
  if (!wert) {
    try { wert = JSON.parse(await readFile(datei, 'utf8'))?.sprache; } catch { /* ohne lesbare Datei Deutsch */ }
  }
  return wert === 'en' ? 'en' : 'de';
}

// Hell oder dunkel, Feld „modus“. Ohne Wahl (null) behält jede Oberfläche ihr eigenes Aussehen. STUDIO_MODUS geht vor.
export async function leseModus({ datei = path.join(os.homedir(), '.studio', 'einstellungen.json') } = {}) {
  let wert = process.env.STUDIO_MODUS;
  if (!wert) {
    try { wert = JSON.parse(await readFile(datei, 'utf8'))?.modus; } catch { /* fehlt oder unlesbar */ }
  }
  return ['hell', 'dunkel'].includes(wert) ? wert : null;
}

// Trägt Sprache und Modus in die Seite ein.
export async function mitOberflaeche(html, optionen) {
  const modus = await leseModus(optionen);
  return html.replace('<html lang="de">', `<html lang="${await leseSprache(optionen)}"${modus ? ` data-modus="${modus}"` : ''}>`);
}
