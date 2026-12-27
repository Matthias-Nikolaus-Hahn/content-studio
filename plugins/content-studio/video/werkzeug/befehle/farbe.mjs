// farbe liste | setzen | bogen | probe (docs/plan-farbe-und-klang.md). Bilder aus dem Kamera-Proxy, Ergebnis in render/.
import path from 'node:path';
import { mkdir, readdir } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { LOOKS_ORDNER, NEUTRAL } from '../lib/farbe.mjs';
import { laufen } from '../lib/programme.mjs';
import { bogenGraph, probeGraph, schnittZuQuelle, standardZeiten } from '../lib/proben.mjs';
import { leseProjekt, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';
import { leseSchnitt } from '../lib/schnitt.mjs';
import { gesamtdauer, rastern, segmente } from '../../studio/web/src/lib/zeitachse.js';

// Looks direkt in looks/ (Gruppe „Eigene“) und in Unterordnern, je Ordner ein Paket (z. B. „mLut Film 2“).
// Id eines Looks: Pfad ohne .cube, also „warm“ oder „mLut Film 2/Amalfi“. Liegt daneben <name>.jpg, ist das sein Vorschaubild.
export async function lookGruppen(ordner = LOOKS_ORDNER) {
  const eintraege = await readdir(ordner, { withFileTypes: true }).catch(() => []);
  const ausOrdner = async (rel) => {
    const dateien = await readdir(path.join(ordner, rel)).catch(() => []);
    return dateien.filter((d) => d.endsWith('.cube')).sort((a, b) => a.localeCompare(b, 'de')).map((d) => {
      const name = d.slice(0, -5);
      const id = rel ? `${rel}/${name}` : name;
      return { id, name, vorschau: dateien.includes(`${name}.jpg`) ? `${id}.jpg` : null };
    });
  };
  const gruppen = [{ name: 'Eigene', looks: await ausOrdner('') }];
  for (const e of eintraege.filter((x) => x.isDirectory()).sort((a, b) => a.name.localeCompare(b.name, 'de'))) {
    const liste = await ausOrdner(e.name);
    if (liste.length) gruppen.push({ name: e.name, looks: liste });
  }
  return gruppen.filter((g) => g.looks.length);
}

export async function looks() {
  return (await lookGruppen()).flatMap((g) => g.looks.map((l) => l.id));
}

async function kontext(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  const schnitt = await leseSchnitt(ordner);
  if (!schnitt) throw new WerkzeugFehler('Noch keine Schnittliste', { hinweis: 'Erst den Rohschnitt anlegen' });
  const name = projekt.proxy?.videos?.kamera ? 'kamera' : Object.keys(projekt.proxy?.videos ?? {}).find((x) => x !== 'bildschirm');
  if (!name) throw new WerkzeugFehler('Keine Kameraspur im Proxy', { hinweis: 'Farbe gilt nur für die Kamera' });
  const versatz = (projekt.spuren ?? []).find((s) => s.name === name)?.versatz ?? 0;
  const segs = rastern(segmente(schnitt, projekt.dauer));
  return { ordner, projekt, segs, video: projektPfad(ordner, projekt.proxy.videos[name]), versatz };
}

// Einzelbild je Schnittzeit als Eingang (schnelles Suchen vor -i).
const bildEingaenge = (video, quellzeiten) => quellzeiten.flatMap((q) => ['-ss', String(Math.max(0, q)), '-i', video]);

export async function liste({ optionen }) {
  const gruppen = await lookGruppen();
  const alle = gruppen.flatMap((g) => g.looks.map((l) => l.id));
  if (!optionen.projekt) return { looks: alle, gruppen, ordner: LOOKS_ORDNER };
  const projekt = await leseProjekt(path.resolve(optionen.projekt));
  return { looks: alle, gruppen, farbe: { ...NEUTRAL, ...(projekt.farbe ?? {}) } };
}

const ZAHLEN = ['staerke', 'belichtung', 'kontrast', 'saettigung', 'gamma', 'temperatur'];

export async function setzen({ optionen }) {
  const ordner = path.resolve(optionen.projekt ?? '');
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs farbe setzen --projekt <ordner> [--look warm|ohne] [--staerke 0.7] [--belichtung 0] [--kontrast 1] [--saettigung 1] [--gamma 1] [--temperatur 6500] [--neutral]' });
  const projekt = await leseProjekt(ordner);
  const farbe = optionen.neutral ? { ...NEUTRAL } : { ...NEUTRAL, ...(projekt.farbe ?? {}) };
  if (optionen.look !== undefined) {
    if (optionen.look === null) optionen.look = 'ohne';
    const look = optionen.look === 'ohne' ? null : String(optionen.look);
    if (look && !(await looks()).includes(look)) throw new WerkzeugFehler(`Look ${look} gibt es nicht`, { code: 2, hinweis: `Vorhanden: ${(await looks()).join(', ')}` });
    farbe.look = look;
  }
  for (const k of ZAHLEN) if (optionen[k] !== undefined) farbe[k] = Number(optionen[k]);
  projekt.farbe = farbe;
  await schreibeProjekt(ordner, projekt);
  return { farbe };
}

export async function bogen({ optionen, einstellungen }) {
  const k = await kontext(optionen, 'farbe bogen --projekt <ordner> [--looks a,b] [--zeiten 10,40,80] [--staerke 1]');
  const alle = optionen.looks ? String(optionen.looks).split(',') : await looks();
  if (!alle.length) throw new WerkzeugFehler('Keine Looks in looks/', { hinweis: `.cube-Dateien nach ${LOOKS_ORDNER} legen` });
  const zeiten = optionen.zeiten ? String(optionen.zeiten).split(',').map(Number) : standardZeiten(gesamtdauer(k.segs));
  const quellzeiten = zeiten.map((t) => schnittZuQuelle(k.segs, t) - k.versatz);
  const { graph, zeilen } = bogenGraph(alle, zeiten.length, { staerke: Number(optionen.staerke ?? 1) });
  const ziel = projektPfad(k.ordner, 'render/farbe-bogen.png');
  await mkdir(path.dirname(ziel), { recursive: true });
  await laufen(einstellungen.ffmpeg, ['-hide_banner', '-loglevel', 'error', ...bildEingaenge(k.video, quellzeiten),
    '-filter_complex', graph, '-map', '[bogen]', '-frames:v', '1', '-update', '1', '-y', ziel]);
  return { datei: ziel, zeilen, spalten: zeiten, hinweis: 'Zeile 1 ist ohne Look, danach je Look in der Reihenfolge von zeilen; Spalten sind Schnittzeiten' };
}

export async function probe({ optionen, einstellungen }) {
  const k = await kontext(optionen, 'farbe probe --projekt <ordner> [--bei 12.5] [--look warm] [--staerke 0.7] …');
  const farbe = { ...NEUTRAL, ...(k.projekt.farbe ?? {}) };
  if (optionen.look !== undefined) farbe.look = optionen.look === 'ohne' || optionen.look === null ? null : String(optionen.look);
  for (const z of ZAHLEN) if (optionen[z] !== undefined) farbe[z] = Number(optionen[z]);
  const bei = optionen.bei !== undefined ? Number(optionen.bei) : standardZeiten(gesamtdauer(k.segs))[1];
  const ziel = projektPfad(k.ordner, 'render/farbe-probe.png');
  await mkdir(path.dirname(ziel), { recursive: true });
  await laufen(einstellungen.ffmpeg, ['-hide_banner', '-loglevel', 'error', ...bildEingaenge(k.video, [schnittZuQuelle(k.segs, bei) - k.versatz]),
    '-filter_complex', probeGraph(farbe), '-map', '[probe]', '-frames:v', '1', '-update', '1', '-y', ziel]);
  return { datei: ziel, bei, farbe, hinweis: 'Links ohne, rechts mit Farbe' };
}
