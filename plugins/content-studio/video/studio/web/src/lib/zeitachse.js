// Quellzeit q: gemeinsame Achse der Rohaufnahme (ein, aus, Wörter).
// Schnittzeit t: Zeit im geschnittenen Video (Abspielkopf, Zeitleiste).
// Spurzeit: q − versatz der Spur (Video- und Tonelemente, Wellenform).

// Clipfarben nach Kapitel aus studio-stil.md, danach wieder von vorn.
export const FARBEN = [
  { grund: '#2b3266', welle: '#5b6cff' },
  { grund: '#1e3a52', welle: '#4aa8e0' },
  { grund: '#3a2758', welle: '#a463f2' },
  { grund: '#3c4120', welle: '#c2c84a' },
  { grund: '#25401f', welle: '#7cc95a' },
  { grund: '#4a2a2a', welle: '#e07a5f' },
];

export function kapitelFarbe(liste, kapitelId) {
  const i = liste.kapitel.findIndex((k) => k.id === kapitelId);
  const passend = FARBEN.find((f) => f.welle === liste.kapitel[i]?.farbe);
  return passend ?? FARBEN[Math.max(0, i) % FARBEN.length];
}

// Luft reicht höchstens bis zur Mitte der Lücke zum Nachbarn in der Quelle; an Teilungsstellen (Lücke 0)
// gibt es also keine. Sonst liefe dasselbe Stück doppelt (Befund der Abschlussprüfung, 18.11.2026).
export function wirksam(clip, dauer, clips = []) {
  let von = Math.max(0, clip.ein - clip.luftVorMs / 1000);
  let bis = Math.min(dauer, clip.aus + clip.luftNachMs / 1000);
  for (const d of clips) {
    if (d === clip) continue;
    if (d.aus <= clip.ein + 1e-6) von = Math.max(von, (d.aus + clip.ein) / 2);
    if (d.ein >= clip.aus - 1e-6) bis = Math.min(bis, (clip.aus + d.ein) / 2);
  }
  return { von, bis };
}

export function segmente(liste, dauer) {
  let start = 0;
  return liste.clips.map((clip, index) => {
    const { von, bis } = wirksam(clip, dauer, liste.clips);
    const seg = { id: clip.id, index, kapitel: clip.kapitel, von, bis, start, ende: start + (bis - von) };
    start = seg.ende;
    return seg;
  });
}

// Gerendertes Video (Arbeitsvideo, Endfassung) besteht aus ganzen Bildern. Jedes Segment bekommt seine Bildzahl,
// Schnittzeiten liegen auf dem Raster; so laufen Ton und Bild auch über viele kurze Clips nicht auseinander
// (offener Punkt aus Stufe 7). Quellzeiten von und bis bleiben, wie sie sind.
export function rastern(segs, fps = 30) {
  let bild = 0;
  return segs.map((s) => {
    const bilder = Math.max(1, Math.round((s.bis - s.von) * fps));
    const seg = { ...s, bilder, start: bild / fps, ende: (bild + bilder) / fps };
    bild += bilder;
    return seg;
  });
}

export const gesamtdauer = (segs) => (segs.length ? segs.at(-1).ende : 0);

export function segmentIndexBei(segs, t) {
  if (!segs.length) return -1;
  for (let i = 0; i < segs.length; i++) if (t < segs[i].ende) return i;
  return segs.length - 1;
}

export function schnittZuQuelle(segs, t) {
  const index = segmentIndexBei(segs, t);
  if (index < 0) return null;
  const s = segs[index];
  return { index, quelle: Math.min(s.bis, s.von + Math.max(0, t - s.start)) };
}

export function quelleZuSchnitt(segs, q) {
  const s = segs.find((x) => q >= x.von && q <= x.bis);
  return s ? s.start + (q - s.von) : null;
}

// Was der Spieler tun soll, wenn die Quellzeit q in Segment `index` erreicht ist.
export function naechsterSchritt(segs, index, q, toleranz = 0.02) {
  const s = segs[index];
  if (!s) return { art: 'ende' };
  if (q < s.bis - toleranz) return { art: 'weiter' };
  if (index + 1 >= segs.length) return { art: 'ende' };
  return { art: 'springen', index: index + 1, quelle: segs[index + 1].von };
}

export const spurZeit = (q, versatz = 0) => q - versatz;

export function zeitText(t, { hundertstel = true } = {}) {
  const h = Math.floor(Math.max(0, t) * 100 + 1e-6);
  const zwei = (n) => String(n).padStart(2, '0');
  const m = Math.floor(h / 6000);
  const s = Math.floor(h / 100) % 60;
  return hundertstel ? `${zwei(m)}:${zwei(s)}.${zwei(h % 100)}` : `${zwei(m)}:${zwei(s)}`;
}

// Abstand der Linealstriche: der kleinste, bei dem zwei Striche mindestens `mindestPx` auseinander liegen.
export function linealAbstand(pxProSekunde, mindestPx = 60) {
  return [1, 2, 5, 10, 15, 30, 60, 120, 300].find((s) => s * pxProSekunde >= mindestPx) ?? 600;
}
