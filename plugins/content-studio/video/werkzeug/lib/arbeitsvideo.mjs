// Arbeitsvideo (Spezifikation Phase 5, video-stil.md): Feinschnitt aus den Proxys mit dem Videostil, für die Abnahme.
// Seit Stufe 7 rechnet derselbe Graph die Endfassung: aus den Originalspuren in Zielgröße (quelle 'original').
// Gleiche Zeitachse wie das Studio (segmente), gleiche Kreislage wie die Musterseite (kreisLage).
import { WerkzeugFehler } from './ausgabe.mjs';
import { ECKEN } from './schnitt.mjs';
import { gesamtdauer, quelleZuSchnitt, rastern, segmente } from '../../studio/web/src/lib/zeitachse.js';
import path from 'node:path';
import { kastenLage, kastenSeite, kreisLage } from '../../studio/web/src/lib/stil-ebenen.js';
import { datenOrdner } from './einstellungen.mjs';
import { ausschnittFuer } from '../../studio/web/src/lib/ausschnitt.js';
import { zoomAusdruckJe, zoomFenster } from './maus.mjs';
import { farbGraph } from './farbe.mjs';
import { sprachKette } from './klang.mjs';
import { reelAufteilung, reelGraph, reelSpuren } from './reel-graph.mjs';

export { ausschnittFuer };

export const BREITE = 1920;
export const HOEHE = 1080;
export const FPS = 30;
export const formatGroesse = (format) => (format === '9:16' ? { breite: 1080, hoehe: 1920 } : { breite: BREITE, hoehe: HOEHE });
const gerade = (x) => 2 * Math.round(x / 2);
const BLENDE = 0.03;                     // 30 ms gegen Knackser an jedem Schnitt (wie video-use)
const n = (x) => Number(Number(x).toFixed(3));
// Bildfüllend mit Ausschnitt: erst so groß skalieren, dass das Bild mal zoom die Fläche deckt, dann zuschneiden.
// x und y wirken wie object-position im Studio (gleiche Formel, studio/web/src/lib/ausschnitt.js).
export const fuellen = (g, a) => `scale=${gerade(g.breite * a.zoom)}:${gerade(g.hoehe * a.zoom)}:force_original_aspect_ratio=increase,`
  + `crop=${g.breite}:${g.hoehe}:x='(iw-ow)*${n(a.x)}':y='(ih-oh)*${n(a.y)}',setsar=1`;
export const einpassen = (g) => `scale=${g.breite}:${g.hoehe}:force_original_aspect_ratio=decrease,pad=${g.breite}:${g.hoehe}:(ow-iw)/2:(oh-ih)/2,setsar=1`;
// Zeitfenster eines Segments für enable: Grenzen ein halbes Bild vor den Schnitt gelegt. Seit dem Raster liegen Schnitte
// genau auf Bildzeiten; mit gerundeten Grenzen bekam sonst etwa jeder dritte Schnitt ein Bild der falschen Ansicht
// (Prüfung Stufe 8, Befund 2).
const fenster = (s) => `between(t,${n(s.start - 0.5 / FPS)},${n(s.ende - 0.5 / FPS)})`;
const farbe = (hex) => String(hex).replace('#', '0x');

// Fenster mit weicher Fahrt hinein und hinaus; Summe, weil sich Fenster nicht überlappen sollen.
function rampe(fenster, fahrt) {
  const f = n(Math.max(0.05, fahrt));
  return fenster.map((w) => `clip((it-${n(w.start)})/${f},0,1)*clip((${n(w.ende)}-it)/${f},0,1)`).join('+');
}

// zoompan-Ausdrücke: Zoom von basis auf ziel in jedem Fenster, Mitte je Fenster, sonst mitte.
export function zoomAusdruck(fenster, { basis = 1, ziel, fahrt, mitte = [0.5, 0.5] }) {
  if (!fenster.length) return null;
  const achse = (i) => fenster.reduceRight(
    (rest, w) => `if(between(it,${n(w.start)},${n(w.ende)}),${n(w.mitte[i])},${rest})`, String(n(mitte[i])),
  );
  return {
    z: `${n(basis)}+${n(ziel - basis)}*(${rampe(fenster, fahrt)})`,
    x: `clip(iw*${achse(0)}-iw/zoom/2,0,iw-iw/zoom)`,
    y: `clip(ih*${achse(1)}-ih/zoom/2,0,ih-ih/zoom)`,
  };
}

// Der Fokusrahmen liegt über dem schon gezoomten Bildschirm. Darum den Bereich (Anteile der Quelle)
// so umrechnen wie zoompan: Ausschnitt 1/zoom um die Mitte, am Rand begrenzt, dann mal zoom.
export function fokusImBild({ x, y, b, h }, zoom) {
  const z = Number(zoom) || 1;
  const achse = (start, laenge) => {
    const links = Math.min(Math.max(start + laenge / 2 - 1 / (2 * z), 0), 1 - 1 / z);
    return [n((start - links) * z), n(laenge * z)];
  };
  const [nx, nb] = achse(Number(x), Number(b));
  const [ny, nh] = achse(Number(y), Number(h));
  return { x: nx, y: ny, b: nb, h: nh };
}

const zoompan = (a, g) => `zoompan=z='${a.z}':x='${a.x}':y='${a.y}':d=1:s=${g.breite}x${g.hoehe}:fps=${FPS}`;

// Fokus und Punch-in stehen als Einblendungen in einblendungen.json (Schnittzeit).
export function effekteAus(einblendungen = []) {
  const fenster = (e) => ({ start: e.start, ende: e.start + e.dauer });
  return {
    fokusse: einblendungen.filter((e) => e.baustein === 'fokusrahmen').map((e) => {
      const b = e.werte ?? {};
      return { ...fenster(e), mitte: [Number(b.x) + Number(b.b) / 2, Number(b.y) + Number(b.h) / 2] };
    }),
    punchIns: einblendungen.filter((e) => e.baustein === 'punch-in').map(fenster),
  };
}

function zeitraum(segs, clips, ansichten) {
  const teile = segs.filter((s) => ansichten.includes(clips[s.index].ansicht)).map((s) => `${fenster(s)}`);
  return teile.length ? teile.join('+') : null;
}

