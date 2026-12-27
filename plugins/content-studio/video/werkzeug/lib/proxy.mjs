import { WerkzeugFehler } from './ausgabe.mjs';
import { runden3 } from './zeit.mjs';

// Aus video-use render.py (TONEMAP_CHAIN): HDR (PQ/HLG) nach SDR bt709.
export const TONEMAP = 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,'
  + 'tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p';

// Ohne zscale (Homebrew-ffmpeg auf dem Mac) rechnet VideoToolbox HDR nach SDR bt709. Geprüft am 18.11.2026 mit einem
// HLG-Testclip samt Drehung: Mit hwupload greift die automatische Drehung, mit -hwaccel_output_format nicht;
// hwdownload geht nur nach p010le.
export const HDR_VT = 'format=p010le,hwupload,scale_vt=color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,'
  + 'hwdownload,format=p010le,format=yuv420p';
export const HDR_VT_GERAET = ['-init_hw_device', 'videotoolbox=vt', '-filter_hw_device', 'vt'];

export function hdrWeg({ filter, plattform = process.platform }) {
  if (filter.has('zscale')) return 'zscale';
  if (plattform === 'darwin' && filter.has('scale_vt')) return 'videotoolbox';
  return null;
}

export function pruefeHdrWeg(spuren, filter, plattform = process.platform) {
  const hdr = spuren.filter((s) => s.video?.hdr);
  if (!hdr.length) return null;
  const weg = hdrWeg({ filter, plattform });
  if (!weg) {
    throw new WerkzeugFehler(`HDR-Spur ${hdr.map((s) => s.name).join(', ')}, aber dieses ffmpeg kann HDR nicht umrechnen`, {
      hinweis: 'ffmpeg mit zimg (zscale) installieren: unter Windows der Build von gyan.dev, auf dem Mac '
        + 'brew tap homebrew-ffmpeg/ffmpeg und brew install homebrew-ffmpeg/ffmpeg/ffmpeg --with-zimg; dann proxy erneut',
    });
  }
  return weg;
}

const geraet = (weg) => (weg === 'videotoolbox' ? HDR_VT_GERAET : []);
const hdrKette = (weg) => (weg === 'videotoolbox' ? HDR_VT : TONEMAP);

// Einmal je HDR-Spur in voller Auflösung: Proxy und Endfassung lesen danach nur noch SDR (Entscheidung 5, Plan Stufe 8).
export function sdrKopieArgumente(quelle, ziel, weg) {
  return [
    '-v', 'error', '-y', ...geraet(weg), '-i', quelle, '-map', '0:v:0', '-an', '-vf', hdrKette(weg),
    '-fps_mode', 'cfr', '-r', '30', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-force_key_frames', 'expr:gte(t,n_forced*1)', '-movflags', '+faststart', ziel,
  ];
}

export function proxyFilter(video, weg = 'zscale') {
  const teile = [];
  if (video.hdr) teile.push(hdrKette(weg));
  const [maxB, maxH] = video.hochformat ? [1080, 1920] : [1920, 1080];
  if (video.breite > maxB || video.hoehe > maxH) {
    teile.push(`scale=w=${maxB}:h=${maxH}:force_original_aspect_ratio=decrease:force_divisible_by=2`);
  } else {
    teile.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
  }
  teile.push('format=yuv420p');
  return teile.join(',');
}

export function proxyArgumente(quelle, ziel, video, weg = 'zscale') {
  return [
    '-v', 'error', '-y', ...(video.hdr ? geraet(weg) : []), '-i', quelle, '-map', '0:v:0', '-an',
    '-vf', proxyFilter(video, weg), '-fps_mode', 'cfr', '-r', '30',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23',
    '-force_key_frames', 'expr:gte(t,n_forced*1)', '-movflags', '+faststart', ziel,
  ];
}

export function tonArgumente(quelle, ziel) {
  return [
    '-v', 'error', '-y', '-i', quelle, '-map', '0:a:0', '-vn',
    '-ac', '2', '-ar', '48000', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', ziel,
  ];
}

export function wellenformAusPcm(samples, abtastrate, rate = 100) {
  const n = Math.floor(abtastrate / rate);
  const laenge = Math.floor(samples.length / n);
  const spitzen = new Array(laenge);
  for (let k = 0; k < laenge; k++) {
    let max = 0;
    for (let i = k * n; i < (k + 1) * n; i++) {
      const v = Math.abs(samples[i]);
      if (v > max) max = v;
    }
    spitzen[k] = runden3(Math.min(1, max / 32767));
  }
  return spitzen;
}
