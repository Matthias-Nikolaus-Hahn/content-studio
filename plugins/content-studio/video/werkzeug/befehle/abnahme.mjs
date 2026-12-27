import { stilMasken } from '../lib/sprecher.mjs';
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { arbeitsvideoArgumente, arbeitsvideoGraph, klicksImSchnitt, schnittInfo } from '../lib/arbeitsvideo.mjs';
import { schreibeChatNachricht } from '../lib/chat.mjs';
import { existiert, leseJson, schreibeJson } from '../lib/dateien.mjs';
import {
  ANIMATION, aendereEinblendung, animationAnlegen, entferneEinblendung, leseArbeitsvideo, leseEinblendungen,
  maskenAuffrischen, neueEinblendung, schreibeIndex,
} from '../lib/einblendungen.mjs';
import { leseProfil } from '../lib/marke.mjs';
import { MAUS_DATEIEN, leseAufnahme } from '../lib/maus.mjs';
import { laufen } from '../lib/programme.mjs';
import { PHASEN, leseProjekt, projektPfad, schreibeProjekt, setzePhase, zurueckInFeinschnitt } from '../lib/projekt.mjs';
import { leseSchnitt } from '../lib/schnitt.mjs';
import { ergaenzungsArt, leseStil, stilErgaenzen, stilMitMarke } from '../lib/videostil.mjs';
import { runden3 } from '../lib/zeit.mjs';
import { untertitelBauen } from '../lib/untertitel.mjs';
import { rastern, segmente } from '../../studio/web/src/lib/zeitachse.js';

async function projektOrdner(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  await leseProjekt(ordner);
  return ordner;
}

async function werteAus(optionen) {
  if (optionen['werte-datei']) return JSON.parse(await readFile(path.resolve(optionen['werte-datei']), 'utf8'));
  if (optionen.werte === undefined) return undefined;
  try {
    return JSON.parse(optionen.werte);
  } catch {
    throw new WerkzeugFehler('--werte ist kein JSON', { code: 2, hinweis: 'Beispiel: --werte \'{"name":"Vorname Nachname"}\' oder --werte-datei werte.json' });
  }
}

const zahl = (x) => (x === undefined ? undefined : Number(x));

// Aufnahmedaten und Klicks aus dem Screen-Studio-Paket, für die Zooms im Arbeitsvideo und in der Endfassung.
export async function leseScreenStudio(ordner) {
  const aufnahme = await leseAufnahme(ordner);
  if (!aufnahme) return null;
  const k = projektPfad(ordner, MAUS_DATEIEN.klicks);
  return { aufnahme, klicks: (await existiert(k)) ? await leseJson(k) : [] };
}

export async function weitergebenRender({ optionen, einstellungen: einst }) {
  const ordner = await projektOrdner(optionen, 'weitergeben-render --projekt <ordner>');
  const projekt = await leseProjekt(ordner);
  const schnitt = await leseSchnitt(ordner);
  if (!schnitt?.clips?.length) {
    throw new WerkzeugFehler('Keine Schnittliste mit Clips', { hinweis: 'Erst im Studio schneiden oder node werkzeug/cli.mjs schnitt anlegen' });
  }
  if (!projekt.proxy?.ton) throw new WerkzeugFehler('Keine Proxys', { hinweis: `node werkzeug/cli.mjs proxy --projekt "${ordner}"` });
  const profil = projekt.marke ? await leseProfil(projekt.marke).catch(() => null) : null;
  const stil = projekt.stil ? await stilErgaenzen(stilMitMarke(await leseStil(projekt.stil), profil, projekt), ergaenzungsArt(projekt)) : null;
  // Green Screen: Personenmaske der Kamera einmal rechnen (danach aus proxy/kamera-maske.mp4).
  const masken = await stilMasken(ordner, projekt, stil);
  const g = arbeitsvideoGraph({ projekt, schnitt, stil, einblendungen: await leseEinblendungen(ordner), screenStudio: await leseScreenStudio(ordner), masken });
  const graphDatei = projektPfad(ordner, 'render/arbeitsvideo-graph.txt');
  const ziel = projektPfad(ordner, `${ANIMATION}/assets/schnitt.mp4`);
  await mkdir(path.dirname(graphDatei), { recursive: true });
  await mkdir(path.dirname(ziel), { recursive: true });
  await writeFile(graphDatei, g.graph, 'utf8');
  const t0 = Date.now();
  await laufen(einst.ffmpeg, arbeitsvideoArgumente({ eingaenge: g.eingaenge.map((e) => projektPfad(ordner, e)), graphDatei, ziel }));
  await schreibeJson(projektPfad(ordner, `${ANIMATION}/arbeitsvideo.json`), {
    version: 1, erstellt: new Date().toISOString(), schnittVersion: schnitt.version,
    stil: projekt.stil ?? null, marke: projekt.marke ?? null, ...schnittInfo(schnitt, projekt.dauer),
    // Für die Klick-Sounds in der Abnahme: nur die Zeiten.
    klicks: ((await klicksDesProjekts(ordner)) ?? []).map((k) => ({ zeit: k.zeit })),
  });
  await animationAnlegen(ordner, profil);
  await schreibeIndex(ordner);
  await maskenAuffrischen(ordner);
  // Stile mit Untertiteln (reel) bekommen sie gleich mit; ein Fehler hier hält das Arbeitsvideo nicht auf.
  const untertitel = stil?.untertitel
    ? await untertitelBauen(ordner).catch((f) => ({ fehler: f.message, hinweis: f.hinweis }))
    : null;
  await setzePhase(ordner, 'animation');
  return { arbeitsvideo: `${ANIMATION}/assets/schnitt.mp4`, dauer: g.dauer, clips: g.segmente, groesse: `${g.groesse.breite}x${g.groesse.hoehe}`, sekunden: runden3((Date.now() - t0) / 1000), untertitel };
}

