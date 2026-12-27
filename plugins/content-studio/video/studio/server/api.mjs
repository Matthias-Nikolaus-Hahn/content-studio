import path from 'node:path';
import { readdir } from 'node:fs/promises';
import { existiert, leseJson } from '../../werkzeug/lib/dateien.mjs';
import { ZURUECK_IN_FEINSCHNITT_AUS, leseProjekt, schreibeProjekt, wechslePhase, setzePhase, zurueckInAbnahme, zurueckInFeinschnitt } from '../../werkzeug/lib/projekt.mjs';
import { leseSchnitt, schreibeSchnitt } from '../../werkzeug/lib/schnitt.mjs';
import { sendeDatei } from './dateien.mjs';
import { WerkzeugFehler } from '../../werkzeug/lib/ausgabe.mjs';
import { haengeEreignisAn } from '../../werkzeug/lib/ereignisse.mjs';
import { schreibeChatNachricht } from '../../werkzeug/lib/chat.mjs';
import { aendereEinblendung, entferneEinblendung, neueEinblendung } from '../../werkzeug/lib/einblendungen.mjs';
import { leseMarker, offeneMarker, setzeMarker } from '../../werkzeug/lib/marker.mjs';
import { NAME_MUSTER, leseProfil, listeMarken, quelleStand, loescheBaustein } from '../../werkzeug/lib/marke.mjs';
import { leseStil, listeStile, stilErgaenzen, stilMitMarke } from '../../werkzeug/lib/videostil.mjs';
import { ladeEinstellungen } from '../../werkzeug/lib/einstellungen.mjs';
import * as farbeBefehle from '../../werkzeug/befehle/farbe.mjs';
import * as klangBefehle from '../../werkzeug/befehle/klang.mjs';
import { alsMarkenStandard, markenStandard } from '../../werkzeug/lib/standard.mjs';
import { LOOKS_ORDNER } from '../../werkzeug/lib/farbe.mjs';
import { boardVerfuegbar, erstelleBoard } from '../../werkzeug/lib/board.mjs';
import { dauerText, mitHinweis, vorschaufassungSichern } from '../../werkzeug/befehle/vorschaufassung.mjs';
import { projektPfad } from '../../werkzeug/lib/projekt.mjs';
import { boardStand } from '../web/src/lib/board.js';
import { aendereSound, audioOrdner, entferneSound, listeAudio, loescheAudio, setzeSound } from '../../werkzeug/lib/sounds.mjs';

export function sendeJson(res, status, daten) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(daten));
}

// Projekt-Id ist der Ordnername in der Ablage, nie ein Pfad.
function projektOrdner(ablage, id) {
  if (!id || id === '.' || id === '..' || /[\\/\0]/.test(id)) return null;
  return path.join(ablage, id);
}

function leseKoerper(req, max = 5 * 1024 * 1024) {
  return new Promise((ok, fehler) => {
    const teile = [];
    let laenge = 0;
    req.on('data', (d) => {
      laenge += d.length;
      if (laenge > max) { fehler(new Error('Anfrage zu groß')); req.destroy(); } else teile.push(d);
    });
    req.on('end', () => ok(Buffer.concat(teile).toString('utf8')));
    req.on('error', fehler);
  });
}

export async function listeProjekte(ablage) {
  let eintraege = [];
  try { eintraege = await readdir(ablage, { withFileTypes: true }); } catch { return []; }
  const projekte = [];
  for (const e of eintraege) {
    if (!e.isDirectory()) continue;
    const datei = path.join(ablage, e.name, 'projekt.json');
    if (!(await existiert(datei))) continue;
    try {
      const p = await leseJson(datei);
      projekte.push({ id: e.name, name: p.name, phase: p.phase, marke: p.marke, stil: p.stil, format: p.format, erstellt: p.erstellt, dauer: p.dauer });
    } catch {
      projekte.push({ id: e.name, name: e.name, phase: 'unlesbar' });
    }
  }
  return projekte.sort((a, b) => String(b.erstellt ?? '').localeCompare(String(a.erstellt ?? '')));
}

