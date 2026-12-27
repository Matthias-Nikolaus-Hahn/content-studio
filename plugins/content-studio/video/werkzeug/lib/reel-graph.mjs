// Reel-Aufteilungen im Hochformat (docs/video-stil.md, „Reel-Stile im Hochformat“): ffmpeg-Graph für die Stile mit
// stil.reel.aufteilung außer vollbild. Gleiche Maße wie die Musterseite (studio/web/src/teile/ReelBuehne.svelte),
// alle als Anteile von Breite und Höhe. Eingänge: je Spur die aneinandergehängten, ungeschnittenen Stücke
// ([bildschirm], [kamera], [kamera2]). Ergebnis [v]. Texte (Titel, Listenkarte, Untertitel) kommen als Einblendungen.
import { WerkzeugFehler } from './ausgabe.mjs';
import { FPS, fuellen, kreisGraph, rundeEcken } from './arbeitsvideo.mjs';

export const REEL_AUFTEILUNGEN = ['geteilt', 'vordergrund', 'titel', 'ohne-gesicht', 'kreis-hoch', 'interview', 'ecke'];
const gerade = (x) => 2 * Math.round(x / 2);
const n = (x) => Number(Number(x).toFixed(3));
const farbe = (hex) => String(hex ?? '#000000').replace('#', '0x');
const fenster = (s) => `between(t,${n(s.start - 0.5 / FPS)},${n(s.ende - 0.5 / FPS)})`;
const STANDARD = { x: 0.5, y: 0.5, zoom: 1 };
const dunkler = (f) => `colorchannelmixer=rr=${n(f)}:gg=${n(f)}:bb=${n(f)}`;

// Gilt für dieses Projekt die Reel-Aufteilung? Nur im Hochformat und nicht für vollbild (das macht der alte Weg).
export const reelAufteilung = (stil, g) => (stil?.reel && g.hoehe > g.breite && REEL_AUFTEILUNGEN.includes(stil.reel.aufteilung) ? stil.reel : null);

// Welche Spuren der Graph liest: die des Stils, fehlende über stil.ersatz (Interview ohne zweite Kamera).
export function reelSpuren(stil, videos) {
  const namen = [];
  for (const name of stil.spuren ?? []) {
    const da = videos[name] ? name : (videos[stil.ersatz?.[name]] ? stil.ersatz[name] : null);
    if (!da) throw new WerkzeugFehler(`Stil ${stil.stil} braucht die Spur ${name}`, { hinweis: `Spuren des Stils: ${stil.spuren.join(', ')}` });
    if (!namen.includes(da)) namen.push(da);
  }
  return namen;
}

// Jede Spur so oft teilen, wie sie gebraucht wird. benutzt: Liste von Spurnamen in Reihenfolge der Nutzung.
function verteilen(z, benutzt) {
  const zahl = {};
  for (const x of benutzt) zahl[x] = (zahl[x] ?? 0) + 1;
  for (const [x, k] of Object.entries(zahl)) if (k > 1) z.push(`[${x}]split=${k}${Array.from({ length: k }, (_, i) => `[${x}_${i}]`).join('')}`);
  const schon = {};
  return benutzt.map((x) => (zahl[x] > 1 ? `${x}_${(schon[x] = (schon[x] ?? -1) + 1)}` : x));
}

