// Einblendungen hinter dem Sprecher (Ebene „hinter“): Der Sprecher wird per Personenmaske aus Apple Vision
// freigestellt und über die Einblendung gelegt. Gilt für jede Einblendung, Baustein oder frei gebaut.
// Je Einblendung entstehen aus dem Arbeitsvideo (animation/assets/schnitt.mp4), nur für ihren Zeitraum:
//   animation/assets/maske-<id>.mp4      Graustufenmaske, für die Endfassung (dort hochskaliert)
//   animation/assets/sprecher-<id>.webm  Sprecher mit Alphakanal (VP9), für die Vorschau im Studio
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdir, rm, stat } from 'node:fs/promises';
import { WerkzeugFehler } from './ausgabe.mjs';
import { KUNDENFASSUNG, ladeEinstellungen, umgebungOrdner } from './einstellungen.mjs';
import { laufen } from './programme.mjs';
import { projektPfad } from './projekt.mjs';

export const EBENEN = ['vorne', 'hinter'];
const ORDNER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'sprecher');
const QUELLE = path.join(ORDNER, 'maske.swift');
const PROGRAMM = KUNDENFASSUNG ? path.join(umgebungOrdner(), 'bin', 'maske') : path.join(ORDNER, '.bin', 'maske');
const MASKE = { breite: 640, hoehe: 360 };      // reicht für eine weiche Kante, hochskaliert in der Endfassung
const VORSCHAU = { breite: 1280, hoehe: 720 };
const WEICH = 'gblur=sigma=1.5';

export const maskeDatei = (e) => `assets/maske-${e.id}.mp4`;
export const sprecherDatei = (e) => `assets/sprecher-${e.id}.webm`;

export function pruefeEbene(ebene) {
  if (ebene === undefined || ebene === null) return 'vorne';
  if (!EBENEN.includes(ebene)) throw new WerkzeugFehler(`Ebene ${ebene} gibt es nicht`, { code: 2, hinweis: '--ebene vorne oder --ebene hinter' });
  return ebene;
}

// Stimmt der Stand der Maske noch mit Zeitraum und Arbeitsvideo überein?
export const maskeAktuell = (e, info) => Boolean(e.maske
  && e.maske.start === e.start && e.maske.dauer === e.dauer && e.maske.schnitt === (info?.erstellt ?? null));

const mtime = (p) => stat(p).then((s) => s.mtimeMs, () => null);

async function programm() {
  if (process.platform !== 'darwin') {
    throw new WerkzeugFehler('Ebene „hinter“ braucht macOS (Personenmaske aus Apple Vision)', { code: 2, hinweis: 'Unter Windows die Einblendung mit --ebene vorne anlegen' });
  }
  const fertig = await mtime(PROGRAMM);
  if (fertig === null || fertig < (await mtime(QUELLE))) {
    await mkdir(path.dirname(PROGRAMM), { recursive: true });
    await laufen('swiftc', ['-O', QUELLE, '-o', PROGRAMM]).catch((f) => {
      throw new WerkzeugFehler(`Maskenwerkzeug ließ sich nicht übersetzen: ${f.message}`, { hinweis: 'xcode-select --install installiert swiftc' });
    });
  }
  return PROGRAMM;
}

