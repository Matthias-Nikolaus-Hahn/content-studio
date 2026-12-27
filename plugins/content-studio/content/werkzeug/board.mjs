// Anschluss ans Projektboard (docs/projektboard-anschluss.md). Das Studio kennt keine Schlüssel und keine Zugangsdaten:
// Es ruft nur die Befehle des Projektboards und des Skills vorschau auf und liest deren Ausgabe.
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, copyFile, rm } from 'node:fs/promises';
import { StudioFehler, schreibeJson } from './dateien.mjs';

const SKILLS = path.join(os.homedir(), '.claude', 'skills');
const PROGRAMME = {
  projektboard: path.join(SKILLS, 'projektboard', 'scripts', 'projektboard.mjs'),
  vorschau: path.join(SKILLS, 'vorschau', 'scripts', 'vorschau.mjs'),
};

// Führt einen Befehl aus und liefert Exit-Code und Ausgaben, ohne bei Exit ungleich 0 zu werfen.
export function ausfuehrenEcht(programm, argumente) {
  return new Promise((ok) => {
    execFile(process.execPath, [PROGRAMME[programm], ...argumente], { timeout: 180000, maxBuffer: 8 * 1024 * 1024 }, (fehler, stdout, stderr) => {
      ok({ code: fehler ? (typeof fehler.code === 'number' ? fehler.code : 1) : 0, stdout: String(stdout), stderr: String(stderr) });
    });
  });
}

const meldung = (e) => (e.stderr.trim().split('\n').pop() || e.stdout.trim().split('\n').pop() || 'Befehl fehlgeschlagen').replace(/^Fehler:\s*/, '');

// Legt den Ordner an, den der Befehl „sammlung“ des Skills vorschau liest: sammlung.json und daneben die Dateien.
// stuecke: [{ datei, titel, format, art, text, vorschaubild?, folien? }], alle Pfade zeigen auf fertige Ausgaben.
// Ein Karussell ist ein Stück der Art „pdf“ mit „folien“ (ein Bild je Seite, in der Reihenfolge der Seiten): Daraus
// macht der Skill die JPEG-Fassungen, und das Board postet die Folien als Karussell.
export async function schreibeSammlung(ordner, { titel, notiz, stuecke }) {
  await mkdir(ordner, { recursive: true });
  const eintraege = [];
  for (const [i, s] of stuecke.entries()) {
    const nimm = async (datei) => {
      const name = `${String(i + 1).padStart(2, '0')}-${path.basename(datei)}`;
      await copyFile(datei, path.join(ordner, name));
      return name;
    };
    const eintrag = { art: s.art ?? 'bild', datei: await nimm(s.datei), titel: s.titel, format: s.format, text: s.text ?? '' };
    if (s.vorschaubild) eintrag.vorschaubild = await nimm(s.vorschaubild);
    if (s.folien?.length) { eintrag.folien = []; for (const f of s.folien) eintrag.folien.push(await nimm(f)); }
    eintraege.push(eintrag);
  }
  const sammlung = { titel, notiz: notiz || undefined, quelle: 'content-studio', stuecke: eintraege };
  await schreibeJson(path.join(ordner, 'sammlung.json'), sammlung);
  return sammlung;
}

