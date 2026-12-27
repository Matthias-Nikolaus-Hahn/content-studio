import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { leseJson } from '../lib/dateien.mjs';
import { leseProjekt, projektPfad } from '../lib/projekt.mjs';
import {
  erlaubteAnsichten, leseSchnitt, pruefeSchnittliste, schnittAusWoertern, schreibeSchnitt, startAnsicht,
} from '../lib/schnitt.mjs';

function projektOrdner(optionen, befehl) {
  if (!optionen.projekt) {
    throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs schnitt ${befehl} --projekt <ordner>` });
  }
  return path.resolve(optionen.projekt);
}

async function leseEingabe(optionen, befehl) {
  if (!optionen.datei) {
    throw new WerkzeugFehler('--datei fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs schnitt ${befehl} --projekt <ordner> --datei <schnittliste.json>` });
  }
  try {
    return JSON.parse(await readFile(path.resolve(optionen.datei), 'utf8'));
  } catch (f) {
    throw new WerkzeugFehler(`Datei nicht lesbar: ${optionen.datei} (${f.message})`, { code: 2 });
  }
}

// Konflikt und ungültige Liste sind erwartbare Antworten, keine Abstürze: ok:false mit allen Angaben.
function abgelehnt(f) {
  if (f instanceof WerkzeugFehler && (f.art === 'konflikt' || f.art === 'ungueltig')) {
    return { ok: false, art: f.art, fehler: f.message, hinweis: f.hinweis, probleme: f.probleme ?? [], version: f.aktuell?.version ?? null };
  }
  throw f;
}

export async function lesen({ optionen }) {
  const ordner = projektOrdner(optionen, 'lesen');
  await leseProjekt(ordner);
  const schnittliste = await leseSchnitt(ordner);
  if (!schnittliste) {
    throw new WerkzeugFehler('Noch keine Schnittliste', { hinweis: `node werkzeug/cli.mjs schnitt anlegen --projekt "${ordner}"` });
  }
  return { schnittliste };
}

export async function schreiben({ optionen }) {
  const ordner = projektOrdner(optionen, 'schreiben');
  const liste = await leseEingabe(optionen, 'schreiben');
  try {
    const neu = await schreibeSchnitt(ordner, liste, { von: 'claude' });
    return { version: neu.version, clips: neu.clips.length };
  } catch (f) {
    return abgelehnt(f);
  }
}

export async function pruefen({ optionen }) {
  const ordner = projektOrdner(optionen, 'pruefen');
  const projekt = await leseProjekt(ordner);
  const liste = await leseEingabe(optionen, 'pruefen');
  const probleme = pruefeSchnittliste(liste, { dauer: projekt.dauer, ansichten: erlaubteAnsichten(projekt) });
  if (probleme.length) return { ok: false, art: 'ungueltig', fehler: `Schnittliste ungültig: ${probleme[0]}`, probleme };
  return { probleme: [] };
}

export async function anlegen({ optionen }) {
  const ordner = projektOrdner(optionen, 'anlegen');
  const projekt = await leseProjekt(ordner);
  if (!projekt.transkript?.woerter) {
    throw new WerkzeugFehler('Kein Transkript vorhanden', { hinweis: `Zuerst node werkzeug/cli.mjs transkribieren --projekt "${ordner}"` });
  }
  const vorhanden = await leseSchnitt(ordner);
  if (vorhanden && !optionen.neu) {
    throw new WerkzeugFehler('Es gibt schon eine Schnittliste', { hinweis: 'Mit --neu ersetzen, die alte Fassung landet in verlauf/' });
  }
  const { woerter } = await leseJson(projektPfad(ordner, projekt.transkript.woerter));
  const liste = schnittAusWoertern(woerter, {
    dauer: projekt.dauer,
    pauseAb: Number(optionen.pause ?? 1),
    kapitelAlle: Number(optionen['kapitel-alle'] ?? 0),
    ansicht: startAnsicht(projekt),
    format: projekt.format,
  });
  liste.version = vorhanden?.version ?? 0;
  try {
    const neu = await schreibeSchnitt(ordner, liste, { von: 'claude' });
    return { version: neu.version, clips: neu.clips.length, kapitel: neu.kapitel.length };
  } catch (f) {
    return abgelehnt(f);
  }
}
