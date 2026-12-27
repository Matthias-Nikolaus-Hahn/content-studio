import path from 'node:path';
import { readdir, rm } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { aufraeumPlan, verschiebe } from '../lib/aufraeumen.mjs';
import { existiert } from '../lib/dateien.mjs';
import { gb } from '../lib/platz.mjs';
import { leseProjekt, schreibeProjekt } from '../lib/projekt.mjs';

export async function ausfuehren({ optionen }) {
  if (!optionen.projekt) {
    throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs aufraeumen --projekt <ordner> [--nach <ordner> | --quelle-loeschen] [--ja]' });
  }
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  if (projekt.phase !== 'fertig' && !optionen.trotzdem) {
    throw new WerkzeugFehler(`Aufräumen erst, wenn das Video fertig ist (Phase ist ${projekt.phase})`, {
      hinweis: 'Mit --trotzdem geht es auch vorher; Proxys und Arbeitsvideo müssen dann neu gerechnet werden',
    });
  }
  if (optionen.nach && optionen['quelle-loeschen']) throw new WerkzeugFehler('--nach und --quelle-loeschen schließen sich aus', { code: 2 });
  if (optionen.nach === true) throw new WerkzeugFehler('--nach braucht einen Ordner', { code: 2 });
  const schritte = await aufraeumPlan(ordner, { nach: optionen.nach ?? null, quelleLoeschen: Boolean(optionen['quelle-loeschen']) });
  const frei = gb(schritte.reduce((s, x) => s + x.bytes, 0));
  const anzeige = schritte.map((s) => ({ ...s, groesse: gb(s.bytes) }));
  // Rohmaterial nur anfassen, wenn eine Endfassung da ist; --trotzdem gilt dafür nicht (Prüfung Stufe 7).
  if (schritte.some((s) => s.pfad === 'quelle')) {
    const exporte = await readdir(path.join(ordner, 'export')).catch(() => []);
    const endfassung = projekt.endfassung?.datei && (await existiert(path.join(ordner, projekt.endfassung.datei)));
    if (!endfassung && !exporte.some((x) => x.toLowerCase().endsWith('.mp4'))) {
      throw new WerkzeugFehler('Rohmaterial bleibt: im Projekt liegt keine Endfassung in export/', {
        hinweis: 'Erst rendern; ohne --nach und --quelle-loeschen räumt aufraeumen nur Neu-Erzeugbares weg',
      });
    }
  }
  if (!optionen.ja) {
    return { ausgefuehrt: false, schritte: anzeige, frei, hinweis: 'Nichts geändert. Zum Ausführen denselben Befehl mit --ja' };
  }
  for (const s of schritte) {
    if (s.art === 'verschieben' && (await existiert(s.nach))) {
      throw new WerkzeugFehler(`Ziel gibt es schon: ${s.nach}`, { hinweis: 'Anderen Ordner bei --nach angeben' });
    }
  }
  for (const s of schritte) {
    const quelle = path.join(ordner, s.pfad);
    if (s.art === 'verschieben') {
      await verschiebe(quelle, s.nach);
    } else {
      await rm(quelle, { recursive: true, force: true });
    }
  }
  const datum = new Date().toISOString();
  const aktuell = await leseProjekt(ordner);
  const verschoben = schritte.find((s) => s.art === 'verschieben');
  if (verschoben) aktuell.quelleAusgelagert = { nach: verschoben.nach, datum };
  if (schritte.some((s) => s.pfad === 'quelle' && s.art === 'loeschen')) aktuell.quelleGeloescht = datum;
  await schreibeProjekt(ordner, aktuell);
  return { ausgefuehrt: true, schritte: anzeige, frei };
}
