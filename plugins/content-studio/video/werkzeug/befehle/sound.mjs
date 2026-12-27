// Sounds aus der Bibliothek (sounds/) an Einblendungen, Mausklicks oder feste Zeiten im Projekt hängen.
// Die Abnahme spielt sie live, die Endfassung mischt sie in den Ton.
import path from 'node:path';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { leseArbeitsvideo, leseEinblendungen, ANIMATION } from '../lib/einblendungen.mjs';
import { schreibeJson } from '../lib/dateien.mjs';
import { leseProjekt, projektPfad } from '../lib/projekt.mjs';
import { entferneSound, leseProjektSounds, listeAudio, setzeSound } from '../lib/sounds.mjs';
import { soundZeiten } from '../../studio/web/src/lib/sounds.js';
import { klicksDesProjekts } from './abnahme.mjs';

async function ordnerAus(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  await leseProjekt(ordner);
  return ordner;
}

// Ohne --projekt: die Bibliothek. Mit --projekt: dazu die Sounds im Projekt und wann sie klingen.
export async function liste({ optionen }) {
  const bibliothek = (await listeAudio()).dateien.map((s) => s.datei);
  if (!optionen.projekt) return { bibliothek };
  const ordner = await ordnerAus(optionen, 'sound liste --projekt <ordner>');
  const sounds = await leseProjektSounds(ordner);
  const info = await leseArbeitsvideo(ordner);
  return { bibliothek, sounds, zeiten: soundZeiten(sounds, await leseEinblendungen(ordner), info?.klicks ?? []) };
}

export async function setzen({ optionen }) {
  const ordner = await ordnerAus(optionen, 'sound setzen --projekt <ordner> --datei sounds/whoosh/whoosh.wav (--einblendung e1 [--am ende] | --zeit 12.3 | --klicks) [--spur 1-3] [--pegel -12] [--versatz -0.1] [--dauer s] [--einblenden s] [--ausblenden s]');
  if (optionen.einblendung && !(await leseEinblendungen(ordner)).some((e) => e.id === optionen.einblendung)) {
    throw new WerkzeugFehler(`Einblendung ${optionen.einblendung} gibt es nicht`, { code: 2, hinweis: 'node werkzeug/cli.mjs einblendung liste --projekt <ordner>' });
  }
  const sound = await setzeSound(ordner, {
    datei: optionen.datei, einblendung: optionen.einblendung, am: optionen.am, zeit: optionen.zeit,
    klicks: Boolean(optionen.klicks), pegel: optionen.pegel, versatz: optionen.versatz, spur: optionen.spur,
    dauer: optionen.dauer, einblenden: optionen.einblenden, ausblenden: optionen.ausblenden,
  });
  // Ältere Arbeitsvideos kennen die Klickzeiten noch nicht; die Abnahme braucht sie für Klick-Sounds.
  if (sound.klicks) {
    const info = await leseArbeitsvideo(ordner);
    if (info && !info.klicks) {
      await schreibeJson(projektPfad(ordner, `${ANIMATION}/arbeitsvideo.json`), { ...info, klicks: ((await klicksDesProjekts(ordner)) ?? []).map((k) => ({ zeit: k.zeit })) });
    }
  }
  return { sound };
}

export async function entfernen({ positionen, optionen }) {
  const ordner = await ordnerAus(optionen, 'sound entfernen <id> --projekt <ordner>');
  if (!positionen[0]) throw new WerkzeugFehler('Id fehlt (s1, s2 …)', { code: 2 });
  return entferneSound(ordner, positionen[0]);
}