// Welche Dateien der Graph liest: Proxys fürs Arbeitsvideo, Originalspuren für die Endfassung.
export function spurDateien(projekt, quelle = 'proxy') {
  if (quelle === 'original') {
    const ohneKopie = (projekt.spuren ?? []).find((s) => s.video?.hdr && !s.sdr);
    if (ohneKopie) {
      throw new WerkzeugFehler(`Spur ${ohneKopie.name} ist HDR, aber es gibt keine SDR-Kopie`, {
        hinweis: 'node werkzeug/cli.mjs proxy --projekt <ordner> --neu legt sie an (sonst wird das Bild flau)',
      });
    }
    const videos = Object.fromEntries((projekt.spuren ?? []).filter((s) => s.video).map((s) => [s.name, s.maus ?? s.sdr ?? s.datei]));
    const ton = (projekt.spuren ?? []).find((s) => s.name === projekt.hauptton)?.datei;
    if (!ton) throw new WerkzeugFehler(`Tonspur ${projekt.hauptton} fehlt in projekt.json`, { hinweis: 'Feld hauptton und spuren in projekt.json prüfen' });
    return { videos, ton };
  }
  return { videos: projekt.proxy?.videos ?? {}, ton: projekt.proxy?.ton };
}

// Ein Stück einer Spur für ein Segment. Quellzeit minus Versatz ist die Zeit in der Spurdatei. Fehlt dort Material
// (Clip beginnt vor der Spur oder endet nach ihr), wird aufgefüllt: Bild mit dem ersten oder letzten Bild, Ton mit Stille.
// So bleiben alle Spuren gleich lang und Mund und Ton synchron (offener Punkt aus Stufe 6).
function stueck({ eingang, s, versatz, dauerSpur, label, ton = false, nach = '' }) {
  const von = s.von - versatz;
  const bis = s.bis - versatz;
  const ende = Number.isFinite(dauerSpur) ? dauerSpur : Infinity;
  if (bis <= 0 || von >= ende) {
    throw new WerkzeugFehler(`Clip ${s.id} liegt außerhalb der Spur (Versatz ${n(versatz)} s)`, {
      hinweis: 'Clip im Studio verschieben oder löschen; diese Spur hat dort kein Material',
    });
  }
  const vorne = n(Math.max(0, -von));
  const hinten = n(Math.max(0, bis - ende));
  const trim = `trim=start=${n(Math.max(0, von))}:end=${n(Math.min(bis, ende))}`;
  const laenge = n(s.bilder / FPS);
  if (!ton) {
    const pad = [vorne && `tpad=start_duration=${vorne}:start_mode=clone`, hinten && `tpad=stop_duration=${hinten}:stop_mode=clone`];
    // Zwei Bilder Reserve anhängen, dann auf genau s.bilder kürzen: jedes Stück hat dieselbe Bildzahl wie im Raster.
    const genau = `tpad=stop_mode=clone:stop_duration=${n(2 / FPS)},trim=end_frame=${s.bilder}`;
    return `${[`[${eingang}:v]${trim}`, 'setpts=PTS-STARTPTS', `fps=${FPS}`, 'setsar=1', ...pad.filter(Boolean), genau, nach].filter(Boolean).join(',')}[${label}]`;
  }
  const pad = [vorne && `adelay=${Math.round(vorne * 1000)}:all=1`, hinten && `apad=pad_dur=${hinten}`];
  // Auf die Abtastung genau: bei 48 kHz sind es 1600 Werte je Bild (Prüfung Stufe 8, Befund 7).
  const werte = s.bilder * (48000 / FPS);
  return `${[`[${eingang}:a]a${trim}`, 'asetpts=PTS-STARTPTS', ...pad.filter(Boolean), `aresample=48000,apad=whole_len=${werte},atrim=end_sample=${werte}`,
    `afade=t=in:d=${BLENDE}`, `afade=t=out:st=${n(Math.max(0, laenge - BLENDE))}:d=${BLENDE}`].join(',')}[${label}]`;
}

// Kamera als Kreis (oder Kasten mit runden Ecken, kreis.form) aus [kk]: weiche Kante, Rand als zweite Form,
// Schatten weich darunter (video-stil.md). Ergebnis [kreis]; die Form liegt darin bei (pad, pad − absenken).
export function kreisGraph(z, k, g) {
  const lage = kreisLage(k, g.breite, g.hoehe);
  const kasten = k.form === 'kasten';
  const b = lage.breite;
  const h = lage.hoehe;
  const ib = b - 2 * lage.rand;
  const ih = h - 2 * lage.rand;
  const kante = n(Math.max(1, (1.5 * g.breite) / BREITE));
  const a = k.ausschnitt ?? { x: 0.5, y: 0.5, zoom: 1 };
  const kreisFormel = (r, staerke = 1) => `${n(255 * staerke)}*clip((${n(r)}-hypot(X-W/2+0.5,Y-H/2+0.5))/${kante}+0.5,0,1)`;
  // Alpha der Form in einer Fläche: Kreis um die Mitte oder Rechteck bw × bh mit Radius rad ab (dx, dy).
  const form = (bw, bh, rad, { dx = 0, dy = 0, staerke = 1 } = {}) => (kasten
    ? eckenFormel(bw, bh, rad, kante, { dx, dy, staerke }) : kreisFormel(bw / 2, staerke));
  const maske = (f) => `geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='${f}'`;
  // Maske, Ring und Schatten ändern sich nie: ein Bild rechnen und wiederholen (geq je Bild kostete beim
  // Durchlauf der Profiling-Aufnahme rund 80 s auf 1:31, Prüfung Stufe 7).
  const einmal = 'trim=end_frame=1,loop=loop=-1:size=1';
  const radInnen = Math.max(0, (lage.radius ?? 0) - lage.rand);
  z.push(`color=c=black:s=${ib}x${ih}:r=${FPS},format=gray,geq=lum='${form(ib, ih, radInnen)}',${einmal}[kmaske]`);
  const seite = kasten ? `iw/${n(a.zoom)}` : `min(iw,ih)/${n(a.zoom)}`;
  const hoch = kasten ? `iw/${n(a.zoom)}*${n(ih / ib)}` : seite;
  z.push(`[kk]crop=w='min(iw,${seite})':h='min(ih,${hoch})':x='clip(iw*${n(a.x)}-ow/2,0,iw-ow)':y='clip(ih*${n(a.y)}-oh/2,0,ih-oh)',`
    + `scale=${ib}:${ih},setsar=1,format=yuva420p[kroh]`);
  z.push('[kroh][kmaske]alphamerge=shortest=1[kinnen]');
  z.push(`color=c=${farbe(k.rahmen.farbe)}:s=${b}x${h}:r=${FPS},format=yuva420p,${maske(form(b, h, lage.radius ?? 0))},${einmal}[ring]`);
  z.push(`[ring][kinnen]overlay=${lage.rand}:${lage.rand}:shortest=1[kreisring]`);
  const schatten = Number(k.schatten) || 0;
  if (!schatten) {
    z.push('[kreisring]null[kreis]');
    return { pad: 0, absenken: 0 };
  }
  const pad = Math.round(0.012 * g.breite);
  const absenken = Math.round(0.003 * g.breite);
  const sf = kasten ? form(b, h, lage.radius ?? 0, { dx: pad, dy: pad, staerke: schatten }) : kreisFormel(b / 2, schatten);
  z.push(`color=c=black:s=${b + 2 * pad}x${h + 2 * pad}:r=${FPS},format=yuva420p,${maske(sf)},gblur=sigma=${n(pad / 2)},${einmal}[schatten]`);
  z.push(`[schatten][kreisring]overlay=${pad}:${pad - absenken}:shortest=1[kreis]`);
  return { pad, absenken };
}

