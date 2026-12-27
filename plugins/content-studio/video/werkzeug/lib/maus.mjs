// Mauszeiger und Zooms aus einem Screen-Studio-Paket. Screen Studio nimmt den Bildschirm ohne Zeiger auf und
// zeichnet Zeiger und Zooms erst beim Export. Hier: Zeigerbahn als sendcmd-Befehle für ffmpeg (der Zeiger wird
// einmal in eine Kopie der Bildschirmspur gezeichnet) und Zoombereiche als Fenster auf der Schnittzeit.
// Alle Zeiten im Paket sind Prozesszeit; minus Aufnahmebeginn ergibt die Zeit in der Spur.
import { existiert, leseJson } from './dateien.mjs';
import { projektPfad } from './projekt.mjs';

const n = (x) => Number(Number(x).toFixed(3));
const gerade = (x) => Math.max(2, 2 * Math.round(x / 2));

export const MAUS_DATEIEN = {
  bahn: 'quelle/maus.json', zeiger: 'quelle/zeiger.json', bilder: 'quelle/zeiger',
  projekt: 'quelle/screenstudio.json', aufnahme: 'quelle/aufnahme.json', klicks: 'quelle/klicks.json',
};

// Aufnahmebeginn, Bildschirmgröße in Punkten, Zoombereiche und Zeigereinstellungen. null ohne Screen-Studio-Daten.
export function aufnahmeAus(meta, projekt) {
  const anzeige = (meta?.recorders ?? []).find((r) => r.type === 'display' || /display/.test(r.id ?? ''))?.sessions?.[0];
  if (!anzeige?.bounds) return null;
  const j = projekt?.json ?? projekt ?? {};
  return {
    start: anzeige.processTimeStartMs / 1000,
    breite: anzeige.bounds.width,
    hoehe: anzeige.bounds.height,
    zooms: (j.scenes?.[0]?.zoomRanges ?? []).filter((z) => !z.isDisabled && z.zoom > 1),
    zeiger: { groesse: j.config?.cursorSize ?? 1, versteckt: Boolean(j.config?.hideCursor) },
  };
}

export async function leseAufnahme(ordner) {
  const a = projektPfad(ordner, MAUS_DATEIEN.aufnahme);
  if (!(await existiert(a))) return null;
  const p = projektPfad(ordner, MAUS_DATEIEN.projekt);
  return aufnahmeAus(await leseJson(a), (await existiert(p)) ? await leseJson(p) : null);
}

// Zeigerbahn in Spurzeit, Lage als Anteil des Bildschirms.
export function mausBahn(bewegungen, a) {
  return (bewegungen ?? [])
    .map((m) => ({ t: m.processTimeMs / 1000 - a.start, x: m.x / a.breite, y: m.y / a.hoehe, id: m.cursorId }))
    .filter((m) => Number.isFinite(m.t) && Number.isFinite(m.x) && Number.isFinite(m.y))
    .sort((p, q) => p.t - q.t);
}

// Zeigerbilder in Zielgröße: Punkte mal (Videopixel je Punkt) mal Zeigergröße aus Screen Studio.
// Bilder ohne echte Größe (eigene Zeiger von Apps mit 1 × 1) fallen weg, dafür steht dann der Pfeil.
export function zeigerListe(zeiger, benutzt, { pixelBreite, a }) {
  const f = (pixelBreite / a.breite) * a.zeiger.groesse;
  return (zeiger ?? [])
    .filter((z) => benutzt.has(z.id) && z.standardSize?.width > 1 && z.standardSize?.height > 1)
    .map((z, i) => ({
      id: z.id, name: `z${i}`,
      breite: gerade(z.standardSize.width * f), hoehe: gerade(z.standardSize.height * f),
      hx: Math.round(z.hotSpot.x * f), hy: Math.round(z.hotSpot.y * f),
    }));
}

const WEG = -9999;

// sendcmd-Datei: je Zeitschritt die Lage des gerade sichtbaren Zeigers. Zwischen den Messpunkten wird gerade
// verbunden und leicht geglättet (Screen Studio federt die Bewegung; hier reicht eine kurze Trägheit).
export function zeigerBefehle(bahn, zeiger, { breite, hoehe, dauer, schritt = 1 / 60, glatt = 0.04 }) {
  if (!bahn.length || !zeiger.length) return '';
  const ersatz = zeiger.find((z) => z.id === 'arrow') ?? zeiger[0];
  const k = 1 - Math.exp(-schritt / glatt);
  const zeilen = [];
  let i = 0;
  let gx = null;
  let gy = null;
  let aktiv = null;
  let lage = '';
  for (let t = 0; t <= dauer + schritt; t += schritt) {
    while (i + 1 < bahn.length && bahn[i + 1].t <= t) i += 1;
    const p = bahn[i];
    if (p.t > t) continue;
    const q = bahn[i + 1];
    const f = q && q.t > p.t ? Math.min(1, (t - p.t) / (q.t - p.t)) : 0;
    const x = p.x + (q ? (q.x - p.x) * f : 0);
    const y = p.y + (q ? (q.y - p.y) * f : 0);
    gx = gx === null ? x : gx + (x - gx) * k;
    gy = gy === null ? y : gy + (y - gy) * k;
    const z = zeiger.find((e) => e.id === p.id) ?? ersatz;
    const teile = [];
    if (aktiv && aktiv !== z) teile.push(`overlay@${aktiv.name} x ${WEG}`);
    const neu = `${z.name}:${Math.round(gx * breite - z.hx)}:${Math.round(gy * hoehe - z.hy)}`;
    if (neu !== lage) {
      teile.push(`overlay@${z.name} x ${Math.round(gx * breite - z.hx)}`, `overlay@${z.name} y ${Math.round(gy * hoehe - z.hy)}`);
      lage = neu;
    }
    aktiv = z;
    if (teile.length) zeilen.push(`${t.toFixed(4)} ${teile.join(', ')};`);
  }
  return `${zeilen.join('\n')}\n`;
}

