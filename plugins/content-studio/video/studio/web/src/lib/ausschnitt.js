// Ausschnitt pro Clip im Hochformat (Spezifikation Stufe 8). Gleiche Regel im Studio und im Graphen
// (werkzeug/lib/arbeitsvideo.mjs, fuellen): bildfüllend, mal zoom, Lage wie object-position.
const r3 = (x) => Number(Number(x).toFixed(3));
const klemme = (x) => Math.min(1, Math.max(0, x));
const prozent = (x) => `${Math.round(x * 100)}%`;

export const bildGroesse = (format) => (format === '9:16' ? { breite: 1080, hoehe: 1920 } : { breite: 1920, hoehe: 1080 });

// Eigener Wert am Clip, sonst der des Stils; im Stil reel bekommt jeder zweite Clip ohne eigenen Ausschnitt
// zusätzlich wechsel.zoom (harter Punch-in an jedem zweiten Schnitt, Entscheidung 2 im Plan Stufe 8).
export function ausschnittFuer(clip, index, stil) {
  const basis = stil?.kamera?.ausschnitt ?? { x: 0.5, y: 0.5, zoom: 1 };
  if (clip.ausschnitt) return { x: clip.ausschnitt.x, y: clip.ausschnitt.y, zoom: Math.max(1, clip.ausschnitt.zoom ?? 1) };
  const wechsel = stil?.wechsel?.zoom && index % 2 === 1 ? stil.wechsel.zoom : 1;
  return { x: basis.x, y: basis.y, zoom: r3(Math.max(1, (basis.zoom ?? 1) * wechsel)) };
}

// CSS: object-fit cover, object-position x y, transform scale(zoom) mit Ursprung x y. Nachgerechnet: zeigt dieselben
// Pixel wie scale(W·zoom, H·zoom, increase) und crop bei (iw−ow)·x.
export const ausschnittStil = (a) => ({ position: `${prozent(a.x)} ${prozent(a.y)}`, transform: `scale(${a.zoom})`, ursprung: `${prozent(a.x)} ${prozent(a.y)}` });

// Klick bei (u, v) im Vorschaubild der Größe box: dieser Punkt der Quelle soll in die Mitte. Hat eine Achse keinen
// Spielraum (Bild genau so hoch wie die Box, Zoom 1), bleibt ihr Wert.
export function ausschnittFuerKlick({ quelle, box, ausschnitt, klick }) {
  const s = Math.max(box.breite / quelle.breite, box.hoehe / quelle.hoehe);
  const z = ausschnitt.zoom ?? 1;
  const achse = (bild, flaeche, a, u) => {
    const frei = bild - flaeche / z;
    if (frei <= 1e-6) return a;
    const punkt = frei * a + u / z;
    return r3(klemme((punkt - flaeche / (2 * z)) / frei));
  };
  return {
    x: achse(quelle.breite * s, box.breite, ausschnitt.x, klick.u),
    y: achse(quelle.hoehe * s, box.hoehe, ausschnitt.y, klick.v),
    zoom: z,
  };
}