// Weiche runde Ecken für ein Rechteck b × h mit Radius rad, verschoben um (dx, dy) in einer größeren Fläche.
function eckenFormel(b, h, rad, kante, { dx = 0, dy = 0, staerke = 1 } = {}) {
  const ax = `max(max(${n(rad)}-(X-${dx})-0.5,(X-${dx})+0.5-${n(b - rad)}),0)`;
  const ay = `max(max(${n(rad)}-(Y-${dy})-0.5,(Y-${dy})+0.5-${n(h - rad)}),0)`;
  const innen = `min(min(X-${dx}+0.5,${n(b)}-(X-${dx})-0.5),min(Y-${dy}+0.5,${n(h)}-(Y-${dy})-0.5))`;
  return `${n(255 * staerke)}*clip((${n(rad)}-hypot(${ax},${ay}))/${kante}+0.5,0,1)*clip(${innen}/${kante}+0.5,0,1)`;
}
const EINMAL = 'trim=end_frame=1,loop=loop=-1:size=1';

// Stück [ein] mit runden Ecken versehen (Maske einmal gerechnet), Ergebnis [aus] mit Alpha.
export function rundeEcken(z, ein, aus, b, h, rad, kante) {
  z.push(`color=c=black:s=${b}x${h}:r=${FPS},format=gray,geq=lum='${eckenFormel(b, h, rad, kante)}',${EINMAL}[${aus}m]`);
  z.push(`[${ein}]format=yuva420p[${aus}r]`);
  z.push(`[${aus}r][${aus}m]alphamerge=shortest=1[${aus}]`);
}

// Übergänge zwischen Kasten und Vollbild (Stil kamera-kasten): am Anfang eines Kamera-Clips nach einem Kasten-Clip
// wächst der Kasten zum Vollbild (auf), am Anfang eines Kasten-Clips nach einem Kamera-Clip schrumpft das Vollbild
// zum Kasten (zu). Dauer kasten.uebergang Sekunden, höchstens so lang wie der Clip; 0 schaltet sie ab.
const KASTEN_ANSICHTEN = ['kasten', 'kasten-frei'];
export function kastenUebergaenge(segs, clips, kasten) {
  const dauer = Number(kasten?.uebergang ?? 1.2);
  if (!dauer) return [];
  const liste = [];
  segs.forEach((s, i) => {
    if (!i) return;
    const vor = clips[segs[i - 1].index];
    const jetzt = clips[s.index];
    const d = n(Math.min(dauer, s.ende - s.start));
    if (KASTEN_ANSICHTEN.includes(vor.ansicht) && jetzt.ansicht === 'kamera') liste.push({ start: n(s.start), dauer: d, richtung: 'auf', seite: kastenSeite(kasten, vor.ecke), bildschirm: vor.ansicht === 'kasten' });
    if (vor.ansicht === 'kamera' && KASTEN_ANSICHTEN.includes(jetzt.ansicht)) liste.push({ start: n(s.start), dauer: d, richtung: 'zu', seite: kastenSeite(kasten, jetzt.ecke), bildschirm: jetzt.ansicht === 'kasten' });
  });
  return liste;
}

// Kamera-Clips ohne den Teil, in dem der Übergang auf läuft (dort liegt die animierte Ebene über dem Grund).
function kameraZeitOhneUebergang(segs, clips, ue) {
  const teile = segs.filter((s) => clips[s.index].ansicht === 'kamera').map((s) => {
    const u = ue.find((x) => x.richtung === 'auf' && x.start === n(s.start));
    return u && u.dauer >= s.ende - s.start ? null : fenster({ start: s.start + (u?.dauer ?? 0), ende: s.ende });
  }).filter(Boolean);
  return teile.length ? teile.join('+') : null;
}

