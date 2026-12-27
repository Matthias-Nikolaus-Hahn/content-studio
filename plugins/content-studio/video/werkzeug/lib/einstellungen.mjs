import os from 'node:os';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WerkzeugFehler } from './ausgabe.mjs';
import { existiert, schreibeJson } from './dateien.mjs';

export const STUDIO_ORDNER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Die Kundenfassung (kundenfassung/bauen.mjs) legt diese Datei in ihren Studio-Ordner. Dort ist der Code ein Plugin,
// das bei jedem Update ersetzt wird. Darum liegen Marken, bestätigte Regeln, Looks und Audio dann im Benutzerordner.
export const KUNDENFASSUNG = existsSync(path.join(STUDIO_ORDNER, 'kundenfassung.json'));

export function datenOrdner({ env = process.env, kundenfassung = KUNDENFASSUNG, home = os.homedir(), studioOrdner = STUDIO_ORDNER } = {}) {
  if (env.VIDEO_STUDIO_DATEN) return env.VIDEO_STUDIO_DATEN;
  return kundenfassung ? path.join(home, '.video-studio', 'eigenes') : studioOrdner;
}

// Ordner mit node_modules/hyperframes; in der Kundenfassung ebenfalls außerhalb des Plugins.
export function umgebungOrdner({ kundenfassung = KUNDENFASSUNG, home = os.homedir(), studioOrdner = STUDIO_ORDNER } = {}) {
  return kundenfassung ? path.join(home, '.video-studio', 'umgebung') : studioOrdner;
}

// Pakete, die mit HyperFrames kommen, aus der Umgebung laden: Vom Plugin-Ordner aus findet Node sie nicht.
export const ladePaket = (name, ordner = umgebungOrdner()) => import(pathToFileURL(createRequire(path.join(ordner, 'package.json')).resolve(name)).href);

export function pfadModul(plattform = process.platform) {
  return plattform === 'win32' ? path.win32 : path.posix;
}

export function einstellungsPfad({ plattform = process.platform, home = os.homedir(), env = process.env } = {}) {
  if (env.VIDEO_STUDIO_EINSTELLUNGEN) return env.VIDEO_STUDIO_EINSTELLUNGEN;
  return pfadModul(plattform).join(home, '.video-studio', 'einstellungen.json');
}

export function standardEinstellungen({
  plattform = process.platform, home = os.homedir(), studioOrdner = STUDIO_ORDNER, kundenfassung = KUNDENFASSUNG,
} = {}) {
  const p = pfadModul(plattform);
  const modelle = p.join(home, '.cache', 'whisper-models');
  const venv = kundenfassung ? p.join(home, '.video-studio', 'umgebung', '.venv') : p.join(studioOrdner, 'werkzeug', 'video-use', '.venv');
  return {
    version: 1,
    ablage: p.join(home, 'Videoprojekte'),
    ffmpeg: 'ffmpeg',
    ffprobe: 'ffprobe',
    whisper: {
      programm: 'whisper-cli',
      vorArgumente: [],
      modell: p.join(modelle, 'ggml-large-v3-turbo.bin'),
      vad: p.join(modelle, 'ggml-silero-v5.1.2.bin'),
      dtw: 'large.v3.turbo',
    },
    python: plattform === 'win32' ? p.join(venv, 'Scripts', 'python.exe') : p.join(venv, 'bin', 'python'),
    gpu: plattform === 'darwin' ? 'metal' : 'keine',
    sprache: 'de',
  };
}

export function zusammenfuehren(standard, eigene) {
  const ergebnis = { ...standard };
  for (const [k, v] of Object.entries(eigene ?? {})) {
    const beidesObjekt = v && typeof v === 'object' && !Array.isArray(v)
      && standard[k] && typeof standard[k] === 'object' && !Array.isArray(standard[k]);
    ergebnis[k] = beidesObjekt ? { ...standard[k], ...v } : v;
  }
  return ergebnis;
}

export async function einstellungenVorhanden(optionen = {}) {
  return existiert(einstellungsPfad(optionen));
}

export async function ladeEinstellungen(optionen = {}) {
  const datei = einstellungsPfad(optionen);
  let eigene = {};
  try {
    eigene = JSON.parse(await readFile(datei, 'utf8'));
  } catch (f) {
    if (f.code !== 'ENOENT') {
      throw new WerkzeugFehler(`Einstellungen nicht lesbar: ${datei} (${f.message})`, {
        hinweis: 'Datei reparieren oder löschen, dann node werkzeug/cli.mjs einrichtung ausführen',
      });
    }
  }
  return zusammenfuehren(standardEinstellungen(optionen), eigene);
}

// Gemeinsamer Ordner der Markenquellen für alle Studios: <Marken>/<marke>/marke.json mit assets/ (docs/plan-marken-ordner.md).
export async function markenQuellen({ env = process.env, kundenfassung = KUNDENFASSUNG, home = os.homedir(), studioOrdner = STUDIO_ORDNER, einstellungen = null } = {}) {
  if (env.STUDIO_MARKEN_QUELLEN) return env.STUDIO_MARKEN_QUELLEN;
  const e = einstellungen ?? (await ladeEinstellungen());
  return e.markenQuellen ?? (kundenfassung ? path.join(home, 'Marken') : path.resolve(studioOrdner, '..', 'marken'));
}

export async function speichereEinstellungen(werte, optionen = {}) {
  const datei = einstellungsPfad(optionen);
  await schreibeJson(datei, werte);
  return datei;
}

// Der globale Skill /videoschnitt findet den Studio-Code über dieses Feld (Mac und Windows haben verschiedene Pfade).
export async function merkeStudioOrdner(optionen = {}, ordner = STUDIO_ORDNER) {
  const datei = einstellungsPfad(optionen);
  let eigene = {};
  try {
    eigene = JSON.parse(await readFile(datei, 'utf8'));
  } catch (f) {
    if (f.code !== 'ENOENT') throw new WerkzeugFehler(`Einstellungen nicht lesbar: ${datei} (${f.message})`);
  }
  if (eigene.studio === ordner) return false;
  await schreibeJson(datei, { ...eigene, studio: ordner });
  return true;
}