// Fläche der Größe groesse bildfüllend aus [ein]. jeClip: Ausschnitt am Clip gilt (wie hochformatScreencast), sonst standard.
function flaeche(z, { ein, aus, groesse, segs, clips, standard, jeClip = false }) {
  if (!jeClip || !segs.some((s) => clips[s.index].ausschnitt)) {
    z.push(`[${ein}]${fuellen(groesse, standard)}[${aus}]`);
    return;
  }
  z.push(`[${ein}]split=${segs.length}${segs.map((_, i) => `[${aus}q${i}]`).join('')}`);
  z.push(`color=c=black:s=${groesse.breite}x${groesse.hoehe}:r=${FPS}[${aus}g]`);
  let vorher = `${aus}g`;
  segs.forEach((s, i) => {
    const c = clips[s.index].ausschnitt;
    const a = c ? { x: c.x, y: c.y, zoom: Math.max(1, c.zoom ?? 1) } : standard;
    z.push(`[${aus}q${i}]${fuellen(groesse, a)}[${aus}f${i}]`);
    const nach = i === segs.length - 1 ? aus : `${aus}o${i}`;
    z.push(`[${vorher}][${aus}f${i}]overlay=0:0:enable='${fenster(s)}':shortest=1[${nach}]`);
    vorher = nach;
  });
}

const grund = (z, g, hex, label = 'rgrund') => z.push(`color=c=${farbe(hex)}:s=${g.breite}x${g.hoehe}:r=${FPS}[${label}]`);

function geteilt(z, { stil, r, g, segs, clips, spur, interview }) {
  const oben = interview ? 'kamera' : (r.oben ?? 'bildschirm');
  const unten = interview ? 'kamera2' : (oben === 'kamera' ? 'bildschirm' : 'kamera');
  const [lo, lu] = verteilen(z, [spur(oben), spur(unten)]);
  const oh = gerade(g.hoehe * (r.teilung ?? 0.5));
  flaeche(z, { ein: lo, aus: 'ro', groesse: { breite: g.breite, hoehe: oh }, segs, clips, standard: stil[oben]?.ausschnitt ?? STANDARD, jeClip: oben === 'bildschirm' });
  flaeche(z, { ein: lu, aus: 'ru', groesse: { breite: g.breite, hoehe: g.hoehe - oh }, segs, clips, standard: stil[unten]?.ausschnitt ?? STANDARD, jeClip: unten === 'bildschirm' });
  let [to, tu] = ['ro', 'ru'];
  if (interview) {
    // Wer spricht, bleibt hell: clip.sprecher 1 dunkelt unten ab, 2 oben. Ohne Angabe beide hell.
    const f = 1 - (r.leise ?? 0.45);
    const zeit = (wer) => segs.filter((s) => clips[s.index].sprecher === wer).map(fenster).join('+');
    if (zeit(2)) { z.push(`[ro]${dunkler(f)}:enable='${zeit(2)}'[rod]`); to = 'rod'; }
    if (zeit(1)) { z.push(`[ru]${dunkler(f)}:enable='${zeit(1)}'[rud]`); tu = 'rud'; }
  }
  grund(z, g, '#000000');
  const nh = Math.max(2, gerade(g.hoehe * (r.naht ?? 0)));
  const naht = r.naht ? `,drawbox=x=0:y=${oh - nh / 2}:w=iw:h=${nh}:color=${farbe(r.nahtFarbe ?? '#ffffff')}@1:t=fill` : '';
  z.push(`[rgrund][${to}]overlay=0:0:shortest=1[r1]`);
  z.push(`[r1][${tu}]overlay=0:${oh}:shortest=1${naht}[rfertig]`);
}