// Die animierte Ebene je Übergang: Kamerabild (bildfüllend aus [ein]) wird von der Kasten-Füllung auf Vollbild skaliert
// und verschoben, die Maske ist ein Rechteck vom Kasten bis etwas über den Bildrand, mit weich gerundeten Ecken
// (Weichzeichnen und wieder hart ziehen). Weicher Verlauf (smoothstep). Legt [aus] über [basis].
function uebergangGraph(z, { ue, stil, g, ein, basis, aus }) {
  if (!ue.length) {
    z.push(`[${ein}]nullsink`);
    z.push(`[${basis}]null[${aus}]`);
    return;
  }
  const k = stil.kasten;
  const a = k.ausschnitt ?? { x: 0.5, y: 0.42, zoom: 1 };
  const B = g.breite;
  const H = g.hoehe;
  z.push(ue.length > 1 ? `[${ein}]split=${ue.length}${ue.map((_, i) => `[ue${i}]`).join('')}` : `[${ein}]null[ue0]`);
  let vorher = basis;
  ue.forEach((u, i) => {
    const r0 = kastenLage(k, B, H, u.seite).kasten;
    const m = 2 * r0.radius + 4;
    const s0 = Math.max(r0.breite / B, r0.hoehe / H) * (a.zoom ?? 1);
    const o0 = { x: r0.links - (B * s0 - r0.breite) * a.x, y: r0.oben - (H * s0 - r0.hoehe) * a.y };
    const D = u.dauer;
    const glatt = `(clip(t/${D},0,1)*clip(t/${D},0,1)*(3-2*clip(t/${D},0,1)))`;
    const p = u.richtung === 'auf' ? glatt : `(1-${glatt})`;
    const lerp = (von, bis) => `(${n(von)}+(${n(bis - von)})*${p})`;
    const ger = (x) => `2*trunc(${x}/2)`;
    const L = `u${i}`;
    z.push(`[ue${i}]trim=start=${u.start}:end=${n(u.start + D)},setpts=PTS-STARTPTS,`
      + `scale=w='${ger(`${B}*${lerp(s0, 1)}`)}':h='${ger(`${H}*${lerp(s0, 1)}`)}':eval=frame[${L}s]`);
    z.push(`color=c=black:s=${B}x${H}:r=${FPS}:d=${D}[${L}l]`);
    z.push(`[${L}l][${L}s]overlay=x='${lerp(o0.x, 0)}':y='${lerp(o0.y, 0)}':eval=frame,format=yuva420p[${L}i]`);
    z.push(`color=c=white:s=16x16:r=${FPS}:d=${D},format=gray,`
      + `scale=w='${ger(lerp(r0.breite, B + 2 * m))}':h='${ger(lerp(r0.hoehe, H + 2 * m))}':eval=frame[${L}r]`);
    z.push(`color=c=black:s=${B}x${H}:r=${FPS}:d=${D},format=gray[${L}g]`);
    z.push(`[${L}g][${L}r]overlay=x='${lerp(r0.links, -m)}':y='${lerp(r0.oben, -m)}':eval=frame,format=gray,`
      + `gblur=sigma=${n(r0.radius * 0.6)},lut=y='clip((val-128)*5+128,0,255)'[${L}m]`);
    z.push(`[${L}i][${L}m]alphamerge,setpts=PTS+${u.start}/TB[${L}]`);
    const nach = i === ue.length - 1 ? aus : `ux${i}`;
    z.push(`[${vorher}][${L}]overlay=0:0:eof_action=pass[${nach}]`);
    vorher = nach;
  });
}

// Stil kamera-kasten (16:9, nur Kamera): in Clips mit Ansicht kasten eigener Grund, Kamera als Hochkant-Kasten mit
// runden Ecken links oder rechts, daneben eine freie Fläche für Animationen.
// Erwartet [b1] (Kamera bildfüllend) und [kk] (Kamera), endet mit [b3].
function kastenGraph(z, { stil, g, segs, clips, grundNr, ue = [], ein = 'b1', aus = 'b3' }) {
  const k = stil.kasten;
  const seiteVon = (s) => kastenSeite(k, clips[s.index].ecke);
  const art = (s) => clips[s.index].ansicht;
  const kSegs = segs.filter((s) => KASTEN_ANSICHTEN.includes(art(s)));
  if (!kSegs.length) {
    z.push('[kk]nullsink');
    z.push(`[${ein}]null[${aus}]`);
    return;
  }
  const zeit = (liste) => liste.map((s) => fenster(s)).join('+');
  const kante = n(Math.max(1, (1.5 * g.breite) / BREITE));
  const lage = { links: kastenLage(k, g.breite, g.hoehe, 'links'), rechts: kastenLage(k, g.breite, g.hoehe, 'rechts') };
  const seiten = ['links', 'rechts'].filter((sei) => kSegs.some((s) => seiteVon(s) === sei));

  // Grund über das Kamerabild legen, wo der Kasten gilt.
  const gr = k.grund ?? {};
  if (grundNr !== null) z.push(`[${grundNr}:v]${fuellen(g, { x: 0.5, y: 0.5, zoom: 1 })},format=yuv420p,${EINMAL},fps=${FPS}[kgrund]`);
  else z.push(`color=c=${farbe(gr.farbe ?? '#0e0e10')}:s=${g.breite}x${g.hoehe}:r=${FPS}[kgrund]`);
  let vorher = 'kx0';
  const aufZeit = ue.filter((u) => u.richtung === 'auf').map((u) => `between(t,${n(u.start - 0.5 / FPS)},${n(u.start + u.dauer - 0.5 / FPS)})`);
  z.push(`[${ein}][kgrund]overlay=0:0:enable='${[zeit(kSegs), ...aufZeit].join('+')}':shortest=1[${vorher}]`);

  // Kamera-Kasten mit runden Ecken und weichem Schatten.
  const ka = lage.links.kasten;
  z.push(`[kk]${fuellen({ breite: ka.breite, hoehe: ka.hoehe }, k.ausschnitt ?? { x: 0.5, y: 0.42, zoom: 1 })}[kkf]`);
  rundeEcken(z, 'kkf', 'kkr', ka.breite, ka.hoehe, ka.radius, kante);
  const schatten = Number(k.schatten) || 0;
  let pad = 0;
  let absenken = 0;
  if (schatten) {
    pad = Math.round(0.012 * g.breite);
    absenken = Math.round(0.004 * g.breite);
    const sb = ka.breite + 2 * pad;
    const sh = ka.hoehe + 2 * pad;
    z.push(`color=c=black:s=${sb}x${sh}:r=${FPS},format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='${eckenFormel(ka.breite, ka.hoehe, ka.radius, kante, { dx: pad, dy: pad, staerke: schatten })}',gblur=sigma=${n(pad / 2)},${EINMAL}[kschatten]`);
    z.push(`[kschatten][kkr]overlay=${pad}:${pad - absenken}:shortest=1[kkarte]`);
  } else z.push('[kkr]null[kkarte]');
  z.push(seiten.length > 1 ? '[kkarte]split=2[kka0][kka1]' : '[kkarte]null[kka0]');
  seiten.forEach((sei, i) => {
    const l = lage[sei].kasten;
    const nach = i === seiten.length - 1 ? aus : `ky${i}`;
    z.push(`[${vorher}][kka${i}]overlay=${l.links - pad}:${l.oben - pad + absenken}:enable='${zeit(kSegs.filter((s) => seiteVon(s) === sei))}'[${nach}]`);
    vorher = nach;
  });
}

