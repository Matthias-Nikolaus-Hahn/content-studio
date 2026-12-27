// Lernen nach jedem Video (Spezifikation „Lernen“, Q8): Material sammeln, Vorschläge von Claude ablegen,
// nur von Nutzer bestätigte Regeln in die Regeldateien schreiben. Vorbild: project.md von video-use.
import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { leseJson } from './dateien.mjs';
import { datenOrdner } from './einstellungen.mjs';
import { markenOrdner } from './marke.mjs';
import { SCHNITT_DATEI, VERLAUF_ORDNER } from './schnitt.mjs';
import { runden3 } from './zeit.mjs';

export const LERNEN_DATEI = 'lernen.json';
export const ZIELE = { schnitt: 'Schnitt', animation: 'Animation', marke: 'Marke' };
const UEBERSCHRIFT = 'Bestätigte Regeln aus fertigen Videos';

export const regelnOrdner = (env = process.env) => env.VIDEO_STUDIO_REGELN ?? path.join(datenOrdner({ env }), 'regeln');

export function zielDatei(ziel, marke, env = process.env) {
  if (ziel === 'schnitt') return path.join(regelnOrdner(env), 'schnittregeln.md');
  if (ziel === 'animation') return path.join(regelnOrdner(env), 'animationsregeln.md');
  return path.join(markenOrdner(env), String(marke), 'geschmack.md');
}

export function deutschesDatum(d = new Date()) {
  const zwei = (x) => String(x).padStart(2, '0');
  return `${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}.${d.getFullYear()}`;
}

// Eine Fassung der Schnittliste: die aktuelle, oder aus verlauf/ (Datei …-v<version>.json enthält genau diese Version).
export async function leseFassung(ordner, version) {
  const aktuell = await leseJson(path.join(ordner, SCHNITT_DATEI)).catch(() => null);
  if (aktuell?.version === version) return aktuell;
  let namen = [];
  try {
    namen = await readdir(path.join(ordner, VERLAUF_ORDNER));
  } catch {
    return null;
  }
  const name = namen.find((x) => x.endsWith(`-v${version}.json`));
  return name ? leseJson(path.join(ordner, VERLAUF_ORDNER, name)) : null;
}

// Was Nutzer im Feinschnitt am Rohschnitt geändert hat, je Clip.
export function schnittAenderungen(roh, final) {
  if (!roh || !final) return [];
  const alt = new Map(roh.clips.map((c) => [c.id, c]));
  const neu = new Set(final.clips.map((c) => c.id));
  const z = [];
  for (const c of roh.clips) if (!neu.has(c.id)) z.push({ art: 'entfernt', clip: c.id, ein: c.ein, aus: c.aus, notiz: c.notiz || null });
  for (const c of final.clips) {
    const a = alt.get(c.id);
    if (!a) {
      z.push({ art: 'neu', clip: c.id, ein: c.ein, aus: c.aus });
      continue;
    }
    const um = (f) => runden3(c[f] - a[f]);
    if (Math.abs(um('ein')) >= 0.05) z.push({ art: 'anfang', clip: c.id, um: um('ein') });
    if (Math.abs(um('aus')) >= 0.05) z.push({ art: 'ende', clip: c.id, um: um('aus') });
    if (c.luftVorMs !== a.luftVorMs || c.luftNachMs !== a.luftNachMs) {
      z.push({ art: 'luft', clip: c.id, vorher: [a.luftVorMs, a.luftNachMs], nachher: [c.luftVorMs, c.luftNachMs] });
    }
    if (c.ansicht !== a.ansicht) z.push({ art: 'ansicht', clip: c.id, vorher: a.ansicht, nachher: c.ansicht });
    if ((c.ecke ?? null) !== (a.ecke ?? null)) z.push({ art: 'ecke', clip: c.id, vorher: a.ecke ?? null, nachher: c.ecke ?? null });
  }
  return z;
}

export function lernMaterial({ roh, final, marker = [], chat = [] }) {
  return {
    schnitt: schnittAenderungen(roh, final),
    marker: marker.map((m) => ({ id: m.id, zeit: m.zeit, achse: m.achse ?? 'quelle', entwurf: m.entwurf ?? null, text: m.text })),
    chat: chat.filter((c) => c.von === 'nutzer').map((c) => c.text),
  };
}

export function pruefeVorschlaege(liste) {
  if (!Array.isArray(liste) || !liste.length) return ['Vorschläge müssen eine nicht leere Liste sein'];
  const p = [];
  liste.forEach((v, i) => {
    if (!ZIELE[v?.ziel]) p.push(`Vorschlag ${i + 1}: ziel muss ${Object.keys(ZIELE).join(', ')} sein`);
    if (!String(v?.text ?? '').trim()) p.push(`Vorschlag ${i + 1}: text fehlt`);
  });
  return p;
}

// Hängt eine Regelzeile an; die Überschrift kommt dazu, wenn die Datei sie noch nicht hat. „(noch keine)“ fällt weg.
export function regelAnhaengen(inhalt, zeile) {
  let text = String(inhalt ?? '').replace(/\n\(noch keine\)\s*$/, '\n');
  if (!text.includes(UEBERSCHRIFT)) text = `${text.trimEnd()}\n\n## ${UEBERSCHRIFT}\n`;
  const ende = text.trimEnd();
  const trenner = ende.split('\n').at(-1).startsWith('- ') ? '\n' : '\n\n';
  return `${ende}${trenner}${zeile}\n`;
}
