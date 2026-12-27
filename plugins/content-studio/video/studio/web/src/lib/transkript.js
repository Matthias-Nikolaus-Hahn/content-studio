import { gesamtdauer } from './zeitachse.js';

export const UNSICHER_AB = 0.5;

// Ein Wort ist „drin“, wenn seine Mitte in einem Segment (mit Luft) liegt.
export function istDrin(wort, segs) {
  const mitte = (wort.start + wort.ende) / 2;
  return segs.some((s) => mitte >= s.von && mitte <= s.bis);
}

// Kapitel eines Wortes: das Kapitel des letzten Clips, der in der Quelle vor oder an dem Wort beginnt.
export function gliedern(woerter, liste, segs) {
  const nachEin = [...liste.clips].sort((a, b) => a.ein - b.ein);
  const kapitelVon = new Map(liste.kapitel.map((k) => [k.id, k]));
  const gruppen = [];
  let j = 0;
  woerter.forEach((w, i) => {
    while (j + 1 < nachEin.length && nachEin[j + 1].ein <= w.start) j++;
    const kapitel = kapitelVon.get(nachEin[j]?.kapitel) ?? null;
    if (!gruppen.length || gruppen.at(-1).kapitel?.id !== kapitel?.id) gruppen.push({ kapitel, woerter: [] });
    gruppen.at(-1).woerter.push({
      i, w: w.w, start: w.start, ende: w.ende, drin: istDrin(w, segs), unsicher: typeof w.p === 'number' && w.p < UNSICHER_AB,
    });
  });
  return gruppen;
}

// Letztes Wort, das vor q beginnt, solange q noch in seinem Ende (plus 0,15 s) liegt.
export function wortBei(woerter, q) {
  let lo = 0;
  let hi = woerter.length - 1;
  let treffer = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (woerter[m].start <= q) { treffer = m; lo = m + 1; } else hi = m - 1;
  }
  return treffer >= 0 && q <= woerter[treffer].ende + 0.15 ? treffer : -1;
}

// Klick auf ein Wort: hin zum Wort; ist es herausgeschnitten, zum nächsten Clip danach.
export function sprungZiel(wort, segs) {
  const mitte = (wort.start + wort.ende) / 2;
  const s = segs.find((x) => mitte >= x.von && mitte <= x.bis);
  if (s) return s.start + Math.max(0, wort.start - s.von);
  const danach = segs.filter((x) => x.von >= wort.start).sort((a, b) => a.von - b.von)[0];
  return danach ? danach.start : gesamtdauer(segs);
}
