import path from 'node:path';
import net from 'node:net';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { ffmpegHauptversion, filterNamen, laufen } from '../lib/programme.mjs';
import { hdrWeg } from '../lib/proxy.mjs';
import { existiert } from '../lib/dateien.mjs';
import { HYPERFRAMES, hyperframesChrome } from '../lib/hyperframes.mjs';
import { freierPlatz, gb } from '../lib/platz.mjs';
import {
  KUNDENFASSUNG, STUDIO_ORDNER, markenQuellen, datenOrdner, umgebungOrdner, einstellungsPfad, einstellungenVorhanden, speichereEinstellungen, standardEinstellungen,
  merkeStudioOrdner,
} from '../lib/einstellungen.mjs';

const BS = process.platform === 'win32' ? 'win32' : 'darwin';
const PORT = 4490;

export const HINWEISE = {
  node: { darwin: 'brew install node', win32: 'winget install OpenJS.NodeJS.LTS' },
  ffmpeg: { darwin: 'brew install ffmpeg', win32: 'winget install Gyan.FFmpeg' },
  whisper: {
    darwin: 'brew install whisper-cpp',
    win32: 'whisper.cpp-Release von github.com/ggml-org/whisper.cpp/releases entpacken (bei Nvidia die cuBLAS-Variante) und den Pfad zu whisper-cli.exe in einstellungen.json unter whisper.programm eintragen',
  },
  modell: 'Herunterladen: https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo.bin, Ziel siehe wert',
  vad: 'Herunterladen: https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin, Ziel siehe wert',
  uv: { darwin: 'brew install uv', win32: 'winget install astral-sh.uv' },
  python: KUNDENFASSUNG
    ? `uv venv --python 3.12 "${path.join(umgebungOrdner(), '.venv')}", danach uv pip install --python <python aus wert> -r "${path.join(STUDIO_ORDNER, 'werkzeug', 'video-use', 'requirements-studio.txt')}"`
    : 'Im Studio-Ordner: uv venv --python 3.12 werkzeug/video-use/.venv, danach uv pip install --python <python aus wert> -r werkzeug/video-use/requirements-studio.txt',
  hyperframes: KUNDENFASSUNG ? `npm install --prefix "${umgebungOrdner()}" hyperframes@0.9.64` : 'Im Studio-Ordner: npm install',
};

const hinweis = (schluessel) => (typeof HINWEISE[schluessel] === 'string' ? HINWEISE[schluessel] : HINWEISE[schluessel][BS]);

export function portFrei(port, host = '127.0.0.1') {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => server.close(() => resolve(true)));
    server.listen(port, host);
  });
}

export function fehlendePflicht(pruefungen) {
  return pruefungen.filter((p) => p.pflicht && !p.ok).map((p) => p.name);
}

// nurFehlen: Das Programm gilt als vorhanden, sobald es startet, auch wenn es mit einem
// Fehlercode endet. Nötig für whisper-cli, dessen Hilfeaufruf je nach Version Code 1 liefert.
async function programmPruefen(name, programm, args, schluessel, { pflicht = true, nurFehlen = false } = {}) {
  try {
    const { stdout, stderr } = await laufen(programm, args);
    const ersteZeile = `${stdout}${stderr}`.split(/\r?\n/).find(Boolean) ?? '';
    return { name, ok: true, pflicht, wert: ersteZeile.slice(0, 120) };
  } catch (f) {
    if (nurFehlen && f.art !== 'fehlt') return { name, ok: true, pflicht, wert: programm };
    return { name, ok: false, pflicht, wert: programm, hinweis: f.art === 'fehlt' ? hinweis(schluessel) : f.message };
  }
}

async function dateiPruefen(name, datei, schluessel) {
  const ok = await existiert(datei);
  return { name, ok, pflicht: true, wert: datei, ...(ok ? {} : { hinweis: hinweis(schluessel) }) };
}

const faehigkeit = (name, ok, pflicht, text) => ({ name, ok, pflicht, ...(ok ? {} : { hinweis: text }) });

async function ffmpegFaehigkeiten(einst) {
  try {
    const [{ stdout: encoder }, { stdout: filter }, { stdout: version }] = await Promise.all([
      laufen(einst.ffmpeg, ['-hide_banner', '-encoders']),
      laufen(einst.ffmpeg, ['-hide_banner', '-filters']),
      laufen(einst.ffmpeg, ['-hide_banner', '-version']),
    ]);
    const haupt = ffmpegHauptversion(version);
    return [
      faehigkeit('libx264', /\blibx264\b/.test(encoder), true, 'ffmpeg mit libx264 installieren (Homebrew- und Gyan-Builds haben es)'),
      faehigkeit('ffmpeg 7 oder neuer', haupt === null || haupt >= 7, true,
        'Arbeitsvideo und Endfassung brauchen -/filter_complex aus ffmpeg 7: brew upgrade ffmpeg oder winget upgrade Gyan.FFmpeg'),
      faehigkeit('HDR (zscale oder VideoToolbox)', hdrWeg({ filter: filterNamen(filter) }) !== null, false,
        'Nur für HDR-Aufnahmen (iPhone) nötig: ffmpeg mit libzimg (Windows: gyan.dev; Mac: VideoToolbox ist im Homebrew-ffmpeg)'),
    ];
  } catch {
    return [{ name: 'libx264', ok: false, pflicht: true, hinweis: 'ffmpeg fehlt' }];
  }
}

async function pythonPruefen(einst) {
  if (!(await existiert(einst.python))) {
    return { name: 'python', ok: false, pflicht: true, wert: einst.python, hinweis: hinweis('python') };
  }
  try {
    await laufen(einst.python, ['-c', 'import librosa, numpy, PIL, matplotlib, requests']);
    return { name: 'python', ok: true, pflicht: true, wert: einst.python };
  } catch (f) {
    return { name: 'python', ok: false, pflicht: true, wert: einst.python, hinweis: `${hinweis('python')} (${f.message.slice(0, 200)})` };
  }
}

