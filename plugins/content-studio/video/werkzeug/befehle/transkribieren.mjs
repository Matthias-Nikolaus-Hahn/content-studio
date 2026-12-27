import path from 'node:path';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { existiert, schreibeJson } from '../lib/dateien.mjs';
import { leseProjekt, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';
import { modellName, transkribieren } from '../lib/whisper/adapter.mjs';
import { woerterZuScribe } from '../lib/whisper/umwandeln.mjs';

const WOERTER = 'transkript/woerter.json';
const SCRIBE = 'transkript/scribe.json';

export async function ausfuehren({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs transkribieren --projekt <ordner> [--neu]' });
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  if (!optionen.neu && await existiert(projektPfad(ordner, WOERTER)) && await existiert(projektPfad(ordner, SCRIBE))) {
    return { uebersprungen: true, dateien: [WOERTER, SCRIBE] };
  }
  const spur = projekt.spuren.find((s) => s.name === projekt.hauptton);
  const { woerter, sekunden } = await transkribieren(einst, projektPfad(ordner, spur.datei), {
    sprache: projekt.sprache, versatz: spur.versatz ?? 0,
  });
  if (woerter.length === 0) {
    throw new WerkzeugFehler('Whisper hat keine Wörter erkannt', {
      hinweis: `Ton der Spur ${spur.name} prüfen (zu leise oder falsche Spur?). Hauptton in projekt.json umstellen und mit --neu erneut transkribieren.`,
    });
  }
  await schreibeJson(projektPfad(ordner, WOERTER), {
    version: 1,
    sprache: projekt.sprache,
    modell: modellName(einst.whisper.modell),
    spur: spur.name,
    versatz: spur.versatz ?? 0,
    erstellt: new Date().toISOString(),
    woerter,
  });
  await schreibeJson(projektPfad(ordner, SCRIBE), woerterZuScribe(woerter, projekt.sprache));
  const aktuell = await leseProjekt(ordner);
  aktuell.transkript = { ...(aktuell.transkript ?? {}), woerter: WOERTER, scribe: SCRIBE };
  await schreibeProjekt(ordner, aktuell);
  return {
    woerter: woerter.length,
    unsicher: woerter.filter((w) => w.p !== null && w.p < 0.5).length,
    sekunden,
    dateien: [WOERTER, SCRIBE],
  };
}
