// Selbstprüfung nach video-use (SKILL.md, „Self-eval“): Bilder an jedem Schnitt der fertigen Datei, am Anfang und am
// Ende, Lautheit gesamt und je Kapitel, Dauer gegen die Schnittliste. Claude schaut die Bilder an, das Werkzeug misst.
import { LAUTHEIT } from './endfassung.mjs';

const n = (x) => Number(Number(x).toFixed(3));

export function pruefStellen(info, { fenster = 1.5 } = {}) {
  const dauer = info.dauer;
  const stellen = [{ art: 'anfang', name: 'anfang', von: 0, bis: n(Math.min(2, dauer)) }];
  for (const c of info.clips.slice(1)) {
    stellen.push({
      art: 'schnitt', name: `schnitt-${c.id}`, zeit: c.start, clip: c.id,
      von: n(Math.max(0, c.start - fenster)), bis: n(Math.min(dauer, c.start + fenster)),
    });
  }
  stellen.push({ art: 'ende', name: 'ende', von: n(Math.max(0, dauer - 2)), bis: n(dauer) });
  return stellen;
}

export const ebur128Argumente = (datei, { von, dauer } = {}) => [
  '-hide_banner', '-nostats', ...(von === undefined ? [] : ['-ss', String(von), '-t', String(dauer)]),
  '-i', datei, '-af', 'ebur128=peak=true', '-vn', '-f', 'null', '-',
];

export function leseEbur128(text) {
  const s = String(text ?? '');
  const a = s.lastIndexOf('Summary:');
  if (a < 0) return null;
  const teil = s.slice(a);
  const zahl = (re) => {
    const m = re.exec(teil);
    return m ? Number(m[1]) : null;
  };
  return { i: zahl(/I:\s+(-?[\d.]+) LUFS/), lra: zahl(/LRA:\s+(-?[\d.]+) LU\b/), tp: zahl(/Peak:\s+(-?[\d.]+) dBFS/) };
}

const da = (x) => typeof x === 'number' && Number.isFinite(x);

export function bewerte({ lautheit, kapitel = [], dauer, erwartet, mitLautheit = true }) {
  const p = [];
  if (Math.abs(dauer - erwartet) > 0.2) p.push(`Dauer ${n(dauer)} s, erwartet ${n(erwartet)} s`);
  if (mitLautheit && da(lautheit?.i)) {
    if (Math.abs(lautheit.i - LAUTHEIT.i) > 1) p.push(`Lautheit ${lautheit.i} LUFS statt ${LAUTHEIT.i} LUFS`);
    if (da(lautheit.tp) && lautheit.tp > LAUTHEIT.tp + 0.5) p.push(`Spitze ${lautheit.tp} dBTP über ${LAUTHEIT.tp} dBTP`);
  }
  for (const k of kapitel) {
    if (!da(lautheit?.i) || !da(k.i)) continue;
    const abstand = n(lautheit.i - k.i);
    if (abstand > 6) p.push(`Kapitel ${k.name} ist ${abstand} LU leiser als das ganze Video`);
  }
  return p;
}

// Hinweise aus „klang messen“: übersteuerte Stellen im Schnitt und viel Rauschen (Abstand Sprache zu Rauschen).
export function klangHinweise(m, { mindestAbstand = 20 } = {}) {
  if (!m) return [];
  const p = [];
  const t = m.uebersteuertImSchnitt ?? [];
  if (t.length) p.push(`Ton übersteuert bei ${t.slice(0, 5).map((x) => `${x} s`).join(', ')}${t.length > 5 ? ` und ${t.length - 5} weiteren Stellen` : ''}`);
  const abstand = m.mitKette?.abstand ?? m.roh?.abstand;
  if (da(abstand) && abstand < mindestAbstand) p.push(`Viel Rauschen: Sprache nur ${abstand} dB über dem Grundrauschen (Klang: Rauschminderung erhöhen)`);
  return p;
}
