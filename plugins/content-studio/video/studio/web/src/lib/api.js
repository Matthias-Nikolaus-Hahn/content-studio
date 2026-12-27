const basis = (id) => `api/projekte/${encodeURIComponent(id)}`;

async function json(antwort) {
  const daten = await antwort.json().catch(() => ({ ok: false, fehler: `HTTP ${antwort.status}` }));
  return { status: antwort.status, ...daten };
}

export const ladeProjekte = () => fetch('api/projekte').then(json);
export const ladeProjekt = (id) => fetch(basis(id)).then(json);
export const ladeSchnitt = (id) => fetch(`${basis(id)}/schnitt`).then(json);
export const schreibeSchnitt = (id, schnittliste) => fetch(`${basis(id)}/schnitt`, {
  method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schnittliste }),
}).then(json);

// Projektpfade stehen in den JSON-Dateien immer mit / (Stufe 1/2).
export const dateiUrl = (id, relativ) => `${basis(id)}/datei/${relativ.split('/').map(encodeURIComponent).join('/')}`;
export const ladeDatei = (id, relativ) => fetch(dateiUrl(id, relativ)).then((a) => (a.ok ? a.json() : null));

export function beobachte(id, beiDatei) {
  const quelle = new EventSource(`${basis(id)}/ereignisse`);
  quelle.addEventListener('datei', (e) => beiDatei(JSON.parse(e.data).datei));
  return () => quelle.close();
}

export const phaseText = (phase) => (phase ? phase[0].toUpperCase() + phase.slice(1) : '');

const sende = (url, daten) => fetch(url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten),
}).then(json);

export const sendeEreignis = (id, daten) => sende(`${basis(id)}/ereignis`, daten);
export const aendereEinblendung = (id, daten) => sende(`${basis(id)}/einblendung`, daten);
export const aendereTon = (id, daten) => sende(`${basis(id)}/ton`, daten);
export const aendereFarbe = (id, daten) => sende(`${basis(id)}/farbe`, daten);
export const lookBild = (datei) => `api/looks/datei/${datei.split('/').map(encodeURIComponent).join('/')}`;
export const aendereKlang = (id, daten) => sende(`${basis(id)}/klang`, daten);
export const wechslePhase = (id, ziel) => sende(`${basis(id)}/phase`, { ziel });
export const setzeMarker = (id, daten) => sende(`${basis(id)}/marker`, daten);
export const loescheBaustein = (marke, daten) => sende(`api/marken/${encodeURIComponent(marke)}/baustein-loeschen`, daten);
export const ladeMarken = () => fetch('api/marken').then(json);
export const ladeStile = () => fetch('api/stile').then(json);
export const ladeAudio = () => fetch('api/audio').then(json);
export const loescheAudio = (datei) => sende('api/audio/loeschen', { datei });
export const audioDatei = (datei) => `api/audio/datei/${datei.split('/').map(encodeURIComponent).join('/')}`;
export const ladeStil = (stil, marke, ergaenzen = null) => {
  const q = new URLSearchParams();
  if (marke) q.set('marke', marke);
  if (ergaenzen) q.set('ergaenzen', ergaenzen);
  return fetch(`api/stile/${encodeURIComponent(stil)}${q.size ? `?${q}` : ''}`).then(json);
};
export const markenDatei = (marke, relativ) => `api/marken/${encodeURIComponent(marke)}/datei/${relativ.split('/').map(encodeURIComponent).join('/')}`;

// Aufs Projektboard: Ziel (Board, nächste Version) erfragen und nach Bestätigung hochladen.
export const boardZiel = (id, board) => fetch(`${basis(id)}/board/ziel${board ? `?board=${encodeURIComponent(board)}` : ''}`).then(json);
export const boardHochladen = (id, daten) => sende(`${basis(id)}/board/hochladen`, daten);
