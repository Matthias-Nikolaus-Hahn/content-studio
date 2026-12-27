// Reine Funktionen: geben eine neue Schnittliste zurück oder null, wenn die Aktion hier nicht geht.
// Kopie über JSON, damit es auch mit den Proxys von Svelte-$state funktioniert.
const MIN = 0.1;
const kopie = (x) => JSON.parse(JSON.stringify(x));
const r3 = (x) => Math.round(x * 1000) / 1000;
const finde = (liste, id) => liste.clips.findIndex((c) => c.id === id);

export function neueClipId(liste) {
  const max = liste.clips.reduce((m, c) => Math.max(m, Number(/^c(\d+)$/.exec(c.id)?.[1] ?? 0)), 0);
  return `c${max + 1}`;
}

export function teilen(liste, id, q) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const c = liste.clips[i];
  if (q <= c.ein + MIN || q >= c.aus - MIN) return null;
  const neu = kopie(liste);
  const zweiter = { ...neu.clips[i], id: neueClipId(liste), ein: r3(q), luftVorMs: 0 };
  neu.clips[i] = { ...neu.clips[i], aus: r3(q), luftNachMs: 0 };
  neu.clips.splice(i + 1, 0, zweiter);
  return neu;
}

export function kuerzeAnfang(liste, id, q) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const c = liste.clips[i];
  if (q <= c.ein || q >= c.aus - MIN) return null;
  const neu = kopie(liste);
  neu.clips[i].ein = r3(q);
  return neu;
}

export function kuerzeEnde(liste, id, q) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const c = liste.clips[i];
  if (q >= c.aus || q <= c.ein + MIN) return null;
  const neu = kopie(liste);
  neu.clips[i].aus = r3(q);
  return neu;
}

export function loeschen(liste, id) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const neu = kopie(liste);
  neu.clips.splice(i, 1);
  return neu;
}

// id null: alle Clips und luftStandardMs.
export function setzeLuft(liste, id, ms, seite = 'beide') {
  const wert = Math.max(0, Math.min(2000, Math.round(ms)));
  const neu = kopie(liste);
  const ziele = id ? neu.clips.filter((c) => c.id === id) : neu.clips;
  if (!ziele.length && id) return null;
  for (const c of ziele) {
    if (seite !== 'nach') c.luftVorMs = wert;
    if (seite !== 'vor') c.luftNachMs = wert;
  }
  if (!id) neu.luftStandardMs = wert;
  return neu;
}

export function setzeAnsicht(liste, id, ansicht) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const neu = kopie(liste);
  neu.clips[i].ansicht = ansicht;
  return neu;
}

// Ecke des Kamerakreises für einen Clip; ein leerer Wert heißt: Ecke des Videostils.
export function setzeEcke(liste, id, ecke) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const neu = kopie(liste);
  if (ecke) neu.clips[i].ecke = ecke;
  else delete neu.clips[i].ecke;
  return neu;
}

// Blende am Anfang eines Clips (Übergang vom vorigen); leere Art heißt harter Schnitt.
export function setzeBlende(liste, id, art, dauer = 0.5) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const neu = kopie(liste);
  if (art) neu.clips[i].blende = { art, dauer };
  else delete neu.clips[i].blende;
  return neu;
}

// Ausschnitt im Hochformat (Klick ins Bild, Zoom-Auswahl); null heißt: wie der Stil.
export function setzeAusschnitt(liste, id, ausschnitt) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const neu = kopie(liste);
  neu.clips[i].ausschnitt = ausschnitt ? { x: ausschnitt.x, y: ausschnitt.y, zoom: ausschnitt.zoom } : null;
  return neu;
}

// Grenzen in der Quelle: Ende des Clips davor und Anfang des Clips danach (nach Quellzeit, nicht nach Reihenfolge).
function nachbarGrenzen(liste, clip, dauer) {
  let links = 0;
  let rechts = dauer;
  for (const d of liste.clips) {
    if (d.id === clip.id) continue;
    if (d.aus <= clip.ein + 1e-6) links = Math.max(links, d.aus);
    if (d.ein >= clip.aus - 1e-6) rechts = Math.min(rechts, d.ein);
  }
  return { links, rechts };
}

export function randZiehen(liste, id, seite, q, dauer) {
  const i = finde(liste, id);
  if (i < 0) return null;
  const c = liste.clips[i];
  const { links, rechts } = nachbarGrenzen(liste, c, dauer);
  const neu = kopie(liste);
  if (seite === 'ein') neu.clips[i].ein = r3(Math.min(Math.max(q, links), c.aus - MIN));
  else neu.clips[i].aus = r3(Math.max(Math.min(q, rechts), c.ein + MIN));
  return neu;
}