export function erstelleBoard({ ausfuehren = ausfuehrenEcht, umgebung = 'live' } = {}) {
  const schalter = umgebung === 'test' ? ['--test'] : umgebung === 'lokal' ? ['--lokal'] : [];

  // Welches Board gehört zur Marke? null, wenn keines zugeordnet ist.
  async function fuerMarke(marke) {
    const e = await ausfuehren('projektboard', ['board-fuer-marke', marke, '--json', ...schalter]);
    if (e.code === 2) return null;
    if (e.code !== 0) throw new StudioFehler(meldung(e), 502);
    return JSON.parse(e.stdout.trim().split('\n').pop());
  }

  async function liste() {
    const e = await ausfuehren('projektboard', ['board-fuer-marke', '--liste', '--json', ...schalter]);
    if (e.code !== 0) throw new StudioFehler(meldung(e), 502);
    return JSON.parse(e.stdout.trim().split('\n').pop()).map(({ board, titel }) => ({ board, titel }));
  }

  // Die nächste freie Version im Reiter Content, für den Dialog vor dem Hochladen.
  async function naechste(board) {
    const e = await ausfuehren('projektboard', ['vorschau-naechste', '--kunde', board, '--strang', 'content', ...schalter]);
    if (e.code !== 0) throw new StudioFehler(meldung(e), 502);
    const slug = e.stdout.trim().split('\n').pop();
    const version = Number(/\/v(\d+)$/.exec(slug)?.[1]);
    if (!version) throw new StudioFehler(`Unerwartete Antwort vom Projektboard: ${slug}`, 502);
    return { slug, version, name: `Content V${version}` };
  }

  // stuecke: [{ datei (fertige Ausgabe auf der Platte), titel, format, art }]
  async function hochladen({ board, titel, notiz, intern, freigabe, stuecke }) {
    if (!stuecke.length) throw new StudioFehler('Kein Stück gewählt');
    const ordner = await mkdtemp(path.join(os.tmpdir(), 'content-studio-sammlung-'));
    try {
      await schreibeSammlung(ordner, { titel, notiz, stuecke });
      const e = await ausfuehren('vorschau', ['sammlung', '--ordner', ordner, '--kunde', board, ...(intern ? ['--intern'] : []), ...schalter]);
      if (e.code !== 0) throw new StudioFehler(`Hochladen fehlgeschlagen: ${meldung(e)}`, 502);
      const ergebnis = JSON.parse(e.stdout.trim().split('\n').pop());
      if (!ergebnis.ok) throw new StudioFehler('Hochladen fehlgeschlagen', 502);

      // Die Freigabe ist ein zweiter Schritt. Scheitert sie, steht die Sammlung trotzdem schon im Board.
      let freigabeMeldung = null;
      if (freigabe && !intern) {
        const f = await ausfuehren('projektboard', ['auswahl', board, '--titel', `${ergebnis.name} freigeben`, '--option', `${ergebnis.name}|${ergebnis.adresse}`, '--strang', 'content', ...schalter]);
        freigabeMeldung = f.code === 0 ? 'Freigabe ist angefragt.' : `Die Sammlung ist im Board, die Freigabe wurde aber nicht angelegt: ${meldung(f)}`;
      }
      return { ok: true, board, adresse: ergebnis.adresse, name: ergebnis.name, version: ergebnis.version, intern: Boolean(intern), gemeldet: ergebnis.gemeldet !== false,
        // Ob die Stücke einzeln im Redaktionsplan stehen. Nur dann lassen sie sich dort in den Plan übernehmen und posten.
        stueckeGemeldet: ergebnis.stuecke_gemeldet !== false, freigabe: freigabeMeldung };
    } finally {
      await rm(ordner, { recursive: true, force: true });
    }
  }

  // Baut die Sammlung nur auf der Platte, ohne Board und ohne Upload: sammlung.json mit den Dateien in `ziel`, die
  // fertige Seite samt JPEG-Fassungen (-ig.jpg) und stuecke.json in `ziel/seite`. Zum Ansehen und Prüfen vor dem Hochladen.
  async function probe({ ziel, titel, notiz, stuecke }) {
    if (!stuecke.length) throw new StudioFehler('Kein Stück gewählt');
    await rm(ziel, { recursive: true, force: true });
    const sammlung = await schreibeSammlung(ziel, { titel, notiz, stuecke });
    const seite = path.join(ziel, 'seite');
    const e = await ausfuehren('vorschau', ['sammlung', '--ordner', ziel, '--trocken', '--ziel', seite]);
    if (e.code !== 0) throw new StudioFehler(`Sammlung nicht gebaut: ${meldung(e)}`, 502);
    return { ok: true, ordner: ziel, seite, sammlung, hinweise: e.stderr.split('\n').filter((z) => z.startsWith('Hinweis:')).map((z) => z.replace(/^Hinweis:\s*/, '')) };
  }

  return { fuerMarke, liste, naechste, hochladen, probe, umgebung };
}
