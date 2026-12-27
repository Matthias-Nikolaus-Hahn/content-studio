#!/usr/bin/env node
import { parseArgumente } from './lib/argumente.mjs';
import { WerkzeugFehler, zeile } from './lib/ausgabe.mjs';
import { ladeEinstellungen } from './lib/einstellungen.mjs';

// Zweiteilige Befehle („transkript packen“) stehen als ein Schlüssel mit Leerzeichen.
const BEFEHLE = {
  einstellungen: () => import('./befehle/einstellungen.mjs'),
  einrichtung: () => import('./befehle/einrichtung.mjs'),
  adresse: () => import('./befehle/adresse.mjs'),
  import: () => import('./befehle/import.mjs'),
  proxy: () => import('./befehle/proxy.mjs'),
  freistellen: () => import('./befehle/freistellen.mjs'),
  transkribieren: () => import('./befehle/transkribieren.mjs'),
  'transkript packen': () => import('./befehle/transkript-packen.mjs'),
  'schnitt lesen': () => import('./befehle/schnitt.mjs').then((m) => ({ ausfuehren: m.lesen })),
  'schnitt schreiben': () => import('./befehle/schnitt.mjs').then((m) => ({ ausfuehren: m.schreiben })),
  'schnitt pruefen': () => import('./befehle/schnitt.mjs').then((m) => ({ ausfuehren: m.pruefen })),
  'schnitt anlegen': () => import('./befehle/schnitt.mjs').then((m) => ({ ausfuehren: m.anlegen })),
  lauschen: () => import('./befehle/verbindung.mjs').then((m) => ({ ausfuehren: m.lauschen })),
  offen: () => import('./befehle/verbindung.mjs').then((m) => ({ ausfuehren: m.offen })),
  antworten: () => import('./befehle/verbindung.mjs').then((m) => ({ ausfuehren: m.antworten })),
  status: () => import('./befehle/verbindung.mjs').then((m) => ({ ausfuehren: m.status })),
  'marker liste': () => import('./befehle/marker.mjs').then((m) => ({ ausfuehren: m.liste })),
  'marker erledigt': () => import('./befehle/marker.mjs').then((m) => ({ ausfuehren: m.erledigt })),
  ansicht: () => import('./befehle/ansicht.mjs'),
  'marke ableiten': () => import('./befehle/marke.mjs').then((m) => ({ ausfuehren: m.ableiten })),
  'marke abgleichen': () => import('./befehle/marke.mjs').then((m) => ({ ausfuehren: m.abgleichen })),
  'marke liste': () => import('./befehle/marke.mjs').then((m) => ({ ausfuehren: m.liste })),
  'marke vorschau': () => import('./befehle/marke.mjs').then((m) => ({ ausfuehren: m.vorschau })),
  'stil liste': () => import('./befehle/stil.mjs').then((m) => ({ ausfuehren: m.liste })),
  'stil zeigen': () => import('./befehle/stil.mjs').then((m) => ({ ausfuehren: m.zeigen })),
  'weitergeben-render': () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.weitergebenRender })),
  maus: () => import('./befehle/maus.mjs'),
  klicks: () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.klicks })),
  'einblendung neu': () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.einblendungNeu })),
  'einblendung aendern': () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.einblendungAendern })),
  'einblendung entfernen': () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.einblendungEntfernen })),
  'einblendung liste': () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.einblendungListe })),
  'sound liste': () => import('./befehle/sound.mjs').then((m) => ({ ausfuehren: m.liste })),
  'sound setzen': () => import('./befehle/sound.mjs').then((m) => ({ ausfuehren: m.setzen })),
  'sound entfernen': () => import('./befehle/sound.mjs').then((m) => ({ ausfuehren: m.entfernen })),
  'farbe liste': () => import('./befehle/farbe.mjs').then((m) => ({ ausfuehren: m.liste })),
  'farbe setzen': () => import('./befehle/farbe.mjs').then((m) => ({ ausfuehren: m.setzen })),
  'farbe bogen': () => import('./befehle/farbe.mjs').then((m) => ({ ausfuehren: m.bogen })),
  'farbe probe': () => import('./befehle/farbe.mjs').then((m) => ({ ausfuehren: m.probe })),
  'klang probe': () => import('./befehle/klang.mjs').then((m) => ({ ausfuehren: m.probe })),
  'klang messen': () => import('./befehle/klang.mjs').then((m) => ({ ausfuehren: m.messen })),
  'untertitel bauen': () => import('./befehle/untertitel.mjs'),
  'entwurf bereit': () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.entwurfBereit })),
  phase: () => import('./befehle/abnahme.mjs').then((m) => ({ ausfuehren: m.phase })),
  rendern: () => import('./befehle/endfassung.mjs').then((m) => ({ ausfuehren: m.rendern })),
  vorschaufassung: () => import('./befehle/vorschaufassung.mjs'),
  selbstpruefung: () => import('./befehle/selbstpruefung.mjs'),
  'regeln vorschlagen': () => import('./befehle/regeln.mjs').then((m) => ({ ausfuehren: m.vorschlagen })),
  'regeln uebernehmen': () => import('./befehle/regeln.mjs').then((m) => ({ ausfuehren: m.uebernehmen })),
  aufraeumen: () => import('./befehle/aufraeumen.mjs'),
};

function befehlFinden(positionen) {
  const zwei = positionen.slice(0, 2).join(' ');
  if (positionen.length >= 2 && BEFEHLE[zwei]) return { name: zwei, rest: positionen.slice(2) };
  if (BEFEHLE[positionen[0]]) return { name: positionen[0], rest: positionen.slice(1) };
  return null;
}

async function main() {
  const { positionen, optionen } = parseArgumente(process.argv.slice(2));
  const gefunden = befehlFinden(positionen);
  if (!gefunden) {
    throw new WerkzeugFehler(`Unbekannter Befehl: ${positionen.join(' ') || '(keiner)'}`, {
      code: 2,
      hinweis: `Bekannte Befehle: ${Object.keys(BEFEHLE).join(', ')}`,
    });
  }
  const modul = await BEFEHLE[gefunden.name]();
  const einstellungen = await ladeEinstellungen();
  return modul.ausfuehren({ positionen: gefunden.rest, optionen, einstellungen });
}

main().then(
  (ergebnis) => {
    const { ok = true, ...rest } = ergebnis ?? {};
    process.stdout.write(zeile({ ok, ...rest }));
    if (!ok) process.exitCode = 3;
  },
  (fehler) => {
    const bekannt = fehler instanceof WerkzeugFehler;
    process.stdout.write(zeile({
      ok: false,
      fehler: fehler.message,
      hinweis: bekannt ? fehler.hinweis : 'Unerwarteter Fehler. Mit VIDEO_STUDIO_DEBUG=1 erneut ausführen, um den Stack zu sehen.',
    }));
    if (process.env.VIDEO_STUDIO_DEBUG) process.stderr.write(`${fehler.stack}\n`);
    process.exitCode = bekannt ? fehler.code : 1;
  },
);