// screencast-kreis im Hochformat (Entscheidung 4, Plan Stufe 8): Bildschirm oben, Kamera unten, je bildfüllend. Der
// Bildschirm nimmt je Clip seinen Ausschnitt (zeitlich umgeschaltet), die Kamera den des Stils. bildschirm und kamera
// Stil kasten-screen: Bildschirm als Kasten mit runden Ecken und Schatten in der freien Fläche neben dem Kamera-Kasten,
// in Kasten-Clips und während der Übergänge auf (dort wächst die Kamera darüber). Legt [ein] über [basis] zu [aus].
function bildschirmKastenGraph(z, { stil, g, segs, clips, ue, ein, basis, aus }) {
  const k = stil.kasten;
  const seiteVon = (s) => kastenSeite(k, clips[s.index].ecke);
  const kSegs = segs.filter((s) => clips[s.index].ansicht === 'kasten');
  const auf = ue.filter((u) => u.richtung === 'auf' && u.bildschirm);
  const fensterVon = (sei) => [
    ...kSegs.filter((s) => seiteVon(s) === sei).map((s) => fenster(s)),
    ...auf.filter((u) => u.seite === sei).map((u) => `between(t,${n(u.start - 0.5 / FPS)},${n(u.start + u.dauer - 0.5 / FPS)})`),
  ];
  const seiten = ['links', 'rechts'].filter((sei) => fensterVon(sei).length);
  if (!seiten.length) {
    z.push(`[${ein}]nullsink`);
    z.push(`[${basis}]null[${aus}]`);
    return;
  }
  const kante = n(Math.max(1, (1.5 * g.breite) / BREITE));
  const f = kastenLage(k, g.breite, g.hoehe, 'links').flaeche;
  const fb = gerade(f.breite);
  const fh = gerade(f.hoehe);
  z.push(`[${ein}]${fuellen({ breite: fb, hoehe: fh }, stil.bildschirm?.ausschnitt ?? { x: 0.5, y: 0.5, zoom: 1 })}[bskf]`);
  rundeEcken(z, 'bskf', 'bskr', fb, fh, f.radius, kante);
  const schatten = Number(stil.bildschirm?.schatten ?? k.schatten) || 0;
  let pad = 0;
  let absenken = 0;
  if (schatten) {
    pad = Math.round(0.012 * g.breite);
    absenken = Math.round(0.004 * g.breite);
    z.push(`color=c=black:s=${fb + 2 * pad}x${fh + 2 * pad}:r=${FPS},format=yuva420p,geq=lum='lum(X,Y)':cb='cb(X,Y)':cr='cr(X,Y)':a='${eckenFormel(fb, fh, f.radius, kante, { dx: pad, dy: pad, staerke: schatten })}',gblur=sigma=${n(pad / 2)},${EINMAL}[bsschatten]`);
    z.push(`[bsschatten][bskr]overlay=${pad}:${pad - absenken}:shortest=1[bskarte]`);
  } else z.push('[bskr]null[bskarte]');
  z.push(seiten.length > 1 ? '[bskarte]split=2[bsk0][bsk1]' : '[bskarte]null[bsk0]');
  let vorher = basis;
  seiten.forEach((sei, i) => {
    const l = kastenLage(k, g.breite, g.hoehe, sei).flaeche;
    const nach = i === seiten.length - 1 ? aus : `bsy${i}`;
    z.push(`[${vorher}][bsk${i}]overlay=${l.links - pad}:${l.oben - pad + absenken}:enable='${fensterVon(sei).join('+')}'[${nach}]`);
    vorher = nach;
  });
}

// allein füllen das ganze Bild. Erwartet [bildschirm] und [kamera] (aneinandergehängte Stücke), endet mit [v].
function hochformatScreencast(z, { segs, clips, stil, g }) {
  const h = stil.hochformat ?? { bildschirm: 0.5, bildschirmAusschnitt: { x: 0.5, y: 0.5, zoom: 1 }, kameraAusschnitt: { x: 0.5, y: 0.42, zoom: 1 } };
  const oben = { breite: g.breite, hoehe: gerade(g.hoehe * h.bildschirm) };
  const unten = { breite: g.breite, hoehe: g.hoehe - oben.hoehe };
  const bsAus = (c) => (c.ausschnitt ? ausschnittFuer(c, 0, null) : h.bildschirmAusschnitt);
  z.push(`[bildschirm]split=${segs.length + 1}${segs.map((_, i) => `[bsoben${i ? i : ''}]`).join('')}[bsvoll]`);
  const obenTeile = segs.map((s, i) => {
    z.push(`[bsoben${i ? i : ''}]${fuellen(oben, bsAus(clips[s.index]))}[bo${i}]`);
    return { label: `bo${i}`, zeit: `${fenster(s)}` };
  });
  z.push(`color=c=black:s=${oben.breite}x${oben.hoehe}:r=${FPS}[bogrund]`);
  let vorher = 'bogrund';
  obenTeile.forEach((t, i) => {
    const nach = i === obenTeile.length - 1 ? 'bo' : `boz${i}`;
    z.push(`[${vorher}][${t.label}]overlay=0:0:enable='${t.zeit}':shortest=1[${nach}]`);
    vorher = nach;
  });
  z.push('[kamera]split=2[kunten][kvoll]');
  z.push(`[kunten]${fuellen(unten, h.kameraAusschnitt)}[ku]`);
  z.push(`color=c=black:s=${g.breite}x${g.hoehe}:r=${FPS}[hgrund]`);
  z.push('[hgrund][bo]overlay=0:0:shortest=1[h1]');
  z.push(`[h1][ku]overlay=0:${oben.hoehe}[obenunten]`);
  z.push(`[bsvoll]${fuellen(g, h.bildschirmAusschnitt)}[bsganz]`);
  z.push(`[kvoll]${fuellen(g, h.kameraAusschnitt)}[kganz]`);
  const bs = zeitraum(segs, clips, ['bildschirm']);
  const ka = zeitraum(segs, clips, ['kamera']);
  z.push(bs ? `[obenunten][bsganz]overlay=0:0:enable='${bs}'[h2]` : '[bsganz]nullsink;[obenunten]null[h2]');
  z.push(ka ? `[h2][kganz]overlay=0:0:enable='${ka}',format=yuv420p[v]` : '[kganz]nullsink;[h2]format=yuv420p[v]');
}

