import path from 'node:path';
import { execFile } from 'node:child_process';
import { WerkzeugFehler } from './ausgabe.mjs';
import { runden3 } from './zeit.mjs';

export function laufen(programm, args, { cwd, encoding = 'utf8' } = {}) {
  return new Promise((resolve, reject) => {
    execFile(programm, args, { cwd, encoding, maxBuffer: 512 * 1024 * 1024, windowsHide: true }, (fehler, stdout, stderr) => {
      if (!fehler) return resolve({ stdout, stderr });
      if (fehler.code === 'ENOENT') {
        return reject(new WerkzeugFehler(`Programm nicht gefunden: ${programm}`, {
          art: 'fehlt',
          hinweis: 'node werkzeug/cli.mjs einrichtung zeigt, was fehlt und wie es installiert wird',
        }));
      }
      const ende = String(stderr ?? '').trim().split(/\r?\n/).slice(-15).join('\n');
      reject(new WerkzeugFehler(`${path.basename(programm)} ist fehlgeschlagen (Code ${fehler.code}): ${ende}`));
    });
  });
}

export const HDR_TRANSFERS = new Set(['smpte2084', 'arib-std-b67']);

export function medienInfoAusProbe(probe) {
  const streams = probe.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1);
  const ton = streams.some((s) => s.codec_type === 'audio');
  const dauer = Number(probe.format?.duration ?? v?.duration ?? 0);
  let video = null;
  if (v) {
    let breite = Number(v.width);
    let hoehe = Number(v.height);
    const drehung = (v.side_data_list ?? []).find((d) => d.rotation !== undefined)?.rotation ?? 0;
    if (Math.abs(Math.round(Number(drehung))) % 180 === 90) [breite, hoehe] = [hoehe, breite];
    const fps = v.avg_frame_rate && v.avg_frame_rate !== '0/0' ? v.avg_frame_rate : v.r_frame_rate;
    video = { breite, hoehe, fps, hdr: HDR_TRANSFERS.has(v.color_transfer), hochformat: hoehe > breite };
  }
  return { dauer: runden3(dauer), video, ton };
}

export async function medienInfo(einst, datei) {
  const { stdout } = await laufen(einst.ffprobe, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', datei]);
  return medienInfoAusProbe(JSON.parse(stdout));
}

// „ffmpeg version 8.1.2 …“, „ffmpeg version 7.1-full_build-www.gyan.dev …“; Nachtbauten („N-1234-g…“) liefern null.
export function ffmpegHauptversion(text) {
  const m = /ffmpeg version n?(\d+)\./.exec(String(text ?? ''));
  return m ? Number(m[1]) : null;
}

// Zeilen von „ffmpeg -filters“: „ TS allpass   A->A   …“, „ .. scale_vt   V->V   …“.
export function filterNamen(text) {
  const namen = new Set();
  for (const zeile of String(text ?? '').split(/\r?\n/)) {
    const m = /^\s*[A-Z.|]{2,3}\s+(\S+)\s+\S*->\S*/.exec(zeile);
    if (m) namen.add(m[1]);
  }
  return namen;
}

export async function ffmpegFilter(einst) {
  const { stdout } = await laufen(einst.ffmpeg, ['-hide_banner', '-filters']);
  return filterNamen(stdout);
}
