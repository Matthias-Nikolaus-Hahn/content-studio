// Endfassung in Originalqualität (Spezifikation „Rendern“, Stufe 7): Zielgröße, Einblendungen als Überlagerung mit
// Alphakanal (ProRes 4444 aus HyperFrames) im selben Durchgang wie der Master, Lautheit in zwei Durchgängen mit den
// Werten aus render.py von video-use. Gemessen und entschieden am 18.11.2026 (Plan Stufe 7).
import { WerkzeugFehler } from './ausgabe.mjs';
import { FPS } from './arbeitsvideo.mjs';
import { maskeDatei } from './sprecher.mjs';
import { nachSpur } from './einblendungen.mjs';
import { istMusik } from '../../studio/web/src/lib/sounds.js';

export const LAUTHEIT = { i: -14, tp: -1, lra: 11 };
export const GROESSEN = {
  '1080p': { breite: 1920, hoehe: 1080, name: '1080p', preset: 'landscape' },
  '4k': { breite: 3840, hoehe: 2160, name: '4k', preset: 'landscape-4k' },
  '1080p-hoch': { breite: 1080, hoehe: 1920, name: '1080p-hoch', preset: 'portrait' },
  '4k-hoch': { breite: 2160, hoehe: 3840, name: '4k-hoch', preset: 'portrait-4k' },
};
const n = (x) => Number(Number(x).toFixed(3));

// Die Bausteine sind für 1920 × 1080 bzw. 1080 × 1920 gebaut; HyperFrames rechnet sie nur in ganzen Vielfachen hoch.
// Darum 4K, sobald eine Spur mindestens 2160 Pixel hat (kurze Seite), sonst 1080p (Entscheidung von Nutzer, Stufe 7).
export function zielGroesse(projekt, wunsch) {
  const hoch = (projekt.format ?? '16:9') === '9:16' ? '-hoch' : '';
  if (wunsch !== undefined && wunsch !== null && wunsch !== true) {
    const g = GROESSEN[`${String(wunsch).toLowerCase()}${hoch}`];
    if (!g) throw new WerkzeugFehler(`Unbekannte Auflösung: ${wunsch}`, { code: 2, hinweis: '--aufloesung 1080p oder 4k' });
    return g;
  }
  const kurz = (projekt.spuren ?? []).filter((s) => s.video).map((s) => Math.min(s.video.breite, s.video.hoehe));
  return GROESSEN[`${Math.max(0, ...kurz) >= 2160 ? '4k' : '1080p'}${hoch}`];
}

// Blende beim Abdunkeln (gleiche Regel wie blendeAbdunkeln in studio/web/src/lib/abnahme.js).
export const blendeAbdunkeln = (dauer) => Math.min(0.4, dauer / 4);

export const einblendungDatei = (e, groesse) => `render/einblendungen/${e.komposition}-${groesse.name}.mov`;

