// Schalter ohne Wert. Alles andere mit -- erwartet einen Wert.
const SCHALTER = new Set(['neu', 'trotzdem', 'ja', 'quelle-loeschen']);

export function parseArgumente(argv) {
  const positionen = [];
  const optionen = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) {
      positionen.push(a);
      continue;
    }
    const roh = a.slice(2);
    const gleich = roh.indexOf('=');
    if (gleich >= 0) {
      optionen[roh.slice(0, gleich)] = roh.slice(gleich + 1);
      continue;
    }
    const naechstes = argv[i + 1];
    if (!SCHALTER.has(roh) && naechstes !== undefined && !naechstes.startsWith('--')) {
      optionen[roh] = naechstes;
      i++;
    } else {
      optionen[roh] = true;
    }
  }
  return { positionen, optionen };
}
