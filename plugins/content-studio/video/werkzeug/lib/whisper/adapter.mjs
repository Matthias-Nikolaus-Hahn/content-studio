import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { WerkzeugFehler } from '../ausgabe.mjs';
import { existiert } from '../dateien.mjs';
import { laufen } from '../programme.mjs';
import { lesePcm16Wav } from '../wav.mjs';
import { rohZuWoertern, sprachpegel } from './umwandeln.mjs';

// Kein Prompt (verschiebt Wortzeiten, wird auf Stille nachgeschrieben), DTW für genaue
// Wortzeiten, VAD gegen erfundene Wörter in Pausen. Siehe docs/video-use-test.md.
export function whisperArgumente(einst, wav, ausgabeBasis, sprache) {
  const w = einst.whisper;
  const args = [
    ...(w.vorArgumente ?? []),
    '-m', w.modell, '-l', sprache, '-f', wav,
    '--max-len', '1', '--split-on-word', '-oj', '-ojf', '-of', ausgabeBasis, '-np',
  ];
  if (w.dtw) args.push('--dtw', w.dtw);
  if (w.vad) args.push('--vad', '-vm', w.vad, '-vsd', '300', '-vp', '80');
  if (einst.gpu === 'keine') args.push('-ng');
  return args;
}

export function modellName(datei) {
  return path.basename(datei).replace(/^ggml-/, '').replace(/\.bin$/, '');
}

export async function transkribieren(einst, tondatei, { sprache = 'de', versatz = 0 } = {}) {
  for (const [name, datei] of [['Whisper-Modell', einst.whisper.modell], ['VAD-Modell', einst.whisper.vad]]) {
    if (datei && !(await existiert(datei))) {
      throw new WerkzeugFehler(`${name} fehlt: ${datei}`, { hinweis: 'node werkzeug/cli.mjs einrichtung zeigt den Download' });
    }
  }
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'vs-whisper-'));
  try {
    const wav = path.join(tmp, 'ton.wav');
    await laufen(einst.ffmpeg, ['-v', 'error', '-y', '-i', tondatei, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
    const basis = path.join(tmp, 'roh');
    const t0 = Date.now();
    await laufen(einst.whisper.programm, whisperArgumente(einst, wav, basis, sprache));
    const sekunden = Math.round((Date.now() - t0) / 100) / 10;
    const roh = JSON.parse(await readFile(`${basis}.json`, 'utf8'));
    const { samples, rate } = lesePcm16Wav(await readFile(wav));
    const { aktiv } = sprachpegel(samples, rate);
    return { woerter: rohZuWoertern(roh, aktiv, { versatz }), sekunden };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