// Mausklicks auf der Schnittzeit; null ohne Screen-Studio-Klicks. Für den Befehl klicks, die Klick-Sounds und arbeitsvideo.json.
export async function klicksDesProjekts(ordner, { groesse } = {}) {
  const projekt = await leseProjekt(ordner);
  const datei = projektPfad(ordner, 'quelle/klicks.json');
  if (!(await existiert(datei))) return null;
  const schnitt = await leseSchnitt(ordner);
  if (!schnitt) throw new WerkzeugFehler('Noch keine Schnittliste', { hinweis: 'Klicks werden auf die Schnittzeit umgerechnet' });
  const bs = projekt.spuren.find((s) => s.name === 'bildschirm');
  // Klicks stehen im Paket in Punkten des Bildschirms, nicht in Videopixeln.
  const a = await leseAufnahme(ordner);
  const [breite, hoehe] = groesse ? String(groesse).split('x').map(Number) : [a?.breite ?? bs?.video?.breite, a?.hoehe ?? bs?.video?.hoehe];
  return klicksImSchnitt(await leseJson(datei), rastern(segmente(schnitt, projekt.dauer)), { versatz: bs?.versatz ?? 0, start: a?.start ?? 0, breite, hoehe });
}

export async function klicks({ optionen }) {
  const ordner = await projektOrdner(optionen, 'klicks --projekt <ordner> [--groesse 1920x1080]');
  const liste = await klicksDesProjekts(ordner, { groesse: optionen.groesse });
  return liste ? { klicks: liste } : { klicks: [], hinweis: 'Keine Mausklicks im Projekt (gibt es nur bei Screen-Studio-Aufnahmen)' };
}

export async function einblendungNeu({ positionen, optionen }) {
  const ordner = await projektOrdner(optionen, 'einblendung neu <baustein|frei|punch-in> --projekt <ordner> --start <s>');
  if (!positionen[0]) throw new WerkzeugFehler('Baustein fehlt', { code: 2, hinweis: 'z. B. einblendung neu bauchbinde --start 2 --werte \'{"name":"…"}\'' });
  const einblendung = await neueEinblendung(ordner, {
    baustein: positionen[0], start: zahl(optionen.start), dauer: zahl(optionen.dauer),
    werte: (await werteAus(optionen)) ?? {}, datei: optionen.datei ?? null, name: optionen.name ?? null, ebene: optionen.ebene,
    abdunkeln: zahl(optionen.abdunkeln),
  });
  return { einblendung };
}

export async function einblendungAendern({ positionen, optionen }) {
  const ordner = await projektOrdner(optionen, 'einblendung aendern <id> --projekt <ordner>');
  if (!positionen[0]) throw new WerkzeugFehler('Id fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs einblendung aendern e1 --projekt <ordner> --start 3' });
  const einblendung = await aendereEinblendung(ordner, positionen[0], {
    start: zahl(optionen.start), dauer: zahl(optionen.dauer), werte: await werteAus(optionen), datei: optionen.datei, ebene: optionen.ebene, spur: zahl(optionen.spur),
    abdunkeln: zahl(optionen.abdunkeln),
  });
  return { einblendung };
}

export async function einblendungEntfernen({ positionen, optionen }) {
  const ordner = await projektOrdner(optionen, 'einblendung entfernen <id> --projekt <ordner>');
  if (!positionen[0]) throw new WerkzeugFehler('Id fehlt', { code: 2 });
  return entferneEinblendung(ordner, positionen[0]);
}

export async function einblendungListe({ optionen }) {
  const ordner = await projektOrdner(optionen, 'einblendung liste --projekt <ordner>');
  return { einblendungen: await leseEinblendungen(ordner), arbeitsvideo: await leseArbeitsvideo(ordner) };
}

export async function entwurfBereit({ optionen }) {
  const ordner = await projektOrdner(optionen, 'entwurf bereit --projekt <ordner>');
  // Neuer Entwurf: Nutzer ordnet erst die Bausteine an (Phase anordnen). Nach Feedback aus der Abnahme bleibt es dort.
  const projekt = await leseProjekt(ordner);
  if (projekt.phase !== 'abnahme') projekt.phase = 'anordnen';
  projekt.entwurf = (projekt.entwurf ?? 0) + 1;
  await schreibeProjekt(ordner, projekt);
  await schreibeChatNachricht(ordner, {
    von: 'studio',
    text: projekt.phase === 'abnahme' ? `Entwurf ${projekt.entwurf} ist bereit zur Abnahme.` : `Entwurf ${projekt.entwurf} ist da: Bausteine anordnen, dann Ton, dann Abnahme.`,
  });
  return { entwurf: projekt.entwurf, phase: projekt.phase };
}

export async function phase({ positionen, optionen }) {
  const ordner = await projektOrdner(optionen, 'phase <name> --projekt <ordner> [--zurueck]');
  if (optionen.zurueck) {
    if (positionen[0] !== 'feinschnitt') throw new WerkzeugFehler('--zurueck geht nur mit feinschnitt', { code: 2, hinweis: 'node werkzeug/cli.mjs phase feinschnitt --zurueck --projekt <ordner>' });
    return { phase: (await zurueckInFeinschnitt(ordner)).phase };
  }
  const vorher = (await leseProjekt(ordner)).phase;
  const nachher = (await setzePhase(ordner, positionen[0])).phase;
  if (PHASEN.indexOf(positionen[0]) < PHASEN.indexOf(vorher)) {
    throw new WerkzeugFehler(`Phase bleibt ${vorher}: rückwärts geht es nur mit phase feinschnitt --zurueck`, { code: 2 });
  }
  return { phase: nachher };
}
