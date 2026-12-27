// Lage der Stil-Ebenen in Pixeln für ein Bild der Größe breite × hoehe. Werte in stil.json sind Anteile von
// Bildbreite B und Bildhöhe H (video-stil.md), damit sie für jede Auflösung gelten. Genutzt von der Musterseite
// der Stile (Stufe 5) und der Abnahme (Stufe 6); ffmpeg rechnet in Stufe 7 mit denselben Formeln.
const r = (x) => Math.round(x);

// form "kreis" (Standard) oder "kasten": Kamera als Rechteck mit runden Ecken (kreis.kasten: breite, verhaeltnis, radius).
export function kreisLage(kreis, breite, hoehe, ecke = kreis.ecke) {
  const kasten = kreis.form === 'kasten';
  const b = kasten ? 2 * Math.round(((kreis.kasten?.breite ?? 0.26) * breite) / 2) : kreis.groesse * breite;
  const h = kasten ? 2 * Math.round(b / (kreis.kasten?.verhaeltnis ?? 16 / 9) / 2) : b;
  const rechts = ecke.endsWith('rechts');
  const unten = ecke.startsWith('unten');
  return {
    links: r(rechts ? breite - kreis.rand_x * breite - b : kreis.rand_x * breite),
    oben: r(unten ? hoehe - kreis.rand_y * hoehe - h : kreis.rand_y * hoehe),
    durchmesser: r(b),
    breite: r(b),
    hoehe: r(h),
    radius: kasten ? r((kreis.kasten?.radius ?? 0.012) * breite) : null,
    rand: Math.max(1, r(kreis.rahmen.breite * breite)),
  };
}

export function bildAusschnitt(ausschnitt = { x: 0.5, y: 0.5, zoom: 1 }) {
  return { position: `${r(ausschnitt.x * 100)}% ${r(ausschnitt.y * 100)}%`, zoom: ausschnitt.zoom ?? 1 };
}

// Der Bildschirm wird um die Mitte des Bereichs gezoomt; „gezoomt“ ist die Lage des Bereichs danach.
export function fokusLage(bereich, fokus, breite, hoehe) {
  const z = fokus.zoom ?? 1;
  const cx = (bereich.x + bereich.b / 2) * breite;
  const cy = (bereich.y + bereich.h / 2) * hoehe;
  const b = bereich.b * breite;
  const h = bereich.h * hoehe;
  return {
    links: r(bereich.x * breite),
    oben: r(bereich.y * hoehe),
    breite: r(b),
    hoehe: r(h),
    gezoomt: { links: r(cx - (b * z) / 2), oben: r(cy - (h * z) / 2), breite: r(b * z), hoehe: r(h * z) },
    ursprung: `${r((cx / breite) * 100)}% ${r((cy / hoehe) * 100)}%`,
    rand: Math.max(1, r(fokus.rahmen.breite * breite)),
    radius: r(fokus.rahmen.radius * breite),
  };
}

// Stil kamera-kasten: Kamera als Hochkant-Kasten mit runden Ecken links oder rechts, daneben die freie Fläche
// für Animationen. seite: 'links' oder 'rechts' (aus dem Feld ecke am Clip: endet auf links oder rechts).
const g2 = (x) => 2 * Math.round(x / 2);
export const kastenSeite = (kasten, ecke) => (ecke ? (ecke.endsWith('rechts') ? 'rechts' : 'links') : (kasten.seite ?? 'links'));

export function kastenLage(kasten, breite, hoehe, seite = kasten.seite ?? 'links') {
  const kb = g2(kasten.breite * breite);
  const kh = g2(kasten.hoehe * hoehe);
  const rand = g2(kasten.rand_x * breite);
  const abstand = g2((kasten.flaeche?.abstand ?? 0.04) * breite);
  const randY = g2((kasten.flaeche?.rand_y ?? 0.12) * hoehe);
  const fb = breite - 2 * rand - kb - abstand;
  const links = seite === 'rechts';
  return {
    kasten: { links: links ? breite - rand - kb : rand, oben: g2((hoehe - kh) / 2), breite: kb, hoehe: kh, radius: r(kasten.radius * breite) },
    flaeche: {
      links: links ? rand : rand + kb + abstand, oben: randY, breite: fb, hoehe: hoehe - 2 * randY,
      radius: r((kasten.flaeche?.radius ?? kasten.radius) * breite),
    },
  };
}