async function schnittSchreiben(req, res, ordner) {
  let liste;
  try {
    liste = JSON.parse(await leseKoerper(req)).schnittliste;
  } catch {
    return sendeJson(res, 400, { ok: false, fehler: 'Kein gültiges JSON mit "schnittliste"' });
  }
  try {
    return sendeJson(res, 200, { ok: true, schnittliste: await schreibeSchnitt(ordner, liste, { von: 'studio' }) });
  } catch (f) {
    if (f.art === 'konflikt') return sendeJson(res, 409, { ok: false, art: 'konflikt', fehler: f.message, aktuell: f.aktuell });
    if (f.art === 'ungueltig') return sendeJson(res, 422, { ok: false, art: 'ungueltig', fehler: f.message, probleme: f.probleme });
    throw f;
  }
}

// Erwartbare Fehler (falsche Eingabe) als 400 mit Meldung, alles andere geht an den 500er im Server.
async function eingabe(req, res, arbeit) {
  let daten;
  try {
    daten = JSON.parse(await leseKoerper(req));
  } catch {
    return sendeJson(res, 400, { ok: false, fehler: 'Kein gültiges JSON' });
  }
  try {
    return sendeJson(res, 200, { ok: true, ...(await arbeit(daten)) });
  } catch (f) {
    if (f instanceof WerkzeugFehler) return sendeJson(res, 400, { ok: false, fehler: f.message, hinweis: f.hinweis });
    throw f;
  }
}

// Aus dem Studio: Chat, Weitergeben (Feinschnitt), Feedback, Abnehmen und zurück in den Feinschnitt (Abnahme, Phase 8).
// Phasen, in denen das Studio die Abnahme zeigt (gleich wie ABNAHME_PHASEN in web/src/lib/abnahme.js).
const ABNAHME_PHASEN = ['anordnen', 'ton', 'abnahme', 'rendern', 'fertig'];
const STUDIO_ARTEN = ['chat', 'weitergeben', 'feedback', 'abnehmen', 'feinschnitt', 'nachbessern'];

function ereignisAnnehmen(req, res, ordner) {
  return eingabe(req, res, async ({ art, text = '', abspielkopf, quelle, clip }) => {
    if (!STUDIO_ARTEN.includes(art)) throw new WerkzeugFehler(`Aus dem Studio nicht möglich: ${art}`, { code: 2 });
    if (art === 'chat' && !String(text).trim()) throw new WerkzeugFehler('Leere Nachricht', { code: 2 });
    const projekt = await leseProjekt(ordner);
    // Feedback auch nach der Endfassung (Phase fertig): führt zurück in die Abnahme.
    const nachbessern = art === 'feedback' && projekt.phase === 'fertig';
    // Zurück in den Feinschnitt geht auch, während Claude noch an der Animation arbeitet.
    const zurueck = art === 'feinschnitt' && ZURUECK_IN_FEINSCHNITT_AUS.includes(projekt.phase);
    if (['feedback', 'abnehmen', 'feinschnitt'].includes(art) && projekt.phase !== 'abnahme' && !nachbessern && !zurueck) {
      throw new WerkzeugFehler(`Geht nur in der Abnahme (Phase ist ${projekt.phase})`, { code: 2 });
    }
    if (art === 'nachbessern' && projekt.phase !== 'fertig') {
      throw new WerkzeugFehler(`Zurück in die Abnahme geht nur nach der Endfassung (Phase ist ${projekt.phase})`, { code: 2 });
    }
    let marker;
    if (art === 'feedback') {
      marker = offeneMarker(await leseMarker(ordner), projekt.entwurf).map((m) => m.id);
      if (!marker.length) {
        throw new WerkzeugFehler(`Keine offenen Marker zu Entwurf ${projekt.entwurf}`, {
          code: 2, hinweis: 'Erst mit M einen Marker setzen, oder „Abnehmen und rendern“',
        });
      }
    }
    const ereignis = await haengeEreignisAn(ordner, { art, text, abspielkopf, quelle, clip, marker });
    const notiz = (t) => schreibeChatNachricht(ordner, { von: 'studio', text: t, ereignis: ereignis.nr });
    if (art === 'chat') await schreibeChatNachricht(ordner, { von: 'nutzer', text, ereignis: ereignis.nr });
    if (art === 'weitergeben') {
      await markenStandard(ordner);
      await setzePhase(ordner, 'weitergegeben');
      await notiz('Feinschnitt weitergegeben.');
    }
    if (art === 'feedback' && nachbessern) {
      await zurueckInAbnahme(ordner);
      await notiz(`Feedback zur Endfassung (Entwurf ${projekt.entwurf}) gespeichert: ${marker.length} Marker. Das Projekt ist zurück in der Abnahme.`);
    } else if (art === 'feedback') await notiz(`Feedback zu Entwurf ${projekt.entwurf} gespeichert: ${marker.length} Marker.`);
    if (art === 'nachbessern') {
      await zurueckInAbnahme(ordner);
      await notiz(`Zurück in der Abnahme (Entwurf ${projekt.entwurf}). Bausteine lassen sich wieder ziehen; nach dem Abnehmen wird neu gerendert.`);
    }
    if (art === 'feinschnitt') {
      await zurueckInFeinschnitt(ordner);
      await notiz(`Zurück im Feinschnitt (nach Entwurf ${projekt.entwurf}). Die Einblendungen bleiben erhalten.`);
    }
    if (art === 'abnehmen') {
      await setzePhase(ordner, 'rendern');
      await notiz(`Entwurf ${projekt.entwurf} abgenommen.`);
    }
    return { ereignis };
  });
}

