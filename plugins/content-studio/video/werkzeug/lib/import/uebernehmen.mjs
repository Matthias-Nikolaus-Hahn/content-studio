import path from 'node:path';
import { copyFile, readdir, stat } from 'node:fs/promises';
import { laufen, medienInfo } from '../programme.mjs';
import { projektPfad } from '../projekt.mjs';

export async function groesse(spur) {
  if (!spur.hls) return (await stat(spur.quelle)).size;
  const ordner = path.dirname(spur.quelle);
  const praefix = path.basename(spur.quelle, '.m3u8');
  let summe = 0;
  for (const d of await readdir(ordner)) {
    if (d.startsWith(praefix)) summe += (await stat(path.join(ordner, d))).size;
  }
  return summe;
}

export async function spurUebernehmen(einst, spur, projektOrdner) {
  let endung = path.extname(spur.quelle).toLowerCase();
  if (spur.hls) endung = (await medienInfo(einst, spur.quelle)).video ? '.mp4' : '.m4a';
  const relativ = `quelle/${spur.name}${endung}`;
  const ziel = projektPfad(projektOrdner, relativ);
  if (spur.hls) {
    await laufen(einst.ffmpeg, ['-v', 'error', '-y', '-i', spur.quelle, '-c', 'copy', '-movflags', '+faststart', ziel]);
  } else {
    await copyFile(spur.quelle, ziel);
  }
  return relativ;
}
