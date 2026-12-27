import { t } from './sprache.js';
// Feinschnitt-Vorschau: nur die Rohebenen (studio-stil.md). Bildschirm hinten, Kamera als Rechteck
// unten rechts; mit nur einer Videospur diese bildfüllend. Der Kamerakreis gehört zum Videostil (Stufe 6).
export const ANSICHTEN = ['kamera', 'bildschirm', 'bild-in-bild'];

export function ebenen(projekt) {
  const videos = projekt.proxy?.videos ?? {};
  const spur = (name) => projekt.spuren.find((s) => s.name === name);
  const ebene = (name, rolle) => ({
    name, rolle, datei: videos[name], versatz: spur(name)?.versatz ?? 0, dauer: spur(name)?.dauer ?? projekt.dauer,
  });
  if (videos.bildschirm && videos.kamera) return [ebene('bildschirm', 'hinten'), ebene('kamera', 'ecke')];
  const erste = Object.keys(videos)[0];
  return erste ? [ebene(erste, 'voll')] : [];
}

export function sichtbarBei(ebene, q) {
  const z = q - ebene.versatz;
  return z >= 0 && z <= ebene.dauer;
}

// Proxys sind höchstens 1920 × 1080 bzw. 1080 × 1920 (Stufe 1, proxyFilter).
export function aufloesungsHinweis(projekt) {
  const groesste = projekt.spuren.filter((s) => s.video)
    .sort((a, b) => b.video.breite * b.video.hoehe - a.video.breite * a.video.hoehe)[0];
  if (!groesste) return t('Vorschau');
  const { breite, hoehe, hochformat } = groesste.video;
  const p = Math.min(hochformat ? breite : hoehe, 1080);
  return t('Vorschau {p}p · Export in Originalqualität ({breite} × {hoehe})', { p, breite, hoehe });
}

// Gleiche Regel wie erlaubteAnsichten in werkzeug/lib/schnitt.mjs (das Modul nutzt node:path und läuft nicht im Browser).
export const ANSICHTEN_QUER = ['kasten-frei', 'kasten', 'bild-in-bild', 'kamera', 'bildschirm'];
export function ansichtenFuer(projekt) {
  const namen = (projekt.spuren ?? []).filter((s) => s.video).map((s) => s.name);
  const quer = projekt.format !== '9:16';
  if (quer && namen.includes('kamera') && namen.includes('bildschirm')) return ANSICHTEN_QUER;
  if (namen.includes('kamera') && namen.includes('bildschirm')) return ANSICHTEN;
  if (quer && namen.includes('kamera')) return ['kamera', 'kasten'];
  return [namen[0] ?? 'kamera'];
}

// Namen im Auswahlfeld: so heißen die Videostile, deren Ansicht der Clip zeigt.
export function ansichtText(ansicht, projekt) {
  const screencast = ansichtenFuer(projekt).includes('kasten-frei');
  const text = {
    'kasten-frei': t('Kasten'), kasten: screencast ? t('Kasten + Screen') : t('Kasten'),
    'bild-in-bild': t('Kreis'), kamera: t('Sprecher'), bildschirm: t('Bildschirm'),
  };
  return text[ansicht] ?? ansicht;
}
