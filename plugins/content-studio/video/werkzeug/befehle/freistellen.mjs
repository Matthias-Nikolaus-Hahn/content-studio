// freistellen --projekt <ordner> [--spur kamera] [--neu]: Personenmaske einer ganzen Videospur (Apple Vision) nach
// proxy/<spur>-maske.mp4, für den Green Screen (Stil reel-vordergrund) und die Musterseite im Studio.
// weitergeben-render und rendern legen sie bei Bedarf selbst an; der Befehl rechnet sie vorab oder neu.
import path from 'node:path';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { leseProjekt } from '../lib/projekt.mjs';
import { spurMaske } from '../lib/sprecher.mjs';

export async function ausfuehren({ optionen }) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs freistellen --projekt <ordner> [--spur kamera] [--neu]' });
  const ordner = path.resolve(optionen.projekt);
  return spurMaske(ordner, await leseProjekt(ordner), optionen.spur ?? 'kamera', { neu: Boolean(optionen.neu) });
}
