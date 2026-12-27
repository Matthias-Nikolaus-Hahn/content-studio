import path from 'node:path';
import { rename } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { ffmpegFilter, laufen } from '../lib/programme.mjs';
import { existiert, schreibeJson } from '../lib/dateien.mjs';
import { platzPruefen } from '../lib/platz.mjs';
import { pcmVonFfmpeg } from '../lib/wav.mjs';
import { proxyArgumente, pruefeHdrWeg, sdrKopieArgumente, tonArgumente, wellenformAusPcm } from '../lib/proxy.mjs';
import { mausEinbrennen } from './maus.mjs';
import { leseProjekt, phaseNachVorbereitung, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';

function teilName(ziel) {
  const endung = path.extname(ziel);
  return `${ziel.slice(0, -endung.length)}.teil${endung}`;
}

export async function ausfuehren({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs proxy --projekt <ordner> [--neu]' });
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  const videoSpuren = projekt.spuren.filter((s) => s.video);
  const haupt = projekt.spuren.find((s) => s.name === projekt.hauptton);

  if (!optionen.trotzdem) {
    const bedarf = videoSpuren.reduce((summe, s) => summe + (s.dauer * 5e6) / 8, 0) + projekt.dauer * 16e3;
    await platzPruefen(ordner, bedarf, 'die Proxys');
  }

  const erstellt = [];
  const uebersprungen = [];
  // HDR (iPhone): erst eine SDR-Kopie in voller Auflösung, der Proxy entsteht daraus.
  const weg = pruefeHdrWeg(videoSpuren, videoSpuren.some((s) => s.video.hdr) ? await ffmpegFilter(einst) : new Set());
  for (const s of videoSpuren.filter((x) => x.video.hdr)) {
    s.sdr = `quelle/${s.name}-sdr.mp4`;
    const ziel = projektPfad(ordner, s.sdr);
    if (!optionen.neu && await existiert(ziel)) { uebersprungen.push(s.sdr); continue; }
    const teil = teilName(ziel);
    await laufen(einst.ffmpeg, sdrKopieArgumente(projektPfad(ordner, s.datei), teil, weg));
    await rename(teil, ziel);
    erstellt.push(s.sdr);
  }
  // Screen Studio: Mauszeiger in eine Kopie der Bildschirmspur zeichnen, der Proxy entsteht daraus.
  const maus = await mausEinbrennen(ordner, projekt, einst, { neu: Boolean(optionen.neu) });
  if (maus) (maus.erstellt ? erstellt : uebersprungen).push(maus.datei);
  const auftraege = [
    ...videoSpuren.map((s) => ({
      relativ: `proxy/${s.name}.mp4`,
      args: (z) => proxyArgumente(projektPfad(ordner, s.maus ?? s.sdr ?? s.datei), z, s.sdr ? { ...s.video, hdr: false } : s.video, weg ?? 'zscale'),
    })),
    { relativ: 'proxy/ton.m4a', args: (z) => tonArgumente(projektPfad(ordner, haupt.datei), z) },
  ];
  for (const a of auftraege) {
    const ziel = projektPfad(ordner, a.relativ);
    if (!optionen.neu && await existiert(ziel)) {
      uebersprungen.push(a.relativ);
      continue;
    }
    const teil = teilName(ziel);
    await laufen(einst.ffmpeg, a.args(teil));
    await rename(teil, ziel);
    erstellt.push(a.relativ);
  }

  const welleRelativ = 'proxy/wellenform.json';
  const welleZiel = projektPfad(ordner, welleRelativ);
  if (!optionen.neu && await existiert(welleZiel)) {
    uebersprungen.push(welleRelativ);
  } else {
    const samples = await pcmVonFfmpeg(einst, projektPfad(ordner, haupt.datei), { abtastrate: 8000 });
    await schreibeJson(welleZiel, {
      version: 1, rate: 100, spur: haupt.name, versatz: haupt.versatz, dauer: haupt.dauer,
      spitzen: wellenformAusPcm(samples, 8000, 100),
    });
    erstellt.push(welleRelativ);
  }

  const aktuell = await leseProjekt(ordner);
  for (const s of aktuell.spuren) {
    const mitKopie = videoSpuren.find((v) => v.name === s.name && v.sdr);
    if (mitKopie) s.sdr = mitKopie.sdr;
  }
  aktuell.proxy = {
    videos: Object.fromEntries(videoSpuren.map((s) => [s.name, `proxy/${s.name}.mp4`])),
    ton: 'proxy/ton.m4a',
    wellenform: welleRelativ,
    erstellt: new Date().toISOString(),
  };
  await schreibeProjekt(ordner, aktuell);
  return { erstellt, uebersprungen, phase: await phaseNachVorbereitung(ordner) };
}
