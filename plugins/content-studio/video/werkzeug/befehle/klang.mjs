// klang probe | messen (docs/plan-farbe-und-klang.md, Punkt 11). Aus dem Ton-Proxy, Ergebnis in render/.
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { LAUTHEIT } from '../lib/endfassung.mjs';
import { sprachKette } from '../lib/klang.mjs';
import { laufen } from '../lib/programme.mjs';
import { hoerprobeGraph, leseMessung, MESS_FILTER } from '../lib/proben.mjs';
import { leseProjekt, projektPfad } from '../lib/projekt.mjs';
import { leseSchnitt } from '../lib/schnitt.mjs';
import { quelleZuSchnitt, rastern, segmente } from '../../studio/web/src/lib/zeitachse.js';

async function kontext(optionen, aufruf) {
  if (!optionen.projekt) throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: `node werkzeug/cli.mjs ${aufruf}` });
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  const schnitt = await leseSchnitt(ordner);
  if (!schnitt) throw new WerkzeugFehler('Noch keine Schnittliste', { hinweis: 'Erst den Rohschnitt anlegen' });
  if (!projekt.proxy?.ton) throw new WerkzeugFehler('Kein Ton-Proxy', { hinweis: 'node werkzeug/cli.mjs proxy --projekt <ordner>' });
  const versatz = (projekt.spuren ?? []).find((s) => s.name === projekt.hauptton)?.versatz ?? 0;
  return { ordner, projekt, segs: rastern(segmente(schnitt, projekt.dauer)), ton: projektPfad(ordner, projekt.proxy.ton), versatz };
}

export async function probe({ optionen, einstellungen }) {
  const k = await kontext(optionen, 'klang probe --projekt <ordner> [--bei 30] [--dauer 20]');
  const bei = Number(optionen.bei ?? 0);
  const dauer = Number(optionen.dauer ?? 20);
  const g = hoerprobeGraph(k.segs, { bei, dauer, versatz: k.versatz, klang: k.projekt.klang, lautheit: LAUTHEIT });
  if (!g) throw new WerkzeugFehler(`Bei ${bei} s liegt nichts im Schnitt`, { code: 2 });
  const vorher = projektPfad(k.ordner, 'render/klang-vorher.m4a');
  const nachher = projektPfad(k.ordner, 'render/klang-nachher.m4a');
  await mkdir(path.dirname(vorher), { recursive: true });
  const aac = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000'];
  await laufen(einstellungen.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', k.ton, '-filter_complex', g.graph,
    '-map', '[vorher]', ...aac, '-y', vorher, '-map', '[nachher]', ...aac, '-y', nachher]);
  return { vorher, nachher, bei, dauer, kette: sprachKette({ an: true, ...(k.projekt.klang ?? {}) }), hinweis: 'Beide gleich laut normalisiert, ohne Musik' };
}

// Ganze Sprachspur messen, roh und mit Kette. Übersteuerte Sekunden als Schnittzeiten (null = herausgeschnitten).
export async function messen({ optionen, einstellungen }) {
  const k = await kontext(optionen, 'klang messen --projekt <ordner>');
  const lauf = async (kette) => {
    const r = await laufen(einstellungen.ffmpeg, ['-hide_banner', '-nostats', '-i', k.ton, '-af', [kette, MESS_FILTER].filter(Boolean).join(','), '-f', 'null', '-']);
    return leseMessung(r.stdout, r.stderr);
  };
  const roh = await lauf(null);
  const mit = await lauf(sprachKette({ an: true, ...(k.projekt.klang ?? {}) }));
  const imSchnitt = roh.uebersteuert.map((t) => quelleZuSchnitt(k.segs, t + k.versatz)).filter((t) => t !== null);
  return {
    roh: { ...roh, uebersteuert: roh.uebersteuert.length },
    mitKette: { ...mit, uebersteuert: mit.uebersteuert.length },
    uebersteuertImSchnitt: imSchnitt.map((t) => Number(t.toFixed(1))),
    ziel: LAUTHEIT, hinweis: 'Ganze Tonspur gemessen; Lautheit regelt am Ende loudnorm. Wichtig sind Grundrauschen und übersteuerte Stellen.',
  };
}