// Im Feinschnitt liegen Marker auf der Quellzeit, in der Abnahme auf der Schnittzeit des Entwurfs.
function markerAnnehmen(req, res, ordner) {
  return eingabe(req, res, async ({ zeit, text, abspielkopf, clip }) => {
    const projekt = await leseProjekt(ordner);
    const abnahme = ABNAHME_PHASEN.includes(projekt.phase);
    const marker = await setzeMarker(ordner, abnahme ? { zeit, text, achse: 'schnitt', entwurf: projekt.entwurf } : { zeit, text });
    const ereignis = await haengeEreignisAn(ordner, {
      art: 'marker', text, abspielkopf, quelle: abnahme ? null : zeit, clip, marker: marker.id,
    });
    return { marker, ereignis };
  });
}

const unbekannt = (res) => sendeJson(res, 404, { ok: false, fehler: 'Unbekannte Adresse' });

// /api/marken, /api/marken/<marke>, /api/marken/<marke>/datei/<pfad…>
async function markenApi(req, res, teile, marken) {
  if (!teile.length) return sendeJson(res, 200, { ok: true, marken: await listeMarken(marken) });
  const [marke, was, ...rest] = teile;
  if (!NAME_MUSTER.test(marke)) return unbekannt(res);
  if (was === 'datei') return sendeDatei(req, res, path.join(marken, marke), rest);
  if (was === 'baustein-loeschen' && req.method === 'POST') {
    return eingabe(req, res, async ({ name, format }) => loescheBaustein(marke, String(name), String(format), marken));
  }
  if (was) return unbekannt(res);
  try {
    const profil = await leseProfil(marke, marken);
    return sendeJson(res, 200, { ok: true, profil, quelle: await quelleStand(profil) });
  } catch (f) {
    if (f instanceof WerkzeugFehler) return sendeJson(res, 404, { ok: false, fehler: f.message });
    throw f;
  }
}

// /api/audio, /api/audio/datei/<sounds|musik>/<kategorie>/<datei>, POST /api/audio/loeschen
async function audioApi(req, res, teile) {
  const ordner = audioOrdner();
  if (!teile.length) return sendeJson(res, 200, { ok: true, ...(await listeAudio(ordner)) });
  const [was, ...rest] = teile;
  if (was === 'datei' && rest[0] !== 'papierkorb') return sendeDatei(req, res, ordner, rest);
  if (was === 'loeschen' && req.method === 'POST') return eingabe(req, res, async ({ datei }) => loescheAudio(datei, ordner));
  return unbekannt(res);
}

// /api/stile, /api/stile/<stil>?marke=m, /api/stile/<stil>/datei/<pfad…>
async function stileApi(req, res, teile, url, { stile, marken }) {
  if (!teile.length) return sendeJson(res, 200, { ok: true, stile: await listeStile(stile) });
  const [name, was, ...rest] = teile;
  if (!NAME_MUSTER.test(name)) return unbekannt(res);
  if (was === 'datei') return sendeDatei(req, res, path.join(stile, name), rest);
  if (was) return unbekannt(res);
  try {
    const stil = await leseStil(name, stile);
    const marke = url.searchParams.get('marke');
    const profil = marke ? await leseProfil(marke, marken).catch(() => null) : null;
    // ?ergaenzen=screencast|kamera: Bausteine anderer Stile für die Ansichten je Clip (Feinschnitt-Vorschau).
    const ergaenzen = url.searchParams.get('ergaenzen');
    return sendeJson(res, 200, { ok: true, stil: await stilErgaenzen(stilMitMarke(stil, profil), ergaenzen, stile) });
  } catch (f) {
    if (f instanceof WerkzeugFehler) return sendeJson(res, 404, { ok: false, fehler: f.message });
    throw f;
  }
}

