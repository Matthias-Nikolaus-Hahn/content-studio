import { runden3 } from '../zeit.mjs';

export const RAHMEN = 0.02; // 20 ms je Pegelwert

// Pro Rahmen: wird gesprochen? Schwelle = Rauschboden (10. Perzentil) + 10 dB.
// Übertragen aus test/whisper-adapter/whisper_scribe.py.
export function sprachpegel(samples, rate) {
  const n = Math.round(rate * RAHMEN);
  const db = [];
  for (let i = 0; i + n < samples.length; i += n) {
    let summe = 0;
    for (let k = i; k < i + n; k++) summe += samples[k] * samples[k];
    const rms = Math.sqrt(summe / n) || 1e-9;
    db.push(20 * Math.log10(rms / 32768));
  }
  const sortiert = [...db].sort((a, b) => a - b);
  const boden = sortiert[Math.max(0, Math.floor(sortiert.length / 10))] ?? -120;
  const schwelle = boden + 10;
  return { aktiv: db.map((x) => x > schwelle), schwelle };
}

// whisper.cpp dehnt Wörter über Pausen; gekürzt auf den hörbaren Teil werden die
// Pausen für den Rohschnitt sichtbar.
export function wortKuerzen(start, ende, aktiv) {
  if (ende - start < 0.6) return [start, ende];
  const a = Math.floor(start / RAHMEN);
  const b = Math.min(Math.floor(ende / RAHMEN), aktiv.length - 1);
  let erster = -1;
  let letzter = -1;
  for (let i = a; i <= b; i++) {
    if (aktiv[i]) {
      if (erster < 0) erster = i;
      letzter = i;
    }
  }
  if (erster < 0) return [start, ende];
  const neuStart = Math.max(start, erster * RAHMEN - 0.03);
  const neuEnde = Math.min(ende, (letzter + 1) * RAHMEN + 0.03);
  if (neuEnde - neuStart < 0.08) return [start, ende];
  return [neuStart, neuEnde];
}

export function wortSicherheit(tokens) {
  const echte = (tokens ?? []).filter((t) => !String(t.text).startsWith('[_') && typeof t.p === 'number');
  if (echte.length === 0) return null;
  return runden3(Math.min(...echte.map((t) => t.p)));
}

const GERAEUSCH = /^\[.*\]$|^\(.*\)$/;

export function rohZuWoertern(roh, aktiv, { versatz = 0 } = {}) {
  const woerter = [];
  for (const seg of roh.transcription ?? []) {
    const text = String(seg.text ?? '').trim();
    if (!text || GERAEUSCH.test(text)) continue;
    const [start, ende] = wortKuerzen(seg.offsets.from / 1000, seg.offsets.to / 1000, aktiv);
    woerter.push({ w: text, start: runden3(start + versatz), ende: runden3(ende + versatz), p: wortSicherheit(seg.tokens) });
  }
  return woerter;
}

export function woerterZuScribe(woerter, sprache) {
  const words = [];
  for (const w of woerter) {
    const vorher = words.at(-1);
    if (vorher && w.start > vorher.end) {
      words.push({ text: ' ', start: vorher.end, end: w.start, type: 'spacing', speaker_id: 'speaker_0' });
    }
    words.push({ text: w.w, start: w.start, end: w.ende, type: 'word', speaker_id: 'speaker_0' });
  }
  return {
    language_code: sprache,
    language_probability: 1.0,
    text: woerter.map((w) => w.w).join(' '),
    words,
    quelle: 'whisper.cpp (lokal)',
  };
}
