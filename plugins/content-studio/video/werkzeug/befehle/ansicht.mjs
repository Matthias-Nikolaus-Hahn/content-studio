import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { ansichtArgumente, ansichtName, ansichtTranskriptName, spurFuerAnsicht, verschobeneWoerter } from '../lib/ansicht.mjs';
import { existiert, leseJson, schreibeJson } from '../lib/dateien.mjs';
import { STUDIO_ORDNER } from '../lib/einstellungen.mjs';
import { laufen } from '../lib/programme.mjs';
import { leseProjekt, projektPfad } from '../lib/projekt.mjs';
import { woerterZuScribe } from '../lib/whisper/umwandeln.mjs';
import { runden3 } from '../lib/zeit.mjs';

const SKRIPT = path.join(STUDIO_ORDNER, 'werkzeug', 'video-use', 'helpers', 'timeline_view.py');
const AUFRUF = 'node werkzeug/cli.mjs ansicht <von> <bis> --projekt <ordner> [--spur <name>] [--bilder 10]';

export async function ausfuehren({ positionen, optionen, einstellungen: einst }) {
  const von = Number(positionen[0]);
  const bis = Number(positionen[1]);
  if (!optionen.projekt || !Number.isFinite(von) || !Number.isFinite(bis) || bis <= von) {
    throw new WerkzeugFehler('Aufruf falsch', { code: 2, hinweis: `${AUFRUF}. Zeiten in Sekunden auf der gemeinsamen Zeitachse, bis größer als von.` });
  }
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  if (!(await existiert(einst.python))) {
    throw new WerkzeugFehler(`Python von video-use fehlt: ${einst.python}`, { hinweis: 'node werkzeug/cli.mjs einrichtung zeigt, wie die Umgebung angelegt wird' });
  }
  const spur = spurFuerAnsicht(projekt, optionen.spur);
  const versatz = spur.versatz ?? 0;
  const zielOrdner = projektPfad(ordner, 'render/ansicht');
  await mkdir(zielOrdner, { recursive: true });

  const woerter = projekt.transkript?.woerter ? (await leseJson(projektPfad(ordner, projekt.transkript.woerter))).woerter : [];
  const transkript = path.join(zielOrdner, ansichtTranskriptName(spur.name, von, bis));
  await schreibeJson(transkript, woerterZuScribe(verschobeneWoerter(woerter, versatz, von, bis), projekt.sprache));

  const name = ansichtName(spur.name, von, bis);
  const ziel = path.join(zielOrdner, name);
  const spurVon = runden3(Math.max(0, von - versatz));
  await laufen(einst.python, ansichtArgumente({
    skript: SKRIPT, video: projektPfad(ordner, spur.datei), von: spurVon, bis: runden3(Math.max(spurVon + 0.1, bis - versatz)),
    ziel, transkript, bilder: Number(optionen.bilder ?? 10),
  }));
  return { bild: `render/ansicht/${name}`, pfad: ziel, spur: spur.name };
}
