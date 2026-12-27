import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { leseProfil } from '../lib/marke.mjs';
import { leseStil, listeStile, stilMitMarke } from '../lib/videostil.mjs';

export async function liste() {
  return { stile: await listeStile() };
}

export async function zeigen({ positionen, optionen }) {
  if (!positionen[0]) throw new WerkzeugFehler('Stilname fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs stil zeigen <stil> [--marke m]' });
  const stil = await leseStil(positionen[0]);
  const profil = optionen.marke ? await leseProfil(optionen.marke) : null;
  return { stil: stilMitMarke(stil, profil) };
}