// Blenden aus der Schnittliste (clip.blende am Anfang eines Clips). ueber: Kreuz-, Wisch-, Schiebeblende je Spur
// (nicht am ersten Clip), halb = halbe Blende in Bildern, höchstens die halbe Länge der beiden Clips daneben.
// tauchen: Schwarz- und Weißblende über das ganze Bild, mittig auf dem Schnitt; am ersten Clip nur aus der Farbe heraus.
const XFADE = { kreuz: 'fade', wisch: 'wipeleft', schiebe: 'slideleft' };
export function blendenPlan(segs, clips) {
  const ueber = [];
  const tauchen = [];
  segs.forEach((s, i) => {
    const b = clips[s.index].blende;
    if (!b) return;
    const laenge = (x) => x.ende - x.start;
    if (b.art === 'schwarz' || b.art === 'weiss') {
      if (!i) { tauchen.push({ art: b.art, start: 0, dauer: n(Math.min(b.dauer / 2, laenge(s))), nurAus: true }); return; }
      const dauer = Math.min(b.dauer, laenge(segs[i - 1]), laenge(s));
      tauchen.push({ art: b.art, start: n(s.start - dauer / 2), dauer: n(dauer) });
      return;
    }
    if (!i || !XFADE[b.art]) return;
    const halb = Math.max(1, Math.min(Math.round((b.dauer * FPS) / 2), Math.floor(segs[i - 1].bilder / 2), Math.floor(s.bilder / 2)));
    ueber.push({ index: i, halb, uebergang: XFADE[b.art] });
  });
  return { ueber, tauchen };
}