const filterPfad = (p) => `'${String(p).replaceAll('\\', '/').replaceAll(':', '\\:')}'`;

// Eingang 0 ist die Bildschirmspur, danach je Zeiger ein PNG. Alle Zeiger liegen außerhalb, bis ein Befehl sie holt.
export function zeigerGraph(zeiger, befehlDatei) {
  const z = [`[0:v]sendcmd=f=${filterPfad(befehlDatei)}[b0]`];
  zeiger.forEach((e, i) => {
    z.push(`[${i + 1}:v]scale=${e.breite}:${e.hoehe}:flags=lanczos,format=rgba[${e.name}]`);
    z.push(`[b${i}][${e.name}]overlay@${e.name}=x=${WEG}:y=${WEG}:eof_action=repeat[b${i + 1}]`);
  });
  z.push(`[b${zeiger.length}]format=yuv420p[v]`);
  return z.join(';\n');
}

export function zeigerArgumente({ quelle, bilder, graphDatei, ziel }) {
  return [
    '-v', 'error', '-y', '-i', quelle, ...bilder.flatMap((b) => ['-i', b]),
    '-/filter_complex', graphDatei, '-map', '[v]', '-an', '-fps_mode', 'passthrough',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '15', '-movflags', '+faststart', ziel,
  ];
}

// Zoombereiche auf die Schnittzeit: je Clip, den der Bereich berührt, ein Fenster. Die Mitte ist der Klick im
// Bereich (mehrere: Mittelwert), sonst der in Screen Studio gesetzte Punkt.
export function zoomFenster(a, klicks, segs, { versatz = 0 } = {}) {
  if (!a?.zooms?.length) return [];
  const unten = (klicks ?? []).filter((k) => k.type === 'mouseDown')
    .map((k) => ({ t: k.processTimeMs / 1000 - a.start, x: k.x / a.breite, y: k.y / a.hoehe }));
  return a.zooms.flatMap((z) => {
    const von = z.startTime / 1000 + versatz;
    const bis = z.endTime / 1000 + versatz;
    const im = unten.filter((k) => k.t + versatz >= von - 0.5 && k.t + versatz <= bis);
    const fest = [z.manualTargetPoint?.x ?? 0.5, z.manualTargetPoint?.y ?? 0.5];
    const mitte = im.length && !String(z.type).startsWith('manual')
      ? [im.reduce((s, k) => s + k.x, 0) / im.length, im.reduce((s, k) => s + k.y, 0) / im.length] : fest;
    // rein/raus: Beginnt oder endet der Bereich im Clip, fährt der Zoom weich. Schneidet der Clip den Bereich an,
    // steht der Zoom dort sofort (kein Pumpen an Schnitten). Fenster, die im Schnitt aneinanderstoßen, werden eins.
    const teile = segs.filter((s) => s.bis > von && s.von < bis)
      .map((s) => ({
        start: n(s.start + Math.max(von, s.von) - s.von), ende: n(s.start + Math.min(bis, s.bis) - s.von),
        mitte: mitte.map(n), ziel: n(z.zoom), rein: von >= s.von, raus: bis <= s.bis,
      }));
    const eins = [];
    for (const w of teile) {
      const v = eins.at(-1);
      if (v && Math.abs(v.ende - w.start) < 0.05) Object.assign(v, { ende: w.ende, raus: w.raus });
      else eins.push(w);
    }
    return eins.filter((w) => w.ende - w.start >= 0.4);
  });
}

// zoompan-Ausdrücke mit eigenem Zoom je Fenster; weiche Fahrt hinein und hinaus.
export function zoomAusdruckJe(fenster, { fahrt = 0.6 } = {}) {
  if (!fenster.length) return null;
  const f = (w) => n(Math.max(0.1, Math.min(fahrt, (w.ende - w.start) / 2)));
  const achse = (i) => fenster.reduceRight((rest, w) => `if(between(it,${w.start},${w.ende}),${w.mitte[i]},${rest})`, '0.5');
  // Ohne Fahrt gilt das Fenster genau für seine Bilder: Beginn eingeschlossen, Ende ausgeschlossen.
  const hinein = (w) => (w.rein === false ? `gte(it,${n(w.start - 0.001)})` : `clip((it-${w.start})/${f(w)},0,1)`);
  const hinaus = (w) => (w.raus === false ? `lt(it,${n(w.ende - 0.001)})` : `clip((${w.ende}-it)/${f(w)},0,1)`);
  return {
    z: `1+${fenster.map((w) => `${n(w.ziel - 1)}*${hinein(w)}*${hinaus(w)}`).join('+')}`,
    x: `clip(iw*${achse(0)}-iw/zoom/2,0,iw-iw/zoom)`,
    y: `clip(ih*${achse(1)}-ih/zoom/2,0,ih-ih/zoom)`,
  };
}
