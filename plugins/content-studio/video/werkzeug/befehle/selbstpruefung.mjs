import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { schnittInfo } from '../lib/arbeitsvideo.mjs';
import { existiert, schreibeJson } from '../lib/dateien.mjs';
import { ANIMATION } from '../lib/einblendungen.mjs';
import { STUDIO_ORDNER } from '../lib/einstellungen.mjs';
import { laufen, medienInfo } from '../lib/programme.mjs';
import { leseProjekt, projektPfad } from '../lib/projekt.mjs';
import { leseSchnitt } from '../lib/schnitt.mjs';
import { bewerte, ebur128Argumente, klangHinweise, leseEbur128, pruefStellen } from '../lib/selbstpruefung.mjs';
import { messen as klangMessen } from './klang.mjs';

const SKRIPT = path.join(STUDIO_ORDNER, 'werkzeug', 'video-use', 'helpers', 'timeline_view.py');
const ARBEITSVIDEO = `${ANIMATION}/assets/schnitt.mp4`;

export async function ausfuehren({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) {
    throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs selbstpruefung --projekt <ordner> [--datei <video>]' });
  }
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  const rel = optionen.datei ?? projekt.endfassung?.datei ?? ARBEITSVIDEO;
  const datei = path.resolve(ordner, rel);
  if (!(await existiert(datei))) {
    throw new WerkzeugFehler(`Datei fehlt: ${rel}`, { hinweis: 'Erst rendern (Endfassung) oder weitergeben-render (Arbeitsvideo)' });
  }
  if (!(await existiert(einst.python))) {
    throw new WerkzeugFehler(`Python von video-use fehlt: ${einst.python}`, { hinweis: 'node werkzeug/cli.mjs einrichtung zeigt, wie die Umgebung angelegt wird' });
  }
  const schnitt = await leseSchnitt(ordner);
  if (!schnitt?.clips?.length) throw new WerkzeugFehler('Keine Schnittliste mit Clips');
  const info = schnittInfo(schnitt, projekt.dauer);
  const name = path.basename(datei, path.extname(datei));
  const bildOrdner = projektPfad(ordner, `render/verify/${name}`);
  await mkdir(bildOrdner, { recursive: true });

  const dauer = (await medienInfo(einst, datei)).dauer;
  // ffmpeg liefert genau am Dateiende kein Bild mehr, deshalb kurz davor aufhören.
  const letztes = Math.max(0.1, dauer - 0.1);
  const bilder = [];
  for (const s of pruefStellen(info)) {
    const ziel = path.join(bildOrdner, `${s.name}.png`);
    const von = Math.min(s.von, letztes - 0.1);
    const bis = Math.min(Math.max(s.bis, von + 0.1), letztes);
    await laufen(einst.python, [SKRIPT, datei, String(von), String(bis), '-o', ziel, '--n-frames', '8']);
    bilder.push({ ...s, bild: path.relative(ordner, ziel).split(path.sep).join('/') });
  }

  const lautheit = leseEbur128((await laufen(einst.ffmpeg, ebur128Argumente(datei))).stderr);
  const kapitel = [];
  for (const [i, k] of info.kapitel.entries()) {
    const ende = info.kapitel[i + 1]?.start ?? info.dauer;
    const m = leseEbur128((await laufen(einst.ffmpeg, ebur128Argumente(datei, { von: k.start, dauer: Math.max(0.5, ende - k.start) }))).stderr);
    kapitel.push({ name: k.name, start: k.start, i: m?.i ?? null });
  }
  const probleme = bewerte({ lautheit, kapitel, dauer, erwartet: info.dauer, mitLautheit: rel !== ARBEITSVIDEO });
  // Sprachspur messen (Ton-Proxy); fehlt er, ohne Klang-Hinweise weiter.
  const klang = await klangMessen({ optionen: { projekt: ordner }, einstellungen: einst }).catch(() => null);
  probleme.push(...klangHinweise(klang));
  const bericht = `pruefung/selbstpruefung-${name}.json`;
  const ergebnis = { datei: rel, bilder, lautheit, kapitel, dauer, erwartet: info.dauer, probleme, klang: klang ? { roh: klang.roh, mitKette: klang.mitKette } : null };
  await schreibeJson(projektPfad(ordner, bericht), { ...ergebnis, erstellt: new Date().toISOString() });
  return { ...ergebnis, bericht };
}