function vordergrund(z, { stil, r, g, segs, clips, spur }) {
  const p = r.person ?? { breite: 0.92, hoehe: 0.48 };
  const pb = gerade(g.breite * p.breite);
  const ph = gerade(g.hoehe * p.hoehe);
  flaeche(z, { ein: spur('bildschirm'), aus: 'rh', groesse: g, segs, clips, standard: stil.bildschirm?.ausschnitt ?? STANDARD, jeClip: true });
  z.push(`[rh]${dunkler(1 - (r.abdunkeln ?? 0.15))}[rhd]`);
  const a = stil.kamera?.ausschnitt ?? STANDARD;
  z.push(`[${spur('kamera')}]${fuellen({ breite: pb, hoehe: ph }, a)},format=yuva420p[rp]`);
  if (spur('kameramaske') === 'kameramaske') {
    // Echt freigestellt: Personenmaske (Apple Vision) mit demselben Ausschnitt, Kante leicht weich.
    z.push(`[kameramaske]${fuellen({ breite: pb, hoehe: ph }, a)},format=gray,gblur=sigma=${n(Math.max(1, g.breite / 720))}[rpm]`);
    z.push('[rp][rpm]alphamerge=shortest=1[rpa]');
    z.push(`[rhd][rpa]overlay=${(g.breite - pb) / 2}:${g.hoehe - ph}:shortest=1[rfertig]`);
    return;
  }
  // Ohne Maske: Kamera in einer Ellipse mit weicher Kante (wie die Musterseite ohne Maske).
  const d = `hypot((X-${pb / 2})/${n(pb / 2)},(Y-${n(ph * 0.62)})/${n(ph * 0.62)})`;
  z.push(`color=c=black:s=${pb}x${ph}:r=${FPS},format=gray,geq=lum='255*clip((1-${d})/0.36,0,1)',trim=end_frame=1,loop=loop=-1:size=1[rpm]`);
  z.push('[rp][rpm]alphamerge=shortest=1[rpa]');
  z.push(`[rhd][rpa]overlay=${(g.breite - pb) / 2}:${g.hoehe - ph}:shortest=1[rfertig]`);
}

function titel(z, { stil, r, g, spur }) {
  const bh = gerade(g.breite / (r.bild?.verhaeltnis ?? 16 / 9));
  grund(z, g, r.grund ?? '#0e0e10');
  z.push(`[${spur('kamera')}]${fuellen({ breite: g.breite, hoehe: bh }, stil.kamera?.ausschnitt ?? STANDARD)}[rb]`);
  z.push(`[rgrund][rb]overlay=0:${gerade(g.hoehe * (r.bild?.oben ?? 0.33))}:shortest=1[rfertig]`);
}

// Bildmaterial wechselt alle T Sekunden die Stelle (fünf Lagen im Kreis) und fährt dabei langsam hinein.
const LAGEN = [[0.2, 0.25], [0.75, 0.3], [0.5, 0.7], [0.3, 0.6], [0.8, 0.75]];
function ohneGesicht(z, { r, g, spur }) {
  const t = n(r.wechselSekunden ?? 1.6);
  const nr = `mod(floor(t/${t}),${LAGEN.length})`;
  const wahl = (k) => LAGEN.reduceRight((rest, lage, i) => (i === LAGEN.length - 1 ? `${lage[k]}` : `if(eq(${nr},${i}),${lage[k]},${rest})`), '');
  const ch = gerade(g.hoehe * 1.15);
  const cb = gerade((ch * g.breite) / g.hoehe);
  z.push(`[${spur('bildschirm')}]scale=${cb}:${gerade(g.hoehe * 1.4)}:force_original_aspect_ratio=increase,setsar=1,`
    + `crop=${cb}:${ch}:x='(iw-ow)*${wahl(0)}':y='(ih-oh)*${wahl(1)}',`
    + `zoompan=z='1+${n(r.fahrt ?? 0.08)}*(it-${t}*floor(it/${t}))/${t}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${g.breite}x${g.hoehe}:fps=${FPS},`
    + `setsar=1,${dunkler(1 - (r.abdunkeln ?? 0.3))}[rfertig]`);
}

