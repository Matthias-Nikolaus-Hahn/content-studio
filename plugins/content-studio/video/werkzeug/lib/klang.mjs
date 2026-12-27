// Klangkette nur für die Sprachspur (docs/plan-farbe-und-klang.md). Sounds und Musik laufen getrennt durch soundsMischen,
// die Lautheit regelt danach loudnorm fürs Ganze. Ohne "klang" in projekt.json bleibt der Ton wie aufgenommen.
const n = (x) => Number(Number(x).toFixed(3));

export const STANDARD_STUFEN = { trittschall: true, rauschen: 10, zischen: true, kompressor: true, praesenz: 2 };

export function sprachKette(klang) {
  if (!klang || klang.an === false) return null;
  const s = { ...STANDARD_STUFEN, ...(klang.stufen ?? {}) };
  const k = [
    s.trittschall && 'highpass=f=80',
    s.rauschen > 0 && `afftdn=nr=${n(s.rauschen)}:tn=1`,
    s.zischen && 'deesser=i=0.4',
    s.kompressor && 'acompressor=threshold=-20dB:ratio=3:attack=10:release=150:makeup=2',
    s.praesenz && `equalizer=f=3500:t=q:w=1:g=${n(s.praesenz)}`,
  ].filter(Boolean);
  return k.length ? k.join(',') : null;
}

// Musik unter Sprache absenken: Standard an, sobald "klang" im Projekt steht; "ducking": false schaltet ab.
export const mitDucking = (klang) => Boolean(klang) && klang.ducking !== false;
