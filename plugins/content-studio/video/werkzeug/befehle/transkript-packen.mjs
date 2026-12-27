import path from 'node:path';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { existiert } from '../lib/dateien.mjs';
import { laufen } from '../lib/programme.mjs';
import { STUDIO_ORDNER } from '../lib/einstellungen.mjs';
import { leseProjekt, phaseNachVorbereitung, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';

const PACKER = path.join(STUDIO_ORDNER, 'werkzeug', 'video-use', 'helpers', 'pack_transcripts.py');
const ZIEL = 'transkript/takes_packed.md';

export function zaehlePhrasen(markdown) {
  return markdown.split(/\r?\n/).filter((z) => /^\s*\[\d+\.\d+-\d+\.\d+\]/.test(z)).length;
}

export async function ausfuehren({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs transkript packen --projekt <ordner> [--pause 0.5]' });
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  const scribe = projektPfad(ordner, 'transkript/scribe.json');
  if (!(await existiert(scribe))) {
    throw new WerkzeugFehler('Kein Transkript vorhanden', { hinweis: `Zuerst node werkzeug/cli.mjs transkribieren --projekt "${ordner}"` });
  }
  if (!(await existiert(einst.python))) {
    throw new WerkzeugFehler(`Python von video-use fehlt: ${einst.python}`, { hinweis: 'node werkzeug/cli.mjs einrichtung zeigt, wie die Umgebung angelegt wird' });
  }
  const renderOrdner = projektPfad(ordner, 'render');
  await mkdir(path.join(renderOrdner, 'transcripts'), { recursive: true });
  await copyFile(scribe, path.join(renderOrdner, 'transcripts', `${projekt.hauptton}.json`));
  const pause = String(optionen.pause ?? '0.5');
  await laufen(einst.python, [PACKER, '--edit-dir', renderOrdner, '--silence-threshold', pause]);
  await copyFile(path.join(renderOrdner, 'takes_packed.md'), projektPfad(ordner, ZIEL));

  const aktuell = await leseProjekt(ordner);
  aktuell.transkript = { ...(aktuell.transkript ?? {}), gepackt: ZIEL };
  await schreibeProjekt(ordner, aktuell);
  const markdown = await readFile(projektPfad(ordner, ZIEL), 'utf8');
  return { datei: ZIEL, phrasen: zaehlePhrasen(markdown), phase: await phaseNachVorbereitung(ordner) };
}