export function arbeitsvideoGraph({
  projekt, schnitt, stil, einblendungen = [], groesse = formatGroesse(projekt.format), quelle = 'proxy', screenStudio = null, tonAusgang = 'ton',
  masken = {},
}) {
  const g = { breite: groesse.breite, hoehe: groesse.hoehe };
  const segs = rastern(segmente(schnitt, projekt.dauer), FPS);
  const clips = schnitt.clips;
  const { videos, ton } = spurDateien(projekt, quelle);
  const spur = (name) => (projekt.spuren ?? []).find((s) => s.name === name) ?? {};
  // Reel-Stile im Hochformat (stil.reel.aufteilung) haben ihren eigenen Graph und lesen die Spuren ihres Stils.
  const reel = reelAufteilung(stil, g);
  const screencast = !reel && Boolean(videos.bildschirm && videos.kamera);
  if (screencast && !stil?.kreis && !stil?.kasten) {
    throw new WerkzeugFehler('Bildschirm und Kamera ohne Videostil mit Kreis oder Kasten', { hinweis: 'In projekt.json "stil": "screencast-kreis" oder "kasten-screen" eintragen' });
  }
  const namen = reel ? reelSpuren(stil, videos) : (screencast ? ['bildschirm', 'kamera'] : [Object.keys(videos)[0]]);
  if (!namen[0]) throw new WerkzeugFehler('Keine Videospur im Projekt', { hinweis: 'projekt.json: mindestens eine Spur mit video' });
  // Personenmaske der Kamera (Green Screen) als weitere Bildspur [kameramaske]: geschnitten wie die Kamera.
  const maskeSpur = reel && masken.kamera && namen.includes('kamera') ? 'kameramaske' : null;
  const bildNamen = maskeSpur ? [...namen, maskeSpur] : namen;
  const eingaenge = [...namen.map((x) => videos[x]), ...(maskeSpur ? [masken.kamera] : []), ton];
  const tonNr = bildNamen.length;
  // Hintergrundbild des Kasten-Stils als weiterer Eingang (Pfad relativ zum Video-Studio-Ordner).
  const grundBild = (!screencast || stil?.kasten) && g.breite >= g.hoehe ? stil?.kasten?.grund?.bild : null;
  const grundNr = grundBild ? eingaenge.push(path.resolve(datenOrdner(), grundBild)) - 1 : null;
  const { fokusse, punchIns } = effekteAus(einblendungen);
  const z = [];
  const { ueber, tauchen } = blendenPlan(segs, clips);
  const fertig = () => {
    // Schwarz- und Weißblende über das ganze Bild: das fertige [v] wird zu [vroh], darüber eine Farbfläche, die
    // bis zum Schnitt ein- und danach wieder ausblendet.
    if (tauchen.length) {
      const i = z.findLastIndex((x) => x.endsWith('[v]'));
      z[i] = `${z[i].slice(0, -3)}[vroh]`;
      let vorher = 'vroh';
      tauchen.forEach((t, j) => {
        const h = n(t.dauer / 2);
        const nach = j === tauchen.length - 1 ? 'vtauch' : `vt${j}`;
        const ein = t.nurAus ? '' : `fade=t=in:st=0:d=${h}:alpha=1,`;
        const aus = t.nurAus ? `fade=t=out:st=0:d=${n(t.dauer)}:alpha=1` : `fade=t=out:st=${h}:d=${h}:alpha=1`;
        z.push(`color=c=${t.art === 'weiss' ? 'white' : 'black'}:s=${g.breite}x${g.hoehe}:r=${FPS}:d=${n(t.dauer)},format=yuva420p,`
          + `${ein}${aus},setpts=PTS+${n(t.start)}/TB[tauch${j}]`);
        z.push(`[${vorher}][tauch${j}]overlay=0:0:eof_action=pass[${nach}]`);
        vorher = nach;
      });
      z.push('[vtauch]format=yuv420p[v]');
    }
    return { eingaenge, graph: z.join(';\n'), dauer: n(gesamtdauer(segs)), segmente: segs.length, groesse: g };
  };

  // Jede Spur: ein Stück je Clip, dann aneinander. Ton aus der Hauptton-Spur mit Blenden an jedem Schnitt.
  // Kreuz-, Wisch- und Schiebeblenden: die Stücke beidseits des Schnitts holen je eine halbe Blende Material aus der
  // Quelle dazu und laufen per xfade ineinander; die Gesamtlänge bleibt gleich (Einblendungen und Wortzeiten stimmen).
  bildNamen.forEach((name, nr) => {
    const sp = spur(name === 'kameramaske' ? 'kamera' : name);
    const teile = segs.map((s, i) => {
      // Reine Bildschirmaufnahme ohne eigenen Ausschnitt: ganz zeigen und einpassen (Stil nur-bildschirm).
      const nach = screencast || reel ? '' : (name === 'bildschirm' && !clips[s.index].ausschnitt ? einpassen(g) : fuellen(g, ausschnittFuer(clips[s.index], i, stil)));
      const vorne = ueber.find((u) => u.index === i)?.halb ?? 0;
      const hinten = ueber.find((u) => u.index === i + 1)?.halb ?? 0;
      const lang = vorne || hinten ? { ...s, von: s.von - vorne / FPS, bis: s.bis + hinten / FPS, bilder: s.bilder + vorne + hinten } : s;
      z.push(stueck({ eingang: nr, s: lang, versatz: sp.versatz ?? 0, dauerSpur: sp.dauer, label: `${name}${i}`, nach }));
      return `[${name}${i}]`;
    });
    // Farbe nur auf der Kamera (bei einer einzelnen Spur auf ihr, außer sie ist die Bildschirmaufnahme), vor allem anderen.
    const farbZeilen = name !== 'bildschirm' && name !== 'kameramaske' ? farbGraph(projekt.farbe, `${name}roh`, name) : null;
    const ziel = farbZeilen ? `${name}roh` : name;
    if (!ueber.length) z.push(`${teile.join('')}concat=n=${segs.length}:v=1:a=0[${ziel}]`);
    else {
      // Gruppen zwischen den Blenden aneinanderhängen, dann Gruppe für Gruppe per xfade verbinden.
      const grenzen = [0, ...ueber.map((u) => u.index), segs.length];
      let bisher = null;
      grenzen.slice(0, -1).forEach((von, k) => {
        const stuecke = teile.slice(von, grenzen[k + 1]);
        const gruppe = `${name}g${k}`;
        // xfade braucht auf beiden Eingängen dieselbe Zeitbasis.
        z.push(`${stuecke.join('')}${stuecke.length > 1 ? `concat=n=${stuecke.length}:v=1:a=0,` : ''}settb=1/${FPS}[${gruppe}]`);
        if (!k) { bisher = gruppe; return; }
        const u = ueber[k - 1];
        const aus = k === grenzen.length - 2 ? ziel : `${name}x${k}`;
        z.push(`[${bisher}][${gruppe}]xfade=transition=${u.uebergang}:duration=${n((2 * u.halb) / FPS)}:offset=${n(segs[u.index].start - u.halb / FPS)}[${aus}]`);
        bisher = aus;
      });
    }
    if (farbZeilen) z.push(...farbZeilen);
  });
  const haupt = spur(projekt.hauptton);
  const tonTeile = segs.map((s, i) => {
    z.push(stueck({ eingang: tonNr, s, versatz: haupt.versatz ?? 0, dauerSpur: haupt.dauer, label: `a${i}`, ton: true }));
    return `[a${i}]`;
  });
  const klang = sprachKette(projekt.klang);
  z.push(`${tonTeile.join('')}concat=n=${segs.length}:v=0:a=1[${klang ? 'sprache' : tonAusgang}]`);
  if (klang) z.push(`[sprache]${klang}[${tonAusgang}]`);

  if (reel) {
    reelGraph(z, { stil, g, segs, clips, namen: bildNamen });
    return fertig();
  }
  if (screencast && g.hoehe > g.breite) {
    hochformatScreencast(z, { segs, clips, stil, g });
    return fertig();
  }

  const voll = (ein, aus, a = { x: 0.5, y: 0.5 }) => `[${ein}]scale=${g.breite}:${g.hoehe}:force_original_aspect_ratio=increase,`
    + `crop=${g.breite}:${g.hoehe}:x='(iw-ow)*${n(a.x)}':y='(ih-oh)*${n(a.y)}',setsar=1[${aus}]`;

  if (!screencast) {
    // Einzelspur (Sprecher, Reel): Ausschnitt steckt schon in den Stücken; Punch-ins als weicher Zoom um die Mitte.
    const a = stil?.kamera?.ausschnitt ?? { x: 0.5, y: 0.5, zoom: 1 };
    const p = stil?.punchIn;
    const zoom = p && punchIns.length
      ? zoomAusdruck(punchIns.map((w) => ({ ...w, mitte: [a.x, a.y] })), { basis: 1, ziel: p.zoom, fahrt: p.fahrt, mitte: [a.x, a.y] }) : null;
    if (stil?.kasten && namen[0] === 'kamera' && g.breite >= g.hoehe) {
      // Kasten-Stil ohne Bildschirm: Kamera voll, in Kasten-Clips als Kasten auf dem Grund neben der freien Fläche.
      const ue = kastenUebergaenge(segs, clips, stil.kasten);
      z.push(zoom ? `[kamera]${zoompan(zoom, g)},split=3[b1][kk][kue]` : '[kamera]split=3[b1][kk][kue]');
      kastenGraph(z, { stil, g, segs, clips, grundNr, ue });
      uebergangGraph(z, { ue, stil, g, ein: 'kue', basis: 'b3', aus: 'b4' });
      z.push('[b4]format=yuv420p[v]');
      return fertig();
    }
    z.push(zoom ? `[${namen[0]}]${zoompan(zoom, g)},format=yuv420p[v]` : `[${namen[0]}]format=yuv420p[v]`);
    return fertig();
  }

  // Bildschirm: Fokus-Zoom und Entsättigen, weich über fokus.fahrt Sekunden (video-stil.md).
  // Bildschirm als Kasten neben der Kamera nur in Clips mit Ansicht kasten (Kasten + Screen).
  const bsKasten = Boolean(stil.kasten) && segs.some((s) => clips[s.index].ansicht === 'kasten');
  const bsZiele = ['bsroh', bsKasten && 'bsk'].filter(Boolean);
  z.push(bsZiele.length > 1 ? `[bildschirm]split=${bsZiele.length}${bsZiele.map((x) => `[${x}]`).join('')}` : '[bildschirm]null[bsroh]');
  // Zooms aus Screen Studio: in doppelter Größe zoomen und erst danach einpassen, damit das Bild scharf bleibt
  // und der Zoom innerhalb der Bildschirmfläche bleibt (die Ränder daneben zoomen nicht mit).
  const bsVideo = spur('bildschirm').video;
  const ssZoom = bsVideo ? zoomAusdruckJe(zoomFenster(screenStudio?.aufnahme, screenStudio?.klicks, segs, { versatz: spur('bildschirm').versatz ?? 0 })) : null;
  if (ssZoom) {
    const ar = bsVideo.breite / bsVideo.hoehe;
    const iw = gerade(Math.min(g.breite, g.hoehe * ar));
    const ih = gerade(Math.min(g.hoehe, g.breite / ar));
    z.push(`[bsroh]scale=${iw * 2}:${ih * 2}:flags=lanczos,zoompan=z='${ssZoom.z}':x='${ssZoom.x}':y='${ssZoom.y}':d=1:s=${iw}x${ih}:fps=${FPS},`
      + `pad=${g.breite}:${g.hoehe}:(ow-iw)/2:(oh-ih)/2,setsar=1[bs]`);
  } else z.push(`[bsroh]scale=${g.breite}:${g.hoehe}:force_original_aspect_ratio=decrease,pad=${g.breite}:${g.hoehe}:(ow-iw)/2:(oh-ih)/2,setsar=1[bs]`);
  const f = stil.fokus;
  const fz = f ? zoomAusdruck(fokusse, { basis: 1, ziel: f.zoom, fahrt: f.fahrt }) : null;
  if (fz) {
    const satt = `1-${n(f.entsaettigen ?? 0)}*(${rampe(fokusse, f.fahrt).replaceAll('it', 't')})`;
    z.push(`[bs]${zoompan(fz, g)},hue=s='${satt}'[b1]`);
  } else z.push('[bs]null[b1]');

  // Kamera je Ansicht: Kreis (bild-in-bild, Ecke je Clip), voll (kamera), Kasten (kasten,
  // kasten-frei) mit Übergängen zwischen Kasten und Vollbild. Der Stil bringt nur mit, was er hat; fehlende Teile
  // ergänzt stilErgaenzen aus den anderen Stilen.
  const k = stil.kreis;
  const pip = k ? segs.filter((s) => clips[s.index].ansicht === 'bild-in-bild') : [];
  const kastenDa = Boolean(stil.kasten) && segs.some((s) => KASTEN_ANSICHTEN.includes(clips[s.index].ansicht));
  const ue = kastenDa ? kastenUebergaenge(segs, clips, stil.kasten) : [];
  const ziele = [pip.length && 'kk', 'kv', kastenDa && 'kkast'].filter(Boolean);
  z.push(`[kamera]split=${ziele.length}${ziele.map((x) => `[${x}]`).join('')}`);
  if (pip.length) {
    const kp = kreisGraph(z, k, g);
    const eckeVon = (s) => clips[s.index].ecke ?? k.ecke;
    const ecken = ECKEN.filter((e) => pip.some((s) => eckeVon(s) === e));
    z.push(ecken.length > 1 ? `[kreis]split=${ecken.length}${ecken.map((_, i) => `[kr${i}]`).join('')}` : '[kreis]null[kr0]');
    let vorher = 'b1';
    ecken.forEach((e, i) => {
      const l = kreisLage(k, g.breite, g.hoehe, e);
      const zeit = pip.filter((s) => eckeVon(s) === e).map((s) => `${fenster(s)}`).join('+');
      const nach = i === ecken.length - 1 ? 'b2' : `bk${i}`;
      z.push(`[${vorher}][kr${i}]overlay=${l.links - kp.pad}:${l.oben - kp.pad + kp.absenken}:enable='${zeit}'[${nach}]`);
      vorher = nach;
    });
  } else z.push('[b1]null[b2]');
  z.push('[b2]null[b3]');
  z.push(voll('kv', 'kvoll', stil.kamera?.ausschnitt));
  z.push(ue.length ? '[kvoll]split=2[kvoll1][kue]' : '[kvoll]null[kvoll1]');
  const kam = zeitraum(segs, clips, ['kamera']);
  z.push(kam ? `[b3][kvoll1]overlay=0:0:enable='${kam}'[b4]` : '[kvoll1]nullsink;[b3]null[b4]');
  if (!kastenDa) {
    z.push('[b4]format=yuv420p[v]');
    return fertig();
  }
  z.push('[kkast]null[kk]');
  kastenGraph(z, { stil, g, segs, clips, grundNr, ue, ein: 'b4', aus: 'b5' });
  if (bsKasten) bildschirmKastenGraph(z, { stil, g, segs, clips, ue, ein: 'bsk', basis: 'b5', aus: 'b6' });
  else z.push('[b5]null[b6]');
  uebergangGraph(z, { ue, stil, g, ein: 'kue', basis: 'b6', aus: 'b7' });
  z.push('[b7]format=yuv420p[v]');
  return fertig();
}

