// Blenden in der Feinschnitt-Vorschau, mit denselben Längen wie blendenPlan im Arbeitsvideo
// (werkzeug/lib/arbeitsvideo.mjs): Schwarz und Weiß mittig auf dem Schnitt über das ganze Bild, am ersten Clip nur
// aus der Farbe heraus; Kreuz, Wisch und Schiebe je eine halbe Blende vor und nach dem Schnitt mit Material aus der
// Quelle, höchstens die halbe Länge der beiden Clips daneben.
const laenge = (s) => s.ende - s.start;
const klemme = (x) => Math.min(1, Math.max(0, x));

// Zustand bei Schnittzeit t, oder null. Für Kreuz, Wisch, Schiebe: p (0 = nur altes Bild, 1 = nur neues), die
// zweite Ebene (andere Seite des Schnitts) mit Clip-Index und Quellzeit, und welche Rolle die Hauptebene hat.
export function blendeBei(segs, clips, t) {
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const b = clips[s.index]?.blende;
    if (!b) continue;
    if (b.art === 'schwarz' || b.art === 'weiss') {
      const farbe = b.art === 'schwarz' ? '#000' : '#fff';
      if (!i) {
        const d = Math.min(b.dauer / 2, laenge(s));
        if (t >= 0 && t < d) return { art: b.art, farbe, deckung: 1 - t / d };
        continue;
      }
      const h = Math.min(b.dauer, laenge(segs[i - 1]), laenge(s)) / 2;
      if (Math.abs(t - s.start) < h) return { art: b.art, farbe, deckung: 1 - Math.abs(t - s.start) / h };
      continue;
    }
    if (!i) continue;
    const h = Math.min(b.dauer / 2, laenge(segs[i - 1]) / 2, laenge(s) / 2);
    if (t < s.start - h || t >= s.start + h) continue;
    const p = klemme((t - (s.start - h)) / (2 * h));
    const vorSchnitt = t < s.start;
    const vor = segs[i - 1];
    // Vor dem Schnitt zeigt die Hauptebene den alten Clip, die zweite den neuen (Quelle vor seinem Anfang), danach umgekehrt.
    return vorSchnitt
      ? { art: b.art, p, haupt: 'aus', zweit: { index: s.index, quelle: s.von - (s.start - t) } }
      : { art: b.art, p, haupt: 'ein', zweit: { index: vor.index, quelle: vor.bis + (t - s.start) } };
  }
  return null;
}

// CSS-Wirkung für eine Ebene in der Rolle ein (neuer Clip) oder aus (alter Clip). oben: die zweite Ebene liegt oben.
// Wisch wie xfade wipeleft (das neue Bild kommt von rechts), Schiebe wie slideleft, je innerhalb der eigenen Fläche.
export function blendeWirkung(art, p, rolle, oben) {
  const pr = (x) => `${(x * 100).toFixed(2)}%`;
  if (art === 'schiebe') {
    return rolle === 'ein'
      ? { verschieben: pr(1 - p), clip: `inset(0 ${pr(1 - p)} 0 0)` }
      : { verschieben: pr(-p), clip: `inset(0 0 0 ${pr(p)})` };
  }
  if (!oben) return {};
  if (art === 'kreuz') return { deckung: rolle === 'ein' ? p : 1 - p };
  if (art === 'wisch') return { clip: rolle === 'ein' ? `inset(0 0 0 ${pr(1 - p)})` : `inset(0 ${pr(p)} 0 0)` };
  return {};
}