// Jede Einblendung mit Komposition wird zeitversetzt über [v] gelegt (wie build_final_composite in render.py).
export function einblendungenUeberlagern({ graph, eingaenge, dauer }, einblendungen, groesse) {
  // Nach Spur: höhere Spuren werden später überlagert und liegen vorne.
  // Abdunkeln ohne Baustein (baustein „abdunkeln“) hat keine Komposition, nur die Maske.
  const bild = (e) => Boolean(e.datei && e.komposition);
  // Allgemeines Abdunkeln liegt immer unter allen Einblendungen, sonst würde es sie mit abdunkeln.
  const allgemein = einblendungen.filter((e) => !bild(e) && (e.abdunkeln ?? 0) > 0);
  const liste = [...allgemein, ...nachSpur(einblendungen.filter(bild))];
  const mitBild = liste.filter(bild);
  for (const e of liste) {
    if (e.start + e.dauer > dauer + 0.05) {
      throw new WerkzeugFehler(`Einblendung ${e.id} endet bei ${n(e.start + e.dauer)} s, das Video ist nur ${n(dauer)} s lang`, {
        hinweis: `Verschieben oder kürzen: node werkzeug/cli.mjs einblendung aendern ${e.id} --projekt <ordner> --start <s>`,
      });
    }
  }
  const z = [];
  const masken = [];
  let vorher = 'v';
  liste.forEach((e, i) => {
    const s = n(e.start);
    const an = `enable='between(t,${s},${n(e.start + e.dauer)})'`;
    const hinter = e.ebene === 'hinter';
    const ab = Number(e.abdunkeln ?? 0);
    if (bild(e)) z.push(`[${eingaenge.length + mitBild.indexOf(e)}:v]setpts=PTS-STARTPTS+${s}/TB[e${i}]`);
    // Personenmaske (weiß = Sprecher), einmal je Einblendung geladen und bei Bedarf geteilt.
    const mz = [];
    if (hinter || ab > 0) {
      const m = eingaenge.length + mitBild.length + masken.length;
      masken.push(`animation/${maskeDatei(e)}`);
      const teile = [hinter && `[m${i}]`, ab > 0 && `[mn${i}]`].filter(Boolean);
      z.push(`[${m}:v]scale=${groesse.breite}:${groesse.hoehe},format=gray,setpts=PTS-STARTPTS${teile.length > 1 ? `,split=2${teile.join('')}` : teile[0]}`);
      mz.push(...teile);
    }
    // Hinter dem Sprecher: den Sprecher vor dem Abdunkeln abzweigen, damit er in voller Helligkeit zurückkommt.
    let basis = vorher;
    if (hinter) {
      z.push(`[${vorher}]split[b${i}][f${i}]`);
      basis = `b${i}`;
    }
    // Abdunkeln: Schwarz mit Alpha = Stärke außerhalb der Person, weich ein- und ausgeblendet.
    if (ab > 0) {
      const d = n(e.dauer);
      const f = n(blendeAbdunkeln(e.dauer));
      z.push(`[mn${i}]negate[mi${i}]`);
      z.push(`color=c=black:s=${groesse.breite}x${groesse.hoehe}:r=${FPS}:d=${d},format=rgba[sw${i}]`);
      z.push(`[sw${i}][mi${i}]alphamerge,format=rgba,colorchannelmixer=aa=${ab},fade=t=in:st=0:d=${f}:alpha=1,`
        + `fade=t=out:st=${n(d - f)}:d=${f}:alpha=1,setpts=PTS-STARTPTS+${s}/TB[sh${i}]`);
      z.push(`[${basis}][sh${i}]overlay=eof_action=pass:${an}[dk${i}]`);
      basis = `dk${i}`;
    }
    if (!bild(e)) {
      z.push(`[${basis}]null[ve${i}]`);
    } else if (!hinter) {
      z.push(`[${basis}][e${i}]overlay=${an}[ve${i}]`);
    } else {
      // Einblendung über das Bild, dann den freigestellten Sprecher (Bild + Maske) wieder darüber.
      z.push(`[${basis}][e${i}]overlay=${an}[o${i}]`);
      z.push(`[f${i}]trim=start=${s}:duration=${n(e.dauer)},setpts=PTS-STARTPTS,format=yuva420p[fs${i}]`);
      z.push(`[fs${i}][m${i}]alphamerge,setpts=PTS+${s}/TB[sp${i}]`);
      z.push(`[o${i}][sp${i}]overlay=eof_action=pass:${an}[ve${i}]`);
    }
    vorher = `ve${i}`;
  });
  z.push(liste.length ? `[${vorher}]format=yuv420p[vend]` : '[v]null[vend]');
  return {
    graph: `${graph};\n${z.join(';\n')}`, dateien: [...mitBild.map((e) => einblendungDatei(e, groesse)), ...masken], ausgang: '[vend]', anzahl: liste.length,
  };
}

// Sounds (soundZeiten aus studio/web/src/lib/sounds.js) unter den Ton [tonroh] mischen, Ergebnis [ton].
// Eine Eingabe je Sounddatei, für mehrere Einsätze (Klicks) aufgeteilt. Die Lautheit regelt danach loudnorm fürs Ganze.
// Lautstärke der Musik über die Zeit: 1 in Pausen, 10^(absenken/20) während der Phrasen, Rampen von fahrt Sekunden.
export function duckingAusdruck({ phrasen, absenken = -10, fahrt = 0.3 }) {
  const tiefe = n(1 - 10 ** (absenken / 20));
  const f = n(fahrt);
  const teile = phrasen.map((p) => `clip((t-${n(p.start - fahrt)})/${f},0,1)*clip((${n(p.ende + fahrt)}-t)/${f},0,1)`);
  return `1-${tiefe}*min(1,${teile.join('+')})`;
}

// Wörter (Quellzeit) zu Sprechphrasen in Schnittzeit; Lücken unter luecke Sekunden werden überbrückt.
export function sprachPhrasen(woerter, segs, { luecke = 0.8 } = {}) {
  const stuecke = [];
  for (const w of woerter) {
    const s = segs.find((x) => w.start < x.bis && w.ende > x.von);
    if (!s) continue;
    stuecke.push({ start: s.start + Math.max(w.start, s.von) - s.von, ende: s.start + Math.min(w.ende, s.bis) - s.von });
  }
  stuecke.sort((a, b) => a.start - b.start);
  const phrasen = [];
  for (const x of stuecke) {
    const letzte = phrasen.at(-1);
    if (letzte && x.start - letzte.ende < luecke) letzte.ende = Math.max(letzte.ende, x.ende);
    else phrasen.push({ ...x });
  }
  return phrasen.map((p) => ({ start: n(p.start), ende: n(p.ende) }));
}

