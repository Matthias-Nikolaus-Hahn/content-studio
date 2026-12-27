import { WerkzeugFehler } from './ausgabe.mjs';
import { laufen } from './programme.mjs';

// Buffer kann an einer ungeraden Stelle im Speicher beginnen; Int16Array braucht
// eine gerade. Deshalb wird in einen eigenen ArrayBuffer kopiert.
export function pcm16(buf) {
  const laenge = buf.length - (buf.length % 2);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + laenge);
  return new Int16Array(ab);
}

export function lesePcm16Wav(buf) {
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new WerkzeugFehler('Keine WAV-Datei');
  }
  let pos = 12;
  let rate = 0;
  let kanaele = 0;
  let bits = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString('ascii', pos, pos + 4);
    const groesse = buf.readUInt32LE(pos + 4);
    const inhalt = pos + 8;
    if (id === 'fmt ') {
      kanaele = buf.readUInt16LE(inhalt + 2);
      rate = buf.readUInt32LE(inhalt + 4);
      bits = buf.readUInt16LE(inhalt + 14);
    } else if (id === 'data') {
      if (bits !== 16) throw new WerkzeugFehler(`WAV mit ${bits} Bit, erwartet 16`);
      return { rate, kanaele, samples: pcm16(buf.subarray(inhalt, Math.min(buf.length, inhalt + groesse))) };
    }
    pos = inhalt + groesse + (groesse % 2);
  }
  throw new WerkzeugFehler('WAV ohne Daten');
}

export async function pcmVonFfmpeg(einst, datei, { abtastrate, maxSekunden = null }) {
  const args = ['-v', 'error'];
  if (maxSekunden) args.push('-t', String(maxSekunden));
  args.push('-i', datei, '-vn', '-ac', '1', '-ar', String(abtastrate), '-f', 's16le', 'pipe:1');
  const { stdout } = await laufen(einst.ffmpeg, args, { encoding: 'buffer' });
  return pcm16(stdout);
}
