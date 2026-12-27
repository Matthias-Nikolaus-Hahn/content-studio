// Spitzenwert je Pixelspalte für den Quellbereich [von, bis]. Die Wellenform liegt auf Spurzeit der Hauptspur.
export function wellenSpalten({ spitzen, rate, versatz = 0 }, von, bis, spalten) {
  const werte = new Array(Math.max(0, spalten)).fill(0);
  if (!spalten || bis <= von) return werte;
  const schritt = (bis - von) / spalten;
  for (let x = 0; x < spalten; x++) {
    const a = Math.round((von + x * schritt - versatz) * rate);
    const b = Math.max(a + 1, Math.round((von + (x + 1) * schritt - versatz) * rate));
    let max = 0;
    for (let i = Math.max(0, a); i < Math.min(spitzen.length, b); i++) if (spitzen[i] > max) max = spitzen[i];
    werte[x] = max;
  }
  return werte;
}

// Ohne Spread, weil die Liste bei langen Aufnahmen über 40 000 Werte hat.
export const hoechster = (spitzen) => spitzen.reduce((m, x) => (x > m ? x : m), 0);
