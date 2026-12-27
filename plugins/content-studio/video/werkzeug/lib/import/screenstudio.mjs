import path from 'node:path';
import { copyFile, cp } from 'node:fs/promises';
import { projektPfad } from '../projekt.mjs';
import { WerkzeugFehler } from '../ausgabe.mjs';
import { existiert } from '../dateien.mjs';

export async function screenStudioLesen(paket) {
  const orte = [path.join(paket, 'recording'), paket];
  const finde = async (name) => {
    for (const ort of orte) {
      const p = path.join(ort, name);
      if (await existiert(p)) return p;
    }
    return null;
  };
  const bildschirm = await finde('channel-1-display-0.mp4');
  if (!bildschirm) {
    throw new WerkzeugFehler(`Screen-Studio-Paket ohne Bildschirmspur (channel-1-display-0.mp4): ${paket}`, {
      hinweis: 'In Screen Studio „Export, Extract raw recording files…“ wählen und den Ergebnisordner importieren',
    });
  }
  const spuren = [{ name: 'bildschirm', quelle: bildschirm, hls: false }];
  const kamera = await finde('channel-3-webcam-0.m3u8');
  if (kamera) spuren.push({ name: 'kamera', quelle: kamera, hls: true });
  const mikrofon = await finde('channel-2-microphone-0.m3u8');
  if (mikrofon) spuren.push({ name: 'ton', quelle: mikrofon, hls: true });
  const zusatz = [];
  const klicks = await finde('mouseclicks-0.json');
  if (klicks) zusatz.push({ von: klicks, nach: 'klicks.json' });
  const tasten = await finde('keystrokes-0.json');
  if (tasten) zusatz.push({ von: tasten, nach: 'tasten.json' });
  // Mauszeiger und Zooms (werkzeug/lib/maus.mjs): Bahn, Zeigerbilder, Aufnahmebeginn und die Projektdatei mit den Zoombereichen.
  for (const [von, nach, ordner] of [
    ['mousemoves-0.json', 'maus.json'], ['cursors.json', 'zeiger.json'], ['cursors', 'zeiger', true], ['metadata.json', 'aufnahme.json'],
  ]) {
    const p = await finde(von);
    if (p) zusatz.push({ von: p, nach, ...(ordner ? { ordner: true } : {}) });
  }
  const projektDatei = path.join(paket, 'project.json');
  if (await existiert(projektDatei)) zusatz.push({ von: projektDatei, nach: 'screenstudio.json' });
  return { spuren, zusatz };
}

export async function zusatzKopieren(zusatz, ordner) {
  for (const z of zusatz) {
    const ziel = projektPfad(ordner, `quelle/${z.nach}`);
    if (z.ordner) await cp(z.von, ziel, { recursive: true });
    else await copyFile(z.von, ziel);
  }
}
