import path from 'node:path';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { leseMarker, markiereMarker } from '../lib/marker.mjs';
import { leseProjekt } from '../lib/projekt.mjs';

async function projektOrdner(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  await leseProjekt(ordner);
  return ordner;
}

export async function liste({ optionen }) {
  return { marker: await leseMarker(await projektOrdner(optionen, 'marker liste --projekt <ordner>')) };
}

export async function erledigt({ positionen, optionen }) {
  const ordner = await projektOrdner(optionen, 'marker erledigt <id> --projekt <ordner>');
  if (!positionen[0]) throw new WerkzeugFehler('Marker-Id fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs marker erledigt m1 --projekt <ordner>' });
  return { marker: await markiereMarker(ordner, positionen[0], optionen.status ?? 'umgesetzt') };
}
