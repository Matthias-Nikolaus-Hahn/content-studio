// Wann welcher Sound oder welche Musik klingt, in Schnittzeit. Gilt für Ton-Phase und Abnahme (live im Browser)
// und die Endfassung (gemischt), damit alles gleich klingt. Ein Eintrag hängt an einer Einblendung (wandert beim
// Ziehen mit), an allen Mausklicks oder an einer festen Zeit; Musik bekommt meist eine Länge und Blenden.
export const STANDARD_PEGEL = -12;
export const SPUREN_TON = 3;
export const pegelFaktor = (db) => 10 ** ((Number.isFinite(Number(db)) ? Number(db) : STANDARD_PEGEL) / 20);
export const istMusik = (datei) => String(datei).startsWith('musik/');

export function soundZeiten(sounds = [], einblendungen = [], klicks = []) {
  const zeiten = [];
  for (const s of sounds) {
    const versatz = Number(s.versatz) || 0;
    const eintrag = (zeit) => zeiten.push({
      id: s.id, datei: s.datei, spur: s.spur ?? 1, pegel: s.pegel ?? STANDARD_PEGEL, zeit: Math.round((zeit + versatz) * 1000) / 1000,
      dauer: s.dauer ?? null, einblenden: s.einblenden ?? 0, ausblenden: s.ausblenden ?? 0,
    });
    if (s.einblendung) {
      const e = einblendungen.find((x) => x.id === s.einblendung);
      if (e) eintrag(s.am === 'ende' ? e.start + e.dauer : e.start);
    } else if (s.klicks) {
      for (const k of klicks) eintrag(k.zeit);
    } else if (Number.isFinite(Number(s.zeit))) eintrag(Number(s.zeit));
  }
  return zeiten.filter((z) => z.zeit >= 0).sort((a, b) => a.zeit - b.zeit);
}

// Lautstärke an einer Stelle innerhalb eines Einsatzes (für die Live-Wiedergabe mit Blenden).
export function blendeBei(z, lokal) {
  let f = 1;
  if (z.einblenden > 0 && lokal < z.einblenden) f = Math.min(f, lokal / z.einblenden);
  if (z.dauer && z.ausblenden > 0 && lokal > z.dauer - z.ausblenden) f = Math.min(f, (z.dauer - lokal) / z.ausblenden);
  return Math.max(0, Math.min(1, f));
}