export function soundsMischen(graph, { ersterEingang, zeiten, ducking = null }) {
  const dateien = [...new Set(zeiten.map((z) => z.datei))];
  const fmt = 'aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo';
  if (!zeiten.length) return { graph: `${graph};\n[tonroh]anull[ton]`, dateien: [] };
  const z = [];
  const marken = [];
  const musik = [];
  dateien.forEach((d, j) => {
    const einsaetze = zeiten.filter((x) => x.datei === d);
    const teile = einsaetze.map((_, k) => `[d${j}k${k}]`);
    z.push(`[${ersterEingang + j}:a]${fmt},${einsaetze.length > 1 ? `asplit=${einsaetze.length}` : 'anull'}${teile.join('')}`);
    einsaetze.forEach((x, k) => {
      const nr = marken.length;
      // Musik: auf die Länge kürzen und weich ein- und ausblenden, dann an ihre Zeit schieben.
      const filter = [
        x.dauer && `atrim=0:${n(x.dauer)}`, x.einblenden > 0 && `afade=t=in:d=${n(x.einblenden)}`,
        x.dauer && x.ausblenden > 0 && `afade=t=out:st=${n(Math.max(0, x.dauer - x.ausblenden))}:d=${n(x.ausblenden)}`,
        `volume=${n(10 ** (x.pegel / 20))}`, `adelay=${Math.round(x.zeit * 1000)}:all=1`,
      ].filter(Boolean);
      z.push(`[d${j}k${k}]${filter.join(',')}[s${nr}]`);
      marken.push(`[s${nr}]`);
      if (istMusik(x.datei)) musik.push(`[s${nr}]`);
    });
  });
  z.push(`[tonroh]${fmt}[tonbasis]`);
  // Ducking: Musik dort absenken, wo gesprochen wird (Phrasen aus den Wort-Zeitstempeln), weich ein- und ausgeblendet.
  // Kurze Sounds bleiben, wie sie sind.
  if (ducking?.phrasen?.length && musik.length) {
    const rest = marken.filter((x) => !musik.includes(x));
    z.push(musik.length > 1 ? `${musik.join('')}amix=inputs=${musik.length}:duration=longest:normalize=0[musikmix]` : `${musik[0]}anull[musikmix]`);
    z.push(`[musikmix]volume=volume='${duckingAusdruck(ducking)}':eval=frame[musikduck]`);
    z.push(`[tonbasis][musikduck]${rest.join('')}amix=inputs=${rest.length + 2}:duration=first:normalize=0[ton]`);
    return { graph: `${graph};\n${z.join(';\n')}`, dateien };
  }
  z.push(`[tonbasis]${marken.join('')}amix=inputs=${marken.length + 1}:duration=first:normalize=0[ton]`);
  return { graph: `${graph};\n${z.join(';\n')}`, dateien };
}

// Zwischendatei mit unkomprimiertem Ton, damit die Lautheit nur einmal verlustbehaftet kodiert wird.
// preset veryfast: am Reel (39 s, 1080 × 1920) 12 s statt 33 s Kodierung bei gleicher Qualität (SSIM 0,9926 statt
// 0,9932 gegen das Rohbild, gemessen 20.11.2026).
export function endfassungArgumente({ eingaenge, graphDatei, ausgang, ziel, dauer = null, crf = 18, preset = 'veryfast' }) {
  // -t: Eine Einblendung bis ans Ende (Untertitel) kann einige Bilder länger sein und würde das Bild über den Ton hinaus verlängern.
  return [
    '-v', 'error', '-y', ...eingaenge.flatMap((e) => ['-i', e]), '-/filter_complex', graphDatei,
    '-map', ausgang, '-map', '[ton]', '-c:v', 'libx264', '-preset', preset, '-crf', String(crf), '-pix_fmt', 'yuv420p',
    '-r', String(FPS), '-force_key_frames', 'expr:gte(t,n_forced*1)', '-c:a', 'pcm_s16le', '-ar', '48000', ...(dauer ? ['-t', String(dauer)] : []), ziel,
  ];
}

// HyperFrames als Node-Skript aufrufen (process.execPath), nicht über npx: geht so auch unter Windows ohne Shell.
export function kompositionArgumente({ cli, animation, datei, ziel, groesse }) {
  return [cli, 'render', animation, '-c', datei, '--format', 'mov', '--resolution', groesse.preset, '-o', ziel];
}

const LOUDNORM = `loudnorm=I=${LAUTHEIT.i}:TP=${LAUTHEIT.tp}:LRA=${LAUTHEIT.lra}`;

export const lautheitMessenArgumente = (datei) => [
  '-hide_banner', '-nostats', '-i', datei, '-af', `${LOUDNORM}:print_format=json`, '-vn', '-f', 'null', '-',
];

export function leseLoudnormJson(text) {
  const s = String(text ?? '');
  const a = s.lastIndexOf('{');
  const b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const d = JSON.parse(s.slice(a, b + 1));
    return ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset'].every((k) => k in d) ? d : null;
  } catch {
    return null;
  }
}

export function lautheitAnwendenArgumente({ roh, ziel, messung: m }) {
  return [
    '-v', 'error', '-y', '-i', roh, '-map', '0:v', '-map', '0:a', '-c:v', 'copy',
    '-af', `${LOUDNORM}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}`
      + `:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`,
    '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', ziel,
  ];
}

// Grobe Schätzung für die Platzprüfung (Zwischendatei und fertiges MP4); gemessen: 1080p CRF 18 rund 4 MBit/s.
export function erwarteteBytes(dauer, groesse) {
  const mbit = groesse.name === '4k' ? 30 : 8;
  return Math.round(dauer * ((mbit * 1e6) / 8) * 2);
}