// Baustein in der Abnahme-Zeitleiste verschoben oder in der Länge gezogen.
async function einblendungAendern(req, res, ordner) {
  let daten;
  try { daten = JSON.parse(await leseKoerper(req)); } catch { return sendeJson(res, 400, { ok: false, fehler: 'Kein gültiges JSON' }); }
  const projekt = await leseProjekt(ordner);
  if (projekt.phase !== 'anordnen') return sendeJson(res, 409, { ok: false, fehler: 'Bausteine lassen sich nur in der Phase Animation verschieben' });
  try {
    if (daten.aktion === 'entfernen') return sendeJson(res, 200, { ok: true, ...(await entferneEinblendung(ordner, String(daten.id))) });
    const zahl = (x) => (x === undefined ? undefined : Number(x));
    // Allgemeines Abdunkeln (ohne Baustein) im Studio anlegen.
    if (daten.aktion === 'abdunkeln') {
      const einblendung = await neueEinblendung(ordner, { baustein: 'abdunkeln', start: zahl(daten.start), dauer: zahl(daten.dauer), abdunkeln: zahl(daten.abdunkeln), spur: zahl(daten.spur) });
      return sendeJson(res, 200, { ok: true, einblendung });
    }
    const einblendung = await aendereEinblendung(ordner, String(daten.id), { start: zahl(daten.start), dauer: zahl(daten.dauer), spur: zahl(daten.spur), lage: daten.lage, abdunkeln: zahl(daten.abdunkeln) });
    return sendeJson(res, 200, { ok: true, einblendung });
  } catch (f) {
    if (f instanceof WerkzeugFehler) return sendeJson(res, 422, { ok: false, fehler: f.message });
    throw f;
  }
}

// Ton-Phase: Sound oder Musik aus der Bibliothek einfügen, verschieben, kürzen, Pegel, entfernen.
function tonAendern(req, res, ordner) {
  return eingabe(req, res, async ({ aktion, id, ...werte }) => {
    const projekt = await leseProjekt(ordner);
    if (projekt.phase !== 'ton') throw new WerkzeugFehler('Sounds lassen sich nur in der Phase Ton bearbeiten', { code: 2 });
    if (aktion === 'neu') return { sound: await setzeSound(ordner, werte) };
    if (aktion === 'aendern') return { sound: await aendereSound(ordner, String(id), werte) };
    if (aktion === 'entfernen') return entferneSound(ordner, String(id));
    throw new WerkzeugFehler(`Unbekannte Aktion: ${aktion}`, { code: 2 });
  });
}

// Farbe (Phase farbe, auch Feinschnitt und Entwurf) und Klang (Ton-Phase): Werte setzen, Proben rechnen.
// Dateien kommen relativ zum Projekt zurück, mit Zeitstempel gegen den Browser-Zwischenspeicher.
const FARBE_PHASEN = ['feinschnitt', 'farbe', 'anordnen', 'ton', 'abnahme'];
const relativ = (ordner, datei) => `${path.relative(ordner, datei).split(path.sep).join('/')}`;

function farbeAendern(req, res, ordner) {
  return eingabe(req, res, async ({ aktion, ...werte }) => {
    const projekt = await leseProjekt(ordner);
    const einstellungen = await ladeEinstellungen();
    const optionen = { projekt: ordner, ...werte };
    if (aktion === 'liste') return farbeBefehle.liste({ optionen });
    if (!FARBE_PHASEN.includes(projekt.phase)) throw new WerkzeugFehler(`Farbe geht in Phase ${projekt.phase} nicht`, { code: 2 });
    if (aktion === 'setzen') return farbeBefehle.setzen({ optionen });
    if (aktion === 'alsStandard') return alsMarkenStandard(ordner, 'farbe');
    if (aktion === 'probe' || aktion === 'bogen') {
      const r = await farbeBefehle[aktion]({ optionen, einstellungen });
      return { ...r, datei: relativ(ordner, r.datei), stand: Date.now() };
    }
    throw new WerkzeugFehler(`Unbekannte Aktion: ${aktion}`, { code: 2 });
  });
}

