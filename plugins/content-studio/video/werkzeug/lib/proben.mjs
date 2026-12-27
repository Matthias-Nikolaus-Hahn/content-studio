// Farbbogen, Farbprobe und Hörprobe (docs/plan-farbe-und-klang.md, Punkte 4 und 11). Reine Funktionen für Graphen
// und Auswertung; die Befehle in befehle/farbe.mjs und befehle/klang.mjs rufen ffmpeg.
import { farbGraph } from './farbe.mjs';
import { sprachKette } from './klang.mjs';

const n = (x) => Number(Number(x).toFixed(3));
export const ZELLE = 480;

// Schnittzeit → Quellzeit (Umkehrung von quelleZuSchnitt).
export function schnittZuQuelle(segs, t) {
  const s = segs.find((x) => t >= x.start && t < x.ende) ?? segs.at(-1);
  return s ? s.von + Math.min(t, s.ende) - s.start : null;
}

// Drei Zeiten bei 20, 50 und 80 Prozent des Schnitts.
export const standardZeiten = (dauer) => [0.2, 0.5, 0.8].map((x) => n(dauer * x));

// Bogen: Zeile je Look (erste Zeile ohne), Spalte je Standbild. Eingänge 0..k-1 sind Einzelbilder.
export function bogenGraph(looks, bilder, farbeBasis = {}) {
  const zeilen = [null, ...looks];
  const z = [];
  for (let b = 0; b < bilder; b++) {
    z.push(`[${b}:v]scale=${ZELLE}:-2,setsar=1,format=yuv444p,split=${zeilen.length}${zeilen.map((_, r) => `[q${r}b${b}]`).join('')}`);
  }
  zeilen.forEach((look, r) => {
    for (let b = 0; b < bilder; b++) {
      const kette = look ? farbGraph({ ...farbeBasis, look }, `q${r}b${b}`, `z${r}b${b}`) : null;
      if (kette) z.push(...kette);
      else z.push(`[q${r}b${b}]null[z${r}b${b}]`);
    }
    const zellen = Array.from({ length: bilder }, (_, b) => `[z${r}b${b}]`).join('');
    z.push(bilder > 1 ? `${zellen}hstack=inputs=${bilder}[r${r}]` : `${zellen}null[r${r}]`);
  });
  const reihen = zeilen.map((_, r) => `[r${r}]`).join('');
  z.push(zeilen.length > 1 ? `${reihen}vstack=inputs=${zeilen.length},format=rgb24[bogen]` : `${reihen}format=rgb24[bogen]`);
  return { graph: z.join(';\n'), zeilen: zeilen.map((l) => l ?? 'ohne') };
}

// Probe: ohne | mit allen Reglern, nebeneinander.
export function probeGraph(farbe) {
  const z = [`[0:v]scale=${ZELLE * 2}:-2,setsar=1,format=yuv444p,split[vor][roh]`];
  const kette = farbGraph(farbe, 'roh', 'nach');
  z.push(...(kette ?? ['[roh]null[nach]']));
  z.push('[vor][nach]hstack=inputs=2,format=rgb24[probe]');
  return z.join(';\n');
}

// Hörprobe: Stücke des Schnitts im Fenster [bei, bei+dauer] aus der Tonspur, aneinander. Beide Fassungen gleich laut
// (gleiches loudnorm), damit „lauter“ nicht als „besser“ klingt.
export function hoerprobeGraph(segs, { bei, dauer, versatz = 0, klang, lautheit }) {
  const ende = bei + dauer;
  const teile = segs.filter((s) => s.ende > bei && s.start < ende).map((s) => {
    const von = s.von + Math.max(0, bei - s.start) - versatz;
    const bis = s.von + Math.min(s.ende, ende) - s.start - versatz;
    return { von: n(Math.max(0, von)), bis: n(bis) };
  });
  if (!teile.length) return null;
  const z = [`[0:a]asplit=${teile.length}${teile.map((_, i) => `[t${i}]`).join('')}`];
  teile.forEach((t, i) => z.push(`[t${i}]atrim=start=${t.von}:end=${t.bis},asetpts=PTS-STARTPTS,afade=t=in:d=0.02[s${i}]`));
  z.push(`${teile.map((_, i) => `[s${i}]`).join('')}concat=n=${teile.length}:v=0:a=1,asplit[a][b]`);
  const norm = `loudnorm=I=${lautheit.i}:TP=${lautheit.tp}`;
  z.push(`[a]${norm}[vorher]`);
  z.push(`[b]${sprachKette({ an: true, ...(klang ?? {}) })},${norm}[nachher]`);
  return { graph: z.join(';\n'), teile };
}

// Messung: ebur128 (Lautheit, Spitze) und astats je Sekunde (Spitze, RMS) über ametadata=print.
export const MESS_FILTER = 'ebur128=peak=true:framelog=quiet,asetnsamples=48000,astats=metadata=1:reset=1,ametadata=print:file=-';

export function leseMessung(stdout, stderr, { grenze = -0.5 } = {}) {
  const sek = [];
  let jetzt = null;
  for (const zeile of String(stdout).split(/\r?\n/)) {
    const pts = zeile.match(/pts_time:([\d.]+)/);
    if (pts) { jetzt = { t: Number(pts[1]) }; sek.push(jetzt); continue; }
    const wert = zeile.match(/lavfi\.astats\.Overall\.(Peak_level|RMS_level)=(-?[\d.]+|-inf)/);
    if (wert && jetzt) jetzt[wert[1] === 'Peak_level' ? 'spitze' : 'rms'] = wert[2] === '-inf' ? -Infinity : Number(wert[2]);
  }
  const teil = String(stderr).split('Summary:').at(-1);
  const zahl = (re) => { const m = teil.match(re); return m ? Number(m[1]) : null; };
  const rms = sek.map((s) => s.rms).filter(Number.isFinite).sort((a, b) => a - b);
  return {
    lufs: zahl(/I:\s+(-?[\d.]+) LUFS/),
    spitze: zahl(/Peak:\s+(-?[\d.]+) dBFS/),
    grundrauschen: rms.length ? n(rms[Math.floor(rms.length * 0.1)]) : null,
    // Abstand Sprache (laute Sekunden) zu Rauschen (leise Sekunden) in dB; unabhängig von der Gesamtlautstärke.
    abstand: rms.length ? n(rms[Math.floor(rms.length * 0.9)] - rms[Math.floor(rms.length * 0.1)]) : null,
    uebersteuert: sek.filter((s) => s.spitze >= grenze).map((s) => s.t),
  };
}