// Graph als Datei (-/filter_complex, ffmpeg 7 oder neuer): bei 80 Clips wäre die Befehlszeile unter Windows zu lang.
export function arbeitsvideoArgumente({ eingaenge, graphDatei, ziel }) {
  return [
    '-v', 'error', '-y', ...eingaenge.flatMap((e) => ['-i', e]),
    '-/filter_complex', graphDatei, '-map', '[v]', '-map', '[ton]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', String(FPS),
    '-force_key_frames', 'expr:gte(t,n_forced*1)', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', ziel,
  ];
}

// Für arbeitsvideo.json: wo Kapitel und Clips im geschnittenen Video liegen (Claude rechnet damit Wortzeiten um).
export function schnittInfo(schnitt, dauer) {
  const segs = rastern(segmente(schnitt, dauer), FPS);
  const kapitel = schnitt.kapitel
    .map((k) => ({ id: k.id, name: k.name, start: segs.find((s) => s.kapitel === k.id)?.start }))
    .filter((k) => k.start !== undefined)
    .map((k) => ({ ...k, start: n(k.start) }));
  return {
    dauer: n(gesamtdauer(segs)),
    kapitel,
    clips: segs.map((s) => ({ id: s.id, kapitel: s.kapitel, von: n(s.von), bis: n(s.bis), start: n(s.start), ende: n(s.ende) })),
  };
}

// Mausklicks aus Screen Studio (quelle/klicks.json) auf die Schnittzeit, Lage als Anteil des Bildschirms.
// Herausgeschnittene Klicks fallen weg.
export function klicksImSchnitt(klicks, segs, { versatz = 0, start = 0, breite, hoehe }) {
  return (klicks ?? [])
    .filter((k) => k.type === 'mouseDown')
    .map((k) => {
      // processTimeMs zählt ab Programmstart von Screen Studio; minus Aufnahmebeginn ist die Zeit in der Spur.
      const quelle = k.processTimeMs / 1000 - start + versatz;
      const zeit = quelleZuSchnitt(segs, quelle);
      return zeit === null ? null : { zeit: n(zeit), quelle: n(quelle), x: n(k.x / breite), y: n(k.y / hoehe), taste: k.button };
    })
    .filter(Boolean);
}