async function hyperframesPruefen() {
  const datei = path.join(umgebungOrdner(), 'node_modules', 'hyperframes', 'package.json');
  try {
    const { version } = JSON.parse(await readFile(datei, 'utf8'));
    const ok = version === '0.9.64';
    return { name: 'hyperframes', ok, pflicht: true, wert: version, ...(ok ? {} : { hinweis: `Version muss 0.9.64 sein: ${hinweis('hyperframes')}` }) };
  } catch {
    return { name: 'hyperframes', ok: false, pflicht: true, hinweis: hinweis('hyperframes') };
  }
}

// Ohne Chrome keine Einblendungen und Untertitel.
async function chromePruefen() {
  const pfad = await hyperframesChrome();
  return { name: 'chrome', ok: pfad !== null, pflicht: true, wert: pfad, ...(pfad ? {} : { hinweis: `Nach der Installation von HyperFrames: node "${HYPERFRAMES}" browser ensure` }) };
}

async function gpuErkennen() {
  if (process.platform === 'darwin') return 'metal';
  try {
    await laufen('nvidia-smi', ['-L']);
    return 'cuda';
  } catch {
    return 'keine';
  }
}

async function ablagePruefen(einst) {
  try {
    await mkdir(einst.ablage, { recursive: true });
    const frei = await freierPlatz(einst.ablage);
    const genug = frei > 20 * 1024 ** 3;
    return {
      name: 'ablage', ok: true, pflicht: true, wert: `${einst.ablage} (frei ${gb(frei)})`,
      ...(genug ? {} : { hinweis: 'Weniger als 20 GB frei: nur kurze Projekte hier, sonst Ablage auf eine größere Platte legen' }),
    };
  } catch (f) {
    return { name: 'ablage', ok: false, pflicht: true, wert: einst.ablage, hinweis: `Ablage nicht anlegbar: ${f.message}` };
  }
}

async function portPruefen() {
  const frei = await portFrei(PORT);
  return {
    name: 'port', ok: true, pflicht: false, wert: frei ? `${PORT} frei` : `${PORT} belegt`,
    ...(frei ? {} : { hinweis: 'Port 4490 ist belegt. Läuft dort das Studio, ist das in Ordnung; sonst den anderen Dienst beenden (zum Beispiel hyperframes preview aus .claude/launch.json).' }),
  };
}

// Kundenfassung: Ordner für Eigenes anlegen und die mitgelieferten Sounds und Looks einmal hineinlegen.
// Vorhandene Dateien bleiben unangetastet, auch bei einem Update.
export async function eigenesAnlegen(ziel = datenOrdner(), quelle = STUDIO_ORDNER) {
  for (const o of ['marken', 'regeln', 'looks', 'audio/sounds', 'audio/musik']) await mkdir(path.join(ziel, ...o.split('/')), { recursive: true });
  for (const o of ['looks', 'audio']) {
    if (await existiert(path.join(quelle, o))) await cp(path.join(quelle, o), path.join(ziel, o), { recursive: true, force: false, errorOnExist: false });
  }
}

export async function ausfuehren({ einstellungen: einst }) {
  let angelegt = false;
  if (!(await einstellungenVorhanden())) {
    await speichereEinstellungen({ ...standardEinstellungen(), gpu: await gpuErkennen() });
    angelegt = true;
  }
  // Das Plugin kennt seinen Ordner selbst; sein Pfad wechselt mit jeder Version.
  if (KUNDENFASSUNG) {
    await mkdir(umgebungOrdner(), { recursive: true });
    await eigenesAnlegen();
  } else await merkeStudioOrdner();
  const quellen = await markenQuellen();
  await mkdir(quellen, { recursive: true });
  const nodeHaupt = Number(process.versions.node.split('.')[0]);
  const pruefungen = [
    { name: 'node', ok: nodeHaupt >= 22, pflicht: true, wert: process.versions.node, ...(nodeHaupt >= 22 ? {} : { hinweis: hinweis('node') }) },
    await programmPruefen('ffmpeg', einst.ffmpeg, ['-hide_banner', '-version'], 'ffmpeg'),
    ...(await ffmpegFaehigkeiten(einst)),
    await programmPruefen('ffprobe', einst.ffprobe, ['-hide_banner', '-version'], 'ffmpeg'),
    await programmPruefen('whisper', einst.whisper.programm, [...(einst.whisper.vorArgumente ?? []), '--help'], 'whisper', { nurFehlen: true }),
    await dateiPruefen('whisper-modell', einst.whisper.modell, 'modell'),
    await dateiPruefen('vad-modell', einst.whisper.vad, 'vad'),
    await programmPruefen('uv', 'uv', ['--version'], 'uv', { pflicht: false }),
    await pythonPruefen(einst),
    await dateiPruefen('video-use', path.join(STUDIO_ORDNER, 'werkzeug', 'video-use', 'helpers', 'pack_transcripts.py'), 'python'),
    await hyperframesPruefen(),
    await chromePruefen(),
    { name: 'gpu', ok: true, pflicht: false, wert: einst.gpu },
    await ablagePruefen(einst),
    await portPruefen(),
  ];
  const fehlend = fehlendePflicht(pruefungen);
  return { ok: fehlend.length === 0, system: process.platform, einstellungen: einstellungsPfad(), angelegt, pruefungen, fehlend, ordner: { studio: STUDIO_ORDNER, eigenes: datenOrdner(), umgebung: umgebungOrdner(), markenQuellen: quellen } };
}