function klangAendern(req, res, ordner) {
  return eingabe(req, res, async ({ aktion, klang, ...werte }) => {
    const einstellungen = await ladeEinstellungen();
    const optionen = { projekt: ordner, ...werte };
    if (aktion === 'setzen') {
      const projekt = await leseProjekt(ordner);
      if (projekt.phase !== 'ton') throw new WerkzeugFehler('Klang lässt sich nur in der Phase Ton einstellen', { code: 2 });
      projekt.klang = klang ?? null;
      if (!projekt.klang) delete projekt.klang;
      await schreibeProjekt(ordner, projekt);
      return { klang: projekt.klang ?? null };
    }
    if (aktion === 'probe') {
      const r = await klangBefehle.probe({ optionen, einstellungen });
      return { ...r, vorher: relativ(ordner, r.vorher), nachher: relativ(ordner, r.nachher), stand: Date.now() };
    }
    if (aktion === 'messen') return klangBefehle.messen({ optionen, einstellungen });
    if (aktion === 'alsStandard') return alsMarkenStandard(ordner, 'klang');
    throw new WerkzeugFehler(`Unbekannte Aktion: ${aktion}`, { code: 2 });
  });
}

// Aufs Projektboard (Content Studio, docs/projektboard-anschluss.md): GET …/board/ziel[?board=], POST …/board/hochladen.
// Gleiche Antworten wie im Content Studio. Hochgeladen wird nur mit bestaetigt: true, also nach dem Dialog im Studio.
const boardLaeuft = new Set();
const boardAbbruch = (text, status = 400) => Object.assign(new WerkzeugFehler(text, { art: 'board' }), { status });

async function boardApi(req, res, url, ordner, was, holeBoard) {
  try {
    const zumBoard = await holeBoard();
    if (was === 'ziel' && req.method === 'GET') {
      const projekt = await leseProjekt(ordner);
      const stand = boardStand(projekt);
      const alle = await zumBoard.liste();
      const wunsch = url.searchParams.get('board');
      const zugeordnet = projekt.marke ? await zumBoard.fuerMarke(projekt.marke) : null;
      const name = wunsch ?? zugeordnet?.board ?? null;
      if (name && !alle.some((b) => b.board === name)) throw boardAbbruch(`Kein Board „${name}“`, 404);
      return sendeJson(res, 200, {
        ok: true, board: name, zugeordnet: Boolean(zugeordnet) && zugeordnet.board === name, marke: projekt.marke ?? null, boards: alle,
        naechste: name ? await zumBoard.naechste(name) : null, umgebung: zumBoard.umgebung, bereit: stand.bereit, grund: stand.grund,
        stueck: { titel: projekt.name, dauer: projekt.vorschaufassung?.dauerText ?? null }, vermerke: projekt.board ?? [],
      });
    }
    if (was === 'hochladen' && req.method === 'POST') {
      let d;
      try { d = JSON.parse(await leseKoerper(req)); } catch { throw boardAbbruch('Kein gültiges JSON'); }
      if (d.bestaetigt !== true) throw boardAbbruch('Hochladen nur nach Bestätigung');
      const projekt = await leseProjekt(ordner);
      const stand = boardStand(projekt);
      if (!stand.bereit) throw boardAbbruch(stand.grund, 409);
      if (typeof d.board !== 'string' || !(await zumBoard.liste()).some((b) => b.board === d.board)) throw boardAbbruch('Board unbekannt');
      const titel = String(d.titel ?? '').trim().slice(0, 60) || projekt.name;
      if (boardLaeuft.has(ordner)) throw boardAbbruch('Dieses Video wird gerade schon hochgeladen', 409);
      boardLaeuft.add(ordner);
      try {
        // Die Vorschaufassung von selbst rechnen, wenn es zur Endfassung noch keine gibt.
        const v = await vorschaufassungSichern(ordner, await ladeEinstellungen());
        const ergebnis = await zumBoard.hochladen({
          board: d.board, titel, notiz: String(d.notiz ?? '').trim().slice(0, 300), intern: d.intern === true, freigabe: d.freigabe === true,
          stueck: {
            datei: projektPfad(ordner, v.datei), vorschaubild: projektPfad(ordner, v.vorschaubild), titel: projekt.name,
            dauer: v.dauerText ?? dauerText(v.dauer), format: `${v.breite} × ${v.hoehe}`,
          },
        });
        // Am Projekt vermerken, als welche Version es auf dem Board liegt.
        const aktuell = await leseProjekt(ordner);
        aktuell.board = [...(aktuell.board ?? []), {
          board: d.board, name: ergebnis.name, version: ergebnis.version, adresse: ergebnis.adresse, datum: new Date().toISOString(), intern: ergebnis.intern, titel,
        }];
        await schreibeProjekt(ordner, aktuell);
        await schreibeChatNachricht(ordner, { von: 'studio', text: `Aufs Projektboard hochgeladen: ${ergebnis.name} (${d.board})${ergebnis.intern ? ', vorerst nur intern sichtbar' : ''}.` });
        return sendeJson(res, 200, { ok: true, ...ergebnis, hinweis: mitHinweis(v).hinweis ?? null, projekt: aktuell });
      } finally {
        boardLaeuft.delete(ordner);
      }
    }
    return unbekannt(res);
  } catch (f) {
    if (f instanceof WerkzeugFehler) return sendeJson(res, f.status ?? 400, { ok: false, fehler: f.message, hinweis: f.hinweis });
    throw f;
  }
}