// ffmpeg (Bilder) → maske (Vision) → ffmpeg (Maskenvideo), ohne Shell, damit Pfade mit Leerzeichen gehen.
// e: Zeitraum { start, dauer } oder null für die ganze Datei; groesse: Auflösung der Maske.
function kette(ffmpeg, maske, schnitt, e, ziel, { breite: w, hoehe: h } = MASKE) {
  const glied = (prog, args) => spawn(prog, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
  const zeit = e ? ['-ss', String(e.start), '-t', String(e.dauer)] : [];
  const lesen = glied(ffmpeg, ['-v', 'error', ...zeit, '-i', schnitt,
    '-vf', `fps=30,scale=${w}:${h},format=rgba`, '-f', 'rawvideo', '-']);
  const vision = glied(maske, [String(w), String(h)]);
  const schreiben = glied(ffmpeg, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${w}x${h}`, '-r', '30', '-i', '-',
    '-vf', WEICH, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', ziel]);
  lesen.stdout.pipe(vision.stdin);
  vision.stdout.pipe(schreiben.stdin);
  lesen.stdin.end();
  const fehler = [];
  const warte = (p, name) => new Promise((ok) => {
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (f) => { fehler.push(`${name}: ${f.message}`); ok(); });
    p.on('close', (code) => { if (code) fehler.push(`${name} (Code ${code}): ${err.trim().split('\n').slice(-5).join(' ')}`); ok(); });
  });
  return Promise.all([warte(lesen, 'ffmpeg lesen'), warte(vision, 'maske'), warte(schreiben, 'ffmpeg schreiben')]).then(() => {
    if (fehler.length) throw new WerkzeugFehler(`Personenmaske fehlgeschlagen: ${fehler.join('; ')}`);
  });
}

// Baut Maske und Vorschau-Ebene neu und gibt den Stand für einblendungen.json zurück.
export async function sprecherFreistellen(ordner, e, info) {
  const einst = await ladeEinstellungen().catch(() => ({ ffmpeg: 'ffmpeg' }));
  const ffmpeg = einst.ffmpeg ?? 'ffmpeg';
  const schnitt = projektPfad(ordner, 'animation/assets/schnitt.mp4');
  const maske = projektPfad(ordner, `animation/${maskeDatei(e)}`);
  const sprecher = projektPfad(ordner, `animation/${sprecherDatei(e)}`);
  await mkdir(path.dirname(maske), { recursive: true });
  await kette(ffmpeg, await programm(), schnitt, e, maske);
  const { breite: w, hoehe: h } = VORSCHAU;
  await laufen(ffmpeg, ['-v', 'error', '-y', '-ss', String(e.start), '-t', String(e.dauer), '-i', schnitt, '-i', maske,
    '-filter_complex', `[0:v]scale=${w}:${h},format=yuva420p[v];[1:v]scale=${w}:${h},format=gray[m];[v][m]alphamerge,format=yuva420p[a]`,
    '-map', '[a]', '-an', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '32', '-deadline', 'realtime', '-cpu-used', '8',
    '-auto-alt-ref', '0', sprecher]);
  return { start: e.start, dauer: e.dauer, schnitt: info?.erstellt ?? null };
}

export async function freistellungEntfernen(ordner, e) {
  await Promise.all([maskeDatei(e), sprecherDatei(e)].map((d) => rm(projektPfad(ordner, `animation/${d}`), { force: true })));
}

// Personenmaske für eine ganze Videospur (Green Screen, Stil reel-vordergrund mit reel.freistellen "person"):
// proxy/<spur>-maske.mp4, gleiche Zeitachse wie der Proxy der Spur (30 Bilder je Sekunde), damit der Graph sie
// genau wie die Spur schneiden kann. Wird nur neu gerechnet, wenn der Proxy neuer ist.
export const spurMaskeDatei = (spur) => `proxy/${spur}-maske.mp4`;
const SPUR_MASKE_BREITE = 768;

export async function spurMaske(ordner, projekt, spur = 'kamera', { neu = false } = {}) {
  const proxy = projekt.proxy?.videos?.[spur];
  if (!proxy) throw new WerkzeugFehler(`Spur ${spur} hat keinen Proxy`, { hinweis: `node werkzeug/cli.mjs proxy --projekt "${ordner}"` });
  const quelle = projektPfad(ordner, proxy);
  const relativ = spurMaskeDatei(spur);
  const ziel = projektPfad(ordner, relativ);
  const [alt, stand] = [await mtime(ziel), await mtime(quelle)];
  if (!neu && alt !== null && stand !== null && alt >= stand) return { datei: relativ, neu: false };
  const v = (projekt.spuren ?? []).find((s) => s.name === spur)?.video ?? { breite: 16, hoehe: 9 };
  const groesse = { breite: SPUR_MASKE_BREITE, hoehe: 2 * Math.round((SPUR_MASKE_BREITE * v.hoehe) / v.breite / 2) };
  const einst = await ladeEinstellungen().catch(() => ({ ffmpeg: 'ffmpeg' }));
  await mkdir(path.dirname(ziel), { recursive: true });
  const t0 = Date.now();
  await kette(einst.ffmpeg ?? 'ffmpeg', await programm(), quelle, null, ziel, groesse);
  return { datei: relativ, neu: true, sekunden: Math.round((Date.now() - t0) / 100) / 10 };
}

// Masken, die der Graph eines Stils braucht ({ kamera: 'proxy/kamera-maske.mp4' } oder {}).
export async function stilMasken(ordner, projekt, stil) {
  if (stil?.reel?.freistellen !== 'person' || projekt.format !== '9:16') return {};
  return { kamera: (await spurMaske(ordner, projekt, 'kamera')).datei };
}
