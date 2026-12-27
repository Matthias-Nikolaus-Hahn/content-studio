// ~/.studio/einstellungen.json: welche Bereiche an sind und wo die Studios liegen. Fehlt etwas, gilt die Ablage in Tools/.
import os from 'node:os';
import path from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATEI = path.join(os.homedir(), '.studio', 'einstellungen.json');

export async function liesDatei(datei) {
  try { return JSON.parse(await readFile(datei, 'utf8')); } catch (f) {
    if (f.code === 'ENOENT') return {};
    throw new Error(`Einstellungen nicht lesbar: ${datei} (${f.message})`);
  }
}

// Der Bau der Kundenfassung legt diese Datei in den Ordner. Dort ist die Hülle Teil eines Plugins, das jedes Update ersetzt.
const KENNZEICHEN = path.join(WURZEL, 'kundenfassung.json');
export const KUNDE = existsSync(KENNZEICHEN) ? JSON.parse(readFileSync(KENNZEICHEN, 'utf8')) : null;

export async function ladeEinstellungen({ datei = DATEI, wurzel = WURZEL, kunde = KUNDE, home = os.homedir() } = {}) {
  const e = await liesDatei(datei);
  const daneben = (...p) => path.resolve(wurzel, '..', ...p);
  // Im Plugin zählt immer der eigene Ordner, sonst zeigte ein alter Eintrag nach dem Update ins Leere.
  const ordner = kunde
    ? { video: daneben('video'), content: daneben('content') }
    : { video: daneben('Video Studio'), content: daneben('Content Studio'), ...e.ordner };
  return {
    port: Number(process.env.STUDIO_PORT) || 4560,
    bereiche: { video: !kunde, content: !kunde, ...e.bereiche },
    ordner,
    markenOrdner: e.markenOrdner ?? (kunde ? [path.join(home, 'Marken')] : [daneben('marken')]),
    ablage: {
      videoMarken: kunde ? path.join(home, '.video-studio', 'eigenes', 'marken') : path.join(ordner.video, 'marken'),
      contentMarken: kunde ? path.join(home, '.studio', 'content', 'marken') : path.join(ordner.content, 'marken'),
      sicherung: path.join(home, '.studio', 'sicherung'),
    },
  };
}

// Über dieses Feld findet der Befehl „adresse“ des Video Studios die Hülle.
export async function merkeHuelle({ datei = DATEI, wurzel = WURZEL } = {}) {
  const e = await liesDatei(datei);
  if (e.huelle !== wurzel) await ergaenze(datei, { huelle: wurzel });
}

async function ergaenze(datei, neu) {
  const e = await liesDatei(datei);
  await mkdir(path.dirname(datei), { recursive: true });
  await writeFile(datei, `${JSON.stringify({ ...e, ...neu }, null, 2)}\n`);
}

// Sprache der Oberfläche. Beide Studios lesen dasselbe Feld, darum gilt sie überall.
export const SPRACHEN = ['de', 'en'];
export async function leseSprache({ datei = DATEI } = {}) {
  const s = process.env.STUDIO_SPRACHE ?? (await liesDatei(datei).catch(() => ({}))).sprache;
  return SPRACHEN.includes(s) ? s : 'de';
}
// Hell oder dunkel. Ohne Wahl (null) bleibt jede Oberfläche, wie sie ist: Schnittplatz dunkel, alles andere hell.
export const MODI = ['hell', 'dunkel'];
export async function leseModus({ datei = DATEI } = {}) {
  const m = process.env.STUDIO_MODUS ?? (await liesDatei(datei).catch(() => ({}))).modus;
  return MODI.includes(m) ? m : null;
}
export const merkeOberflaeche = (wahl, { datei = DATEI } = {}) => ergaenze(datei, wahl);
