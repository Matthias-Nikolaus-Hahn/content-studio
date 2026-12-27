import { WerkzeugFehler } from './ausgabe.mjs';
import { runden3 } from './zeit.mjs';
import { pcmVonFfmpeg } from './wav.mjs';
import { projektPfad } from './projekt.mjs';

const ABTASTRATE = 8000;

export function rmsHuellkurve(samples, abtastrate, rate) {
  const n = Math.floor(abtastrate / rate);
  const laenge = Math.floor(samples.length / n);
  const aus = new Float32Array(laenge);
  for (let k = 0; k < laenge; k++) {
    let summe = 0;
    for (let i = k * n; i < (k + 1) * n; i++) summe += samples[i] * samples[i];
    aus[k] = Math.sqrt(summe / n) / 32768;
  }
  return aus;
}

export async function huellkurve(einst, datei, { rate = 100, maxSekunden = 180 } = {}) {
  const samples = await pcmVonFfmpeg(einst, datei, { abtastrate: ABTASTRATE, maxSekunden });
  return rmsHuellkurve(samples, ABTASTRATE, rate);
}

function normieren(x) {
  let mittel = 0;
  for (const v of x) mittel += v;
  mittel /= x.length || 1;
  let varianz = 0;
  for (const v of x) varianz += (v - mittel) ** 2;
  const abw = Math.sqrt(varianz / (x.length || 1)) || 1;
  return Float32Array.from(x, (v) => (v - mittel) / abw);
}

// versatz = Stelle auf der Bezugs-Zeitachse, an der Sekunde 0 der anderen Spur liegt.
// Für Versatz v (in Blöcken) gilt andere[i] ≈ bezug[i + v].
export function besterVersatz(bezug, andere, { rate = 100, maxVersatzS = 60, minUeberlappS = 10 } = {}) {
  const a = normieren(bezug);
  const b = normieren(andere);
  const maxV = Math.round(maxVersatzS * rate);
  const minN = Math.round(minUeberlappS * rate);
  let bester = { v: 0, wert: -Infinity };
  for (let v = -maxV; v <= maxV; v++) {
    const iStart = Math.max(0, -v);
    const iEnde = Math.min(b.length, a.length - v);
    const n = iEnde - iStart;
    if (n < minN) continue;
    let summe = 0;
    for (let i = iStart; i < iEnde; i++) summe += a[i + v] * b[i];
    const wert = summe / n;
    if (wert > bester.wert) bester = { v, wert };
  }
  if (bester.wert === -Infinity) {
    throw new WerkzeugFehler(`Spuren zu kurz für den Abgleich (unter ${minUeberlappS} s Überlappung)`, {
      hinweis: 'Versatz in projekt.json von Hand setzen',
    });
  }
  return { versatz: runden3(bester.v / rate), guete: runden3(Math.max(0, Math.min(1, bester.wert))) };
}

// Die gemeinsame Zeitachse beginnt beim frühesten Spurstart. Startete eine Spur vor der
// Bezugsspur (negativer Versatz), werden alle Versätze so verschoben, dass keiner unter 0 liegt.
// Sonst wäre die Gesamtdauer zu kurz und Wortzeiten könnten negativ werden.
export function achseAbNull(spuren) {
  const kleinster = Math.min(0, ...spuren.map((s) => s.versatz ?? 0));
  return spuren.map((s) => ({ ...s, versatz: runden3((s.versatz ?? 0) - kleinster) }));
}

export async function spurenAbgleichen(einst, spuren, projektOrdner) {
  const hinweise = [];
  const mitTon = spuren.filter((s) => s.ton);
  if (mitTon.length < 2) {
    return { spuren: spuren.map((s) => ({ ...s, versatz: 0, abgleich: s.ton ? 'bezug' : 'ohne-ton' })), hinweise };
  }
  const bezug = mitTon.find((s) => s.name === 'ton') ?? mitTon[0];
  const bezugKurve = await huellkurve(einst, projektPfad(projektOrdner, bezug.datei));
  const ergebnis = [];
  for (const s of spuren) {
    if (s === bezug) {
      ergebnis.push({ ...s, versatz: 0, abgleich: 'bezug' });
    } else if (!s.ton) {
      ergebnis.push({ ...s, versatz: 0, abgleich: 'ohne-ton' });
      hinweise.push(`Spur ${s.name} hat keinen Ton, Versatz 0 angenommen. Bei Bedarf in projekt.json von Hand setzen.`);
    } else {
      const { versatz, guete } = besterVersatz(bezugKurve, await huellkurve(einst, projektPfad(projektOrdner, s.datei)));
      if (guete < 0.3) hinweise.push(`Abgleich von ${s.name} unsicher (Güte ${guete}), bitte im Studio prüfen.`);
      ergebnis.push({ ...s, versatz, abgleich: 'ton', guete });
    }
  }
  return { spuren: achseAbNull(ergebnis), hinweise };
}
