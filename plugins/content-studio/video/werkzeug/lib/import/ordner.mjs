import path from 'node:path';
import { WerkzeugFehler } from '../ausgabe.mjs';

export const MEDIEN = new Set(['.mp4', '.mov', '.mkv', '.m4v', '.webm', '.m4a', '.wav', '.mp3', '.aac', '.flac']);
export const SPUREN = ['kamera', 'bildschirm', 'ton'];

const REGELN = [
  { spur: 'kamera', muster: /(kamera|webcam|camera|facecam|\bcam\d*\b)/i },
  { spur: 'bildschirm', muster: /(bildschirm|screen|display|desktop)/i },
  { spur: 'ton', muster: /(\bton\b|mikro|mikrofon|\bmic\b|microphone|audio)/i },
];

// Eine einzelne Datei ist die Kamera, außer der Name sagt Bildschirm (screen.mp4, Bildschirmaufnahme …) oder
// --spuren nennt die Spur (--spuren bildschirm). Sonst landete eine reine Bildschirmaufnahme im Stil „sprecher“.
export function einzelSpur(datei, zuordnungText) {
  const genannt = String(zuordnungText ?? '').split('=')[0].trim();
  if (SPUREN.includes(genannt)) return genannt;
  return REGELN.find((r) => r.spur !== 'ton' && r.muster.test(path.basename(datei)))?.spur ?? 'kamera';
}

const HINWEIS = 'Zuordnung angeben, zum Beispiel --spuren kamera=webcam.mp4,bildschirm=screen.mkv,ton=mikro.wav';

export function zuordnungLesen(text) {
  const paare = String(text).split(',').map((t) => t.trim()).filter(Boolean);
  const ergebnis = paare.map((paar) => {
    const i = paar.indexOf('=');
    if (i < 1) throw new WerkzeugFehler(`Ungültige Spurzuordnung: ${paar}`, { hinweis: HINWEIS });
    const name = paar.slice(0, i).trim();
    if (!SPUREN.includes(name)) throw new WerkzeugFehler(`Unbekannte Spur: ${name}`, { hinweis: `Erlaubt: ${SPUREN.join(', ')}` });
    return { name, datei: paar.slice(i + 1).trim() };
  });
  const namen = ergebnis.map((e) => e.name);
  const doppelt = namen.filter((n, i) => namen.indexOf(n) !== i);
  if (doppelt.length) throw new WerkzeugFehler(`Spur doppelt zugeordnet: ${doppelt.join(', ')}`, { hinweis: HINWEIS });
  return ergebnis;
}

export function spurenZuordnen(dateien, zuordnungText) {
  const medien = dateien.filter((d) => MEDIEN.has(path.extname(d).toLowerCase())).sort();
  if (medien.length === 0) throw new WerkzeugFehler('Im Ordner liegen keine Video- oder Tondateien');
  if (zuordnungText) {
    const zuordnung = zuordnungLesen(zuordnungText);
    for (const z of zuordnung) {
      if (!medien.includes(z.datei)) {
        throw new WerkzeugFehler(`Datei nicht im Ordner: ${z.datei}`, { hinweis: `Vorhanden: ${medien.join(', ')}` });
      }
    }
    return zuordnung;
  }
  if (medien.length === 1) return [{ name: einzelSpur(medien[0]), datei: medien[0] }];
  const ergebnis = [];
  const offen = [];
  for (const datei of medien) {
    const stamm = path.basename(datei, path.extname(datei)).replace(/[-_]/g, ' ');
    const treffer = REGELN.filter((r) => r.muster.test(stamm)).map((r) => r.spur);
    if (treffer.length === 1) ergebnis.push({ name: treffer[0], datei });
    else offen.push(datei);
  }
  const mehrfach = SPUREN.filter((s) => ergebnis.filter((e) => e.name === s).length > 1);
  if (offen.length || mehrfach.length) {
    const gruende = [...offen.map((d) => `unklar: ${d}`), ...mehrfach.map((s) => `mehrfach ${s}`)];
    throw new WerkzeugFehler(`Spuren nicht eindeutig zuzuordnen (${gruende.join(', ')})`, { hinweis: HINWEIS });
  }
  return ergebnis;
}

export function zusatzFinden(dateien) {
  const zusatz = [];
  for (const datei of dateien) {
    if (/^(mouseclicks.*|klicks)\.json$/i.test(datei)) zusatz.push({ datei, nach: 'klicks.json' });
    else if (/^(keystrokes.*|tasten)\.json$/i.test(datei)) zusatz.push({ datei, nach: 'tasten.json' });
  }
  return zusatz;
}
