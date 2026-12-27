// Feinschnitt-Vorschau mit Stil: Lage von Kamera und Bildschirm je Ansicht des laufenden Clips, als CSS in Prozent
// des Bildes (Radien und Rahmen in cqw). Gleiche Formeln wie Abnahme und Arbeitsvideo (stil-ebenen.js, arbeitsvideo.mjs);
// Einblendungen, Fokus und Übergänge bleiben der Abnahme vorbehalten.
import { bildAusschnitt, kastenLage, kastenSeite, kreisLage } from './stil-ebenen.js';

const B = 1920;
const H = 1080;
const px = (x, ganz) => `${(x / ganz) * 100}%`;
const cqw = (x) => `${(x / B) * 100}cqw`;

function box(l, o, b, h, extra = {}) {
  return { left: px(l, B), top: px(o, H), width: px(b, B), height: px(h, H), 'object-fit': 'cover', ...extra };
}
const voll = (fit = 'contain', extra = {}) => ({ left: '0', top: '0', width: '100%', height: '100%', 'object-fit': fit, ...extra });
const mitAusschnitt = (a) => {
  const x = bildAusschnitt(a);
  return { 'object-position': x.position, transform: `scale(${x.zoom})` };
};
const schatten = (s) => `0 1cqw 3cqw rgb(0 0 0 / ${s ?? 0.35})`;

// Rückgabe: { grund, videos: { name: CSS-Objekt | null } }; null heißt ausgeblendet.
export function vorschauLage(stil, clip, namen) {
  const ansicht = clip?.ansicht ?? 'kamera';
  const hat = (n) => namen.includes(n);
  const videos = Object.fromEntries(namen.map((n) => [n, null]));
  const kameraVoll = () => voll('cover', mitAusschnitt(stil?.kamera?.ausschnitt));

  if ((ansicht === 'kasten' || ansicht === 'kasten-frei') && stil?.kasten) {
    const k = stil.kasten;
    const l = kastenLage(k, B, H, kastenSeite(k, clip.ecke));
    if (hat('kamera')) {
      videos.kamera = box(l.kasten.links, l.kasten.oben, l.kasten.breite, l.kasten.hoehe, {
        'border-radius': cqw(l.kasten.radius), 'box-shadow': schatten(k.schatten), ...mitAusschnitt(k.ausschnitt),
      });
    }
    const mitBildschirm = ansicht === 'kasten' && hat('bildschirm');
    if (mitBildschirm) {
      videos.bildschirm = box(l.flaeche.links, l.flaeche.oben, l.flaeche.breite, l.flaeche.hoehe, {
        'border-radius': cqw(l.flaeche.radius), 'box-shadow': schatten(stil.bildschirm?.schatten),
      });
    }
    // Ohne Bildschirm bleibt die Fläche frei für Animationen; ein Umriss zeigt, wo sie liegt.
    const flaeche = mitBildschirm ? null : box(l.flaeche.links, l.flaeche.oben, l.flaeche.breite, l.flaeche.hoehe, { 'border-radius': cqw(l.flaeche.radius) });
    return { grund: k.grund?.farbe ?? '#0e0e10', flaeche, videos };
  }

  if (ansicht === 'bild-in-bild' && hat('kamera') && hat('bildschirm')) {
    videos.bildschirm = voll();
    const k = stil?.kreis;
    if (k) {
      const l = kreisLage(k, B, H, clip.ecke ?? k.ecke);
      videos.kamera = box(l.links, l.oben, l.breite, l.hoehe, {
        'border-radius': l.radius == null ? '50%' : cqw(l.radius), border: `${cqw(l.rand)} solid ${k.rahmen.farbe}`,
        'box-shadow': schatten(k.schatten), 'box-sizing': 'border-box', ...mitAusschnitt(k.ausschnitt),
      });
    } else {
      videos.kamera = { left: '76%', top: '73%', width: '22%', height: 'auto', 'object-fit': 'contain' };
    }
    return { grund: null, videos };
  }

  if (ansicht === 'bildschirm' && hat('bildschirm')) {
    videos.bildschirm = voll();
    return { grund: null, videos };
  }

  // Kamera (und alles, was mit den vorhandenen Spuren nicht geht): die erste passende Spur bildfüllend.
  if (hat('kamera')) videos.kamera = kameraVoll();
  else if (namen[0]) videos[namen[0]] = voll();
  return { grund: null, videos };
}
