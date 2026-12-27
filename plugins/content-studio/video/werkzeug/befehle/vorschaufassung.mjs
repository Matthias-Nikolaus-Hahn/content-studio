// Kleine Fassung des fertigen Videos fürs Projektboard (Content Studio, docs/projektboard-anschluss.md, Abschnitt 8).
// Das Original bleibt lokal; hoch geht nur diese Datei mit ihrem Vorschaubild.
import path from 'node:path';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { existiert } from '../lib/dateien.mjs';
import { laufen, medienInfo } from '../lib/programme.mjs';
import { kurzname, leseProjekt, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';
import { runden3 } from '../lib/zeit.mjs';

export const KURZE_SEITE = 720;
export const HINWEIS_AB_BYTES = 60 * 1024 * 1024;

// 42.4 → „0:42“, 3725 → „1:02:05“
export function dauerText(sekunden) {
  const s = Math.max(0, Math.round(Number(sekunden) || 0));
  const [h, m, r] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  const zwei = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${zwei(m)}:${zwei(r)}` : `${m}:${zwei(r)}`;
}

// Querformat: höchstens 720 Pixel hoch. Hochformat: höchstens 720 breit (720 × 1280), sonst wäre ein Reel nur 405 Pixel breit.
// Nie größer als das Original, Breite und Höhe immer gerade.
export function skalierFilter({ hochformat }) {
  return hochformat ? `scale='min(${KURZE_SEITE},iw)':-2` : `scale=-2:'min(${KURZE_SEITE},ih)'`;
}

export function vorschaufassungArgumente({ quelle, ziel, hochformat }) {
  return [
    '-v', 'error', '-y', '-i', quelle, '-vf', skalierFilter({ hochformat }),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-movflags', '+faststart', '-f', 'mp4', ziel,
  ];
}

export function vorschaubildArgumente({ quelle, ziel, zeit }) {
  return ['-v', 'error', '-y', '-ss', String(zeit), '-i', quelle, '-frames:v', '1', '-q:v', '3', '-update', '1', ziel];
}

function fertigesVideo(projekt) {
  if (!projekt.endfassung?.datei) {
    throw new WerkzeugFehler('Noch kein fertiges Video: Die Vorschaufassung entsteht aus der Endfassung', {
      hinweis: 'Erst im Studio abnehmen und rendern (node werkzeug/cli.mjs rendern --projekt <ordner>), für einen Zwischenstand mit --trotzdem',
    });
  }
  return projekt.endfassung.datei;
}

// Liegt schon eine Vorschaufassung genau dieser Endfassung im Projekt?
export async function vorschaufassungAktuell(ordner, projekt) {
  const v = projekt.vorschaufassung;
  if (!v || !projekt.endfassung || v.endfassung !== projekt.endfassung.erstellt) return false;
  return (await existiert(projektPfad(ordner, v.datei))) && (await existiert(projektPfad(ordner, v.vorschaubild)));
}

export async function vorschaufassungRechnen(ordner, einst) {
  const projekt = await leseProjekt(ordner);
  const quelle = projektPfad(ordner, fertigesVideo(projekt));
  if (!(await existiert(quelle))) {
    throw new WerkzeugFehler(`Das fertige Video fehlt auf der Platte: ${projekt.endfassung.datei}`, { hinweis: 'Neu rendern: node werkzeug/cli.mjs rendern --projekt <ordner>' });
  }
  const original = await medienInfo(einst, quelle);
  if (!original.video) throw new WerkzeugFehler(`Kein Videobild in ${projekt.endfassung.datei}`);

  const name = kurzname(projekt.name);
  const datei = `export/vorschau/${name}-720.mp4`;
  const vorschaubild = `export/vorschau/${name}-720.jpg`;
  const ziel = projektPfad(ordner, datei);
  const teil = projektPfad(ordner, `export/vorschau/${name}-720.teil.mp4`);
  await mkdir(path.dirname(ziel), { recursive: true });
  const t0 = Date.now();
  try {
    // Erst unter anderem Namen rechnen: Eine halbe Datei gilt nie als fertige Vorschaufassung.
    await laufen(einst.ffmpeg, vorschaufassungArgumente({ quelle, ziel: teil, hochformat: original.video.hochformat }));
    await rename(teil, ziel);
  } finally {
    await rm(teil, { force: true });
  }
  const info = await medienInfo(einst, ziel);
  // Nicht das erste Bild: Videos beginnen oft schwarz oder mit einer Blende.
  await laufen(einst.ffmpeg, vorschaubildArgumente({ quelle: ziel, ziel: projektPfad(ordner, vorschaubild), zeit: runden3(Math.min(1, info.dauer / 2)) }));

  const bytes = (await stat(ziel)).size;
  const eintrag = {
    datei, vorschaubild, dauer: info.dauer, dauerText: dauerText(info.dauer), breite: info.video.breite, hoehe: info.video.hoehe,
    bytes, endfassung: projekt.endfassung.erstellt ?? null, erstellt: new Date().toISOString(),
  };
  const aktuell = await leseProjekt(ordner);
  aktuell.vorschaufassung = eintrag;
  await schreibeProjekt(ordner, aktuell);
  return { ...eintrag, sekunden: runden3((Date.now() - t0) / 1000) };
}

export function mitHinweis(v) {
  const mb = Math.round((v.bytes / 1024 / 1024) * 10) / 10;
  const hinweis = v.bytes > HINWEIS_AB_BYTES
    ? `Die Vorschaufassung hat ${String(mb).replace('.', ',')} MB und liegt über 60 MB. Hochladen geht trotzdem, dauert aber und lädt beim Kunden langsamer.`
    : undefined;
  return { datei: v.datei, vorschaubild: v.vorschaubild, dauer: v.dauer, dauerText: v.dauerText, aufloesung: `${v.breite}x${v.hoehe}`, bytes: v.bytes, mb, hinweis };
}

// Für das Hochladen: nur rechnen, wenn es zur aktuellen Endfassung noch keine Vorschaufassung gibt.
export async function vorschaufassungSichern(ordner, einst) {
  const projekt = await leseProjekt(ordner);
  fertigesVideo(projekt);
  if (await vorschaufassungAktuell(ordner, projekt)) return { ...projekt.vorschaufassung, neu: false };
  return { ...(await vorschaufassungRechnen(ordner, einst)), neu: true };
}

export async function ausfuehren({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) {
    throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs vorschaufassung --projekt <ordner>' });
  }
  const ordner = path.resolve(optionen.projekt);
  const v = await vorschaufassungRechnen(ordner, einst);
  return { ...mitHinweis(v), sekunden: v.sekunden };
}
