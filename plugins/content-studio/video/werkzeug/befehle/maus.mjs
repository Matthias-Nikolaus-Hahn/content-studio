// maus: Mauszeiger aus dem Screen-Studio-Paket in eine Kopie der Bildschirmspur zeichnen (quelle/bildschirm-maus.mp4).
// Proxy und Endfassung lesen danach diese Kopie. Fehlen die Daten im Projekt (älterer Import), holt der Befehl sie
// aus dem Paket nach, solange es noch am alten Ort liegt.
import path from 'node:path';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { existiert, leseJson } from '../lib/dateien.mjs';
import { screenStudioLesen, zusatzKopieren } from '../lib/import/screenstudio.mjs';
import {
  MAUS_DATEIEN, leseAufnahme, mausBahn, zeigerArgumente, zeigerBefehle, zeigerGraph, zeigerListe,
} from '../lib/maus.mjs';
import { laufen } from '../lib/programme.mjs';
import { leseProjekt, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';
import { proxyArgumente } from '../lib/proxy.mjs';

export const MAUS_SPUR = 'quelle/bildschirm-maus.mp4';

async function nachladen(ordner, projekt) {
  if (await existiert(projektPfad(ordner, MAUS_DATEIEN.bahn))) return false;
  const paket = projekt.quelle?.art === 'screenstudio' ? projekt.quelle.pfad : null;
  if (!paket || !(await existiert(paket))) {
    throw new WerkzeugFehler('Keine Mausdaten im Projekt und das Screen-Studio-Paket ist nicht mehr da', {
      hinweis: 'Mauszeiger und Zooms gibt es nur bei Screen-Studio-Paketen; das Paket an den alten Ort legen oder neu importieren',
    });
  }
  const { zusatz } = await screenStudioLesen(paket);
  await zusatzKopieren(zusatz, ordner);
  projekt.zusatz = [...new Set([...(projekt.zusatz ?? []), ...zusatz.map((z) => `quelle/${z.nach}`)])];
  return true;
}

// Zeichnet den Zeiger ein und trägt die Kopie an der Bildschirmspur ein. Gibt null zurück, wenn es nichts zu tun gibt.
export async function mausEinbrennen(ordner, projekt, einst, { neu = false } = {}) {
  const spur = projekt.spuren.find((s) => s.name === 'bildschirm');
  if (!spur?.video || !(await existiert(projektPfad(ordner, MAUS_DATEIEN.bahn)))) return null;
  const a = await leseAufnahme(ordner);
  if (!a || a.zeiger.versteckt) return null;
  const ziel = projektPfad(ordner, MAUS_SPUR);
  if (!neu && spur.maus && await existiert(ziel)) return { datei: MAUS_SPUR, erstellt: false };
  const bahn = mausBahn(await leseJson(projektPfad(ordner, MAUS_DATEIEN.bahn)), a);
  const zeiger = [];
  for (const z of zeigerListe(await leseJson(projektPfad(ordner, MAUS_DATEIEN.zeiger)), new Set([...bahn.map((p) => p.id), 'arrow']),
    { pixelBreite: spur.video.breite, a })) {
    if (await existiert(projektPfad(ordner, `${MAUS_DATEIEN.bilder}/${z.id}.png`))) zeiger.push(z);
  }
  if (!bahn.length || !zeiger.length) return null;
  const render = projektPfad(ordner, 'render');
  await mkdir(render, { recursive: true });
  const befehlDatei = path.join(render, 'maus-befehle.txt');
  const graphDatei = path.join(render, 'maus-graph.txt');
  await writeFile(befehlDatei, zeigerBefehle(bahn, zeiger, { breite: spur.video.breite, hoehe: spur.video.hoehe, dauer: spur.dauer }), 'utf8');
  await writeFile(graphDatei, zeigerGraph(zeiger, befehlDatei), 'utf8');
  const teil = ziel.replace(/\.mp4$/, '.teil.mp4');
  await laufen(einst.ffmpeg, zeigerArgumente({
    quelle: projektPfad(ordner, spur.sdr ?? spur.datei),
    bilder: zeiger.map((z) => projektPfad(ordner, `${MAUS_DATEIEN.bilder}/${z.id}.png`)),
    graphDatei, ziel: teil,
  }));
  await rename(teil, ziel);
  spur.maus = MAUS_SPUR;
  return { datei: MAUS_SPUR, erstellt: true, zeiger: zeiger.map((z) => z.id), punkte: bahn.length };
}

export async function ausfuehren({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs maus --projekt <ordner> [--neu]' });
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  const nachgeladen = await nachladen(ordner, projekt);
  const a = await leseAufnahme(ordner);
  if (!a) throw new WerkzeugFehler('Screen-Studio-Daten unvollständig (quelle/aufnahme.json)', { hinweis: 'Paket neu importieren' });
  const maus = await mausEinbrennen(ordner, projekt, einst, { neu: Boolean(optionen.neu) || nachgeladen });
  const spur = projekt.spuren.find((s) => s.name === 'bildschirm');
  let proxy = null;
  if (maus?.erstellt && projekt.proxy?.videos?.bildschirm) {
    const ziel = projektPfad(ordner, projekt.proxy.videos.bildschirm);
    const teil = ziel.replace(/\.mp4$/, '.teil.mp4');
    await laufen(einst.ffmpeg, proxyArgumente(projektPfad(ordner, spur.maus), teil, { ...spur.video, hdr: false }));
    await rename(teil, ziel);
    proxy = projekt.proxy.videos.bildschirm;
  }
  await schreibeProjekt(ordner, projekt);
  return {
    nachgeladen, maus, proxy, zooms: a.zooms.length,
    hinweis: a.zeiger.versteckt ? 'In Screen Studio ist der Zeiger ausgeblendet, er wird nicht gezeichnet'
      : 'Danach weitergeben-render, damit Zeiger und Zooms im Arbeitsvideo stehen',
  };
}
