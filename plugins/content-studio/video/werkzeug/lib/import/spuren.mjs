import { WerkzeugFehler } from '../ausgabe.mjs';
import { runden3 } from '../zeit.mjs';

export function haupttonWaehlen(spuren) {
  const mitTon = spuren.filter((s) => s.ton);
  const wahl = mitTon.find((s) => s.name === 'ton') ?? mitTon.find((s) => s.name === 'kamera') ?? mitTon[0];
  if (!wahl) {
    throw new WerkzeugFehler('Keine Spur mit Ton gefunden, ohne Ton gibt es kein Transkript', {
      hinweis: 'Mikrofonspur mit importieren (Screen Studio: Mikrofon in der Aufnahme aktivieren; OBS: Tonspur als eigene Datei) oder eine Datei mit Ton wählen',
    });
  }
  return wahl.name;
}

export function gesamtDauer(spuren) {
  return runden3(Math.max(...spuren.map((s) => (s.versatz ?? 0) + s.dauer)));
}