function kreisHoch(z, { stil, r, g, segs, clips, spur }) {
  const f = r.flaeche ?? { oben: 0.14, hoehe: 0.46, radius: 0.03 };
  const fh = gerade(g.hoehe * f.hoehe);
  const kante = n(Math.max(1, (1.5 * g.breite) / 1080));
  grund(z, g, r.grund ?? '#0e0e10');
  flaeche(z, { ein: spur('bildschirm'), aus: 'rf', groesse: { breite: g.breite, hoehe: fh }, segs, clips, standard: stil.bildschirm?.ausschnitt ?? STANDARD, jeClip: true });
  rundeEcken(z, 'rf', 'rfr', g.breite, fh, Math.round((f.radius ?? 0) * g.breite), kante);
  z.push(`[rgrund][rfr]overlay=0:${gerade(g.hoehe * f.oben)}:shortest=1[r1]`);
  const k = r.kreis ?? { groesse: 0.4, mitte_y: 0.7, rand: 0.007 };
  const kreis = {
    groesse: k.groesse, rand_x: 0, rand_y: 0, ecke: 'oben-links', schatten: k.schatten ?? 0,
    rahmen: { breite: k.rand ?? 0.007, farbe: k.randFarbe ?? '#ffffff' }, ausschnitt: stil.kamera?.ausschnitt ?? STANDARD,
  };
  z.push(`[${spur('kamera')}]null[kk]`);
  const { pad, absenken } = kreisGraph(z, kreis, g);
  const d = k.groesse * g.breite;
  z.push(`[r1][kreis]overlay=${Math.round((g.breite - d) / 2) - pad}:${Math.round(g.hoehe * k.mitte_y - d / 2) - pad + absenken}:shortest=1[rfertig]`);
}

function ecke(z, { stil, r, g, segs, clips, spur }) {
  const e = r.ecke ?? { breite: 0.36, hoehe: 0.25, rand_x: 0.05, oben: 0.13, radius: 0.04, rand: 0.006, seite: 'rechts' };
  const eb = gerade(g.breite * e.breite);
  const eh = gerade(g.hoehe * e.hoehe);
  const rand = Math.max(2, gerade(g.breite * (e.rand ?? 0)));
  const rad = Math.round(g.breite * (e.radius ?? 0));
  const kante = n(Math.max(1, (1.5 * g.breite) / 1080));
  flaeche(z, { ein: spur('bildschirm'), aus: 'rh', groesse: g, segs, clips, standard: stil.bildschirm?.ausschnitt ?? STANDARD, jeClip: true });
  z.push(`[${spur('kamera')}]${fuellen({ breite: eb - 2 * rand, hoehe: eh - 2 * rand }, stil.kamera?.ausschnitt ?? STANDARD)}[rei]`);
  rundeEcken(z, 'rei', 'reir', eb - 2 * rand, eh - 2 * rand, Math.max(0, rad - rand), kante);
  z.push(`color=c=${farbe(e.randFarbe ?? '#ffffff')}:s=${eb}x${eh}:r=${FPS}[rer0]`);
  rundeEcken(z, 'rer0', 'rer', eb, eh, rad, kante);
  z.push(`[rer][reir]overlay=${rand}:${rand}:shortest=1[rek]`);
  const x = e.seite === 'links' ? gerade(g.breite * e.rand_x) : g.breite - eb - gerade(g.breite * e.rand_x);
  z.push(`[rh][rek]overlay=${x}:${gerade(g.hoehe * e.oben)}:shortest=1[rfertig]`);
}

// Hängt den Graph der Aufteilung an z an. namen: Spuren, die als [name] bereitliegen (aus reelSpuren).
export function reelGraph(z, { stil, g, segs, clips, namen }) {
  const r = stil.reel;
  const spur = (name) => (namen.includes(name) ? name : stil.ersatz?.[name]);
  const k = { stil, r, g, segs, clips, spur };
  if (r.aufteilung === 'geteilt') geteilt(z, k);
  else if (r.aufteilung === 'interview') geteilt(z, { ...k, interview: true });
  else if (r.aufteilung === 'vordergrund') vordergrund(z, k);
  else if (r.aufteilung === 'titel') titel(z, k);
  else if (r.aufteilung === 'ohne-gesicht') ohneGesicht(z, k);
  else if (r.aufteilung === 'kreis-hoch') kreisHoch(z, k);
  else if (r.aufteilung === 'ecke') ecke(z, k);
  z.push('[rfertig]format=yuv420p[v]');
}