export async function bearbeiteApi(req, res, url, { ablage, beobachter, marken, stile, board = null }) {
  const teile = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);  // ['api', 'projekte', <id>, …]
  if (teile[1] === 'lebenszeichen') return sendeJson(res, 200, { ok: true, studio: 'video-studio' });
  if (teile[1] === 'marken') return markenApi(req, res, teile.slice(2), marken);
  if (teile[1] === 'audio') return audioApi(req, res, teile.slice(2));
  // Vorschaubilder der Looks: /api/looks/datei/<paket>/<name>.jpg
  if (teile[1] === 'looks' && teile[2] === 'datei') return sendeDatei(req, res, LOOKS_ORDNER, teile.slice(3));
  if (teile[1] === 'stile') return stileApi(req, res, teile.slice(2), url, { stile, marken });
  if (teile[1] !== 'projekte') return sendeJson(res, 404, { ok: false, fehler: 'Unbekannte Adresse' });
  if (teile.length === 2) return sendeJson(res, 200, { ok: true, ablage, projekte: await listeProjekte(ablage) });

  const ordner = projektOrdner(ablage, teile[2]);
  if (!ordner || !(await existiert(path.join(ordner, 'projekt.json')))) {
    return sendeJson(res, 404, { ok: false, fehler: `Projekt ${teile[2]} nicht gefunden` });
  }
  const [was, ...rest] = teile.slice(3);
  if (!was) return sendeJson(res, 200, { ok: true, id: teile[2], ordner, projekt: await leseProjekt(ordner), mitBoard: Boolean(board) || await boardVerfuegbar() });
  if (was === 'schnitt' && req.method === 'GET') return sendeJson(res, 200, { ok: true, schnittliste: await leseSchnitt(ordner) });
  if (was === 'schnitt' && req.method === 'PUT') return schnittSchreiben(req, res, ordner);
  if (was === 'ereignis' && req.method === 'POST') return ereignisAnnehmen(req, res, ordner);
  if (was === 'marker' && req.method === 'POST') return markerAnnehmen(req, res, ordner);
  if (was === 'einblendung' && req.method === 'POST') return einblendungAendern(req, res, ordner);
  if (was === 'ton' && req.method === 'POST') return tonAendern(req, res, ordner);
  if (was === 'phase' && req.method === 'POST') {
    return eingabe(req, res, async ({ ziel }) => {
      const phase = (await wechslePhase(ordner, String(ziel))).phase;
      const uebernommen = ['farbe', 'ton'].includes(phase) ? await markenStandard(ordner, [phase === 'ton' ? 'klang' : 'farbe']) : [];
      return { phase, projekt: uebernommen.length ? await leseProjekt(ordner) : undefined };
    });
  }
  if (was === 'farbe' && req.method === 'POST') return farbeAendern(req, res, ordner);
  if (was === 'klang' && req.method === 'POST') return klangAendern(req, res, ordner);
  if (was === 'board') {
    // Umgebung über boardUmgebung in den Einstellungen (live, test, lokal; Standard live). Tests geben ein nachgestelltes Board mit.
    const holeBoard = async () => board ?? erstelleBoard({ umgebung: (await ladeEinstellungen()).boardUmgebung ?? 'live' });
    return boardApi(req, res, url, ordner, rest[0], holeBoard);
  }
  if (was === 'datei') return sendeDatei(req, res, ordner, rest);
  if (was === 'ereignisse') return beobachter.anmelden(req, res, ordner);
  return sendeJson(res, 404, { ok: false, fehler: 'Unbekannte Adresse' });
}
