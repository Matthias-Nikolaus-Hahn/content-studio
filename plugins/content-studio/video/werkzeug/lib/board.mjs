// Anschluss ans Projektboard (Content Studio, docs/projektboard-anschluss.md). Gleicher Ablauf wie im Content Studio
// (werkzeug/board.mjs dort). Das Studio kennt keine Schlüssel und keine Zugangsdaten:
// Es ruft nur die Befehle des Projektboards und des Skills vorschau auf und liest deren Ausgabe.
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { existiert, schreibeJson } from './dateien.mjs';
import { KUNDENFASSUNG } from './einstellungen.mjs';

const SKILLS = path.join(os.homedir(), '.claude', 'skills');
const PROGRAMME = {
  projektboard: path.join(SKILLS, 'projektboard', 'scripts', 'projektboard.mjs'),
  vorschau: path.join(SKILLS, 'vorschau', 'scripts', 'vorschau.mjs'),
};

// Ohne den Skill projektboard (und in der Kundenfassung) zeigt das Studio den Knopf nicht.
export const boardVerfuegbar = async () => !KUNDENFASSUNG && existiert(PROGRAMME.projektboard);

// Fehler mit HTTP-Status für den Server (400 falsche Eingabe, 409 noch nicht so weit, 502 Board oder Skill melden einen Fehler).
export function boardFehler(meldung, status = 400, hinweis = null) {
  return Object.assign(new WerkzeugFehler(meldung, { art: 'board', hinweis }), { status });
}

// Führt einen Befehl aus und liefert Exit-Code und Ausgaben, ohne bei Exit ungleich 0 zu werfen.
// Ein Video hochzuladen dauert: großzügige Frist.
export function ausfuehrenEcht(programm, argumente) {
  return new Promise((ok) => {
    execFile(process.execPath, [PROGRAMME[programm], ...argumente], { timeout: 900000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }, (fehler, stdout, stderr) => {
      ok({ code: fehler ? (typeof fehler.code === 'number' ? fehler.code : 1) : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

const letzte = (text) => text.trim().split('\n').pop();
const meldung = (e) => (letzte(e.stderr) || letzte(e.stdout) || 'Befehl fehlgeschlagen').replace(/^Fehler:\s*/, '');

function json(e) {
  try { return JSON.parse(letzte(e.stdout)); } catch { throw boardFehler(`Unerwartete Antwort: ${letzte(e.stdout) || '(leer)'}`, 502); }
}

export function erstelleBoard({ ausfuehren = ausfuehrenEcht, umgebung = 'live' } = {}) {
  const schalter = umgebung === 'test' ? ['--test'] : umgebung === 'lokal' ? ['--lokal'] : [];

  // Welches Board gehört zur Marke? null, wenn keines zugeordnet ist.
  async function fuerMarke(marke) {
    const e = await ausfuehren('projektboard', ['board-fuer-marke', marke, '--json', ...schalter]);
    if (e.code === 2) return null;
    if (e.code !== 0) throw boardFehler(meldung(e), 502);
    return json(e);
  }

  async function liste() {
    const e = await ausfuehren('projektboard', ['board-fuer-marke', '--liste', '--json', ...schalter]);
    if (e.code !== 0) throw boardFehler(meldung(e), 502);
    return json(e).map(({ board, titel }) => ({ board, titel }));
  }

  // Die nächste freie Version im Reiter Content, für den Dialog vor dem Hochladen.
  async function naechste(board) {
    const e = await ausfuehren('projektboard', ['vorschau-naechste', '--kunde', board, '--strang', 'content', ...schalter]);
    if (e.code !== 0) throw boardFehler(meldung(e), 502);
    const slug = letzte(e.stdout);
    const version = Number(/\/v(\d+)$/.exec(slug)?.[1]);
    if (!version) throw boardFehler(`Unerwartete Antwort vom Projektboard: ${slug}`, 502);
    return { slug, version, name: `Content V${version}` };
  }

  // stueck: { datei, vorschaubild (fertige Dateien auf der Platte), titel, dauer („0:42“), format („1280 × 720“) }
  async function hochladen({ board, titel, notiz, intern, freigabe, stueck }) {
    const ordner = await mkdtemp(path.join(os.tmpdir(), 'video-studio-sammlung-'));
    try {
      const datei = `01-${path.basename(stueck.datei)}`;
      const vorschaubild = `01-${path.basename(stueck.vorschaubild)}`;
      await copyFile(stueck.datei, path.join(ordner, datei));
      await copyFile(stueck.vorschaubild, path.join(ordner, vorschaubild));
      await schreibeJson(path.join(ordner, 'sammlung.json'), {
        titel, notiz: notiz || undefined, quelle: 'video-studio',
        stuecke: [{ art: 'video', datei, titel: stueck.titel, vorschaubild, dauer: stueck.dauer, format: stueck.format }],
      });
      const e = await ausfuehren('vorschau', ['sammlung', '--ordner', ordner, '--kunde', board, ...(intern ? ['--intern'] : []), ...schalter]);
      if (e.code !== 0) throw boardFehler(`Hochladen fehlgeschlagen: ${meldung(e)}`, 502);
      const ergebnis = json(e);
      if (!ergebnis.ok) throw boardFehler('Hochladen fehlgeschlagen', 502);

      // Die Freigabe ist ein zweiter Schritt. Scheitert sie, steht die Sammlung trotzdem schon im Board.
      let freigabeMeldung = null;
      if (freigabe && !intern) {
        const f = await ausfuehren('projektboard', ['auswahl', board, '--titel', `${ergebnis.name} freigeben`, '--option', `${ergebnis.name}|${ergebnis.adresse}`, '--strang', 'content', ...schalter]);
        freigabeMeldung = f.code === 0 ? 'Freigabe ist angefragt.' : `Die Sammlung ist im Board, die Freigabe wurde aber nicht angelegt: ${meldung(f)}`;
      }
      return { board, adresse: ergebnis.adresse, name: ergebnis.name, version: ergebnis.version, intern: Boolean(intern), gemeldet: ergebnis.gemeldet !== false, freigabe: freigabeMeldung };
    } finally {
      await rm(ordner, { recursive: true, force: true });
    }
  }

  return { fuerMarke, liste, naechste, hochladen, umgebung };
}
