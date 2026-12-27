import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { WURZEL, StudioFehler, liesJson, pruefeKennung, kennungAus } from '../../werkzeug/dateien.mjs';
import { mitBasis } from '../../werkzeug/adressen.mjs';
import { liesEinstellungen } from '../../werkzeug/einstellungen.mjs';
import { leseSprache, mitOberflaeche } from '../../werkzeug/sprache.mjs';
import { markenOrdner, listeMarken, ladeMarke } from '../../werkzeug/marke.mjs';
import { listeVorlagen, ladeVorlage, ladeTeile, startwerte, vorlagenOrdner } from '../../werkzeug/vorlage.mjs';
import { baueSeite, baueFertigeSeite } from '../../werkzeug/rahmen.mjs';
import { schnuerePaket, liesBuch, liesGeholt, merkeAuftrag } from '../../werkzeug/design.mjs';
import { pruefeInhalt, hatFehler } from '../../werkzeug/pruefung.mjs';
import { stueckeOrdner, stueckOrdner, listeStuecke, liesStueck, seitenVon, neuesStueck, speichereStueck, dupliziereStueck, speichereBild, merkeBoard } from '../../werkzeug/stueck.mjs';
import { gibAus } from '../../werkzeug/ausgabe.mjs';
import { erstelleBoard } from '../../werkzeug/board.mjs';
import { knopfEinhaengen } from './notizen.mjs';

const ARTEN = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
};

const sendeJson = (res, status, daten) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(daten));
};

const koerper = (req, grenze = 25 * 1024 * 1024) => new Promise((ok, nein) => {
  const teile = []; let laenge = 0;
  req.on('data', (d) => { laenge += d.length; if (laenge > grenze) { nein(new StudioFehler('Datei zu groß (höchstens 25 MB)', 413)); req.destroy(); } else teile.push(d); });
  req.on('end', () => ok(Buffer.concat(teile)));
  req.on('error', nein);
});
const json = async (req) => { const b = await koerper(req); return b.length ? JSON.parse(b.toString('utf8')) : {}; };

// Liefert eine Datei aus, aber nur, wenn sie wirklich unter dem Basisordner liegt.
async function sendeDatei(res, basis, teile) {
  const datei = path.resolve(basis, ...teile.map(decodeURIComponent));
  if (datei !== basis && !datei.startsWith(basis + path.sep)) throw new StudioFehler('Pfad nicht erlaubt', 403);
  let info;
  try { info = await stat(datei); } catch { throw new StudioFehler('Datei nicht gefunden', 404); }
  if (!info.isFile()) throw new StudioFehler('Datei nicht gefunden', 404);
  res.writeHead(200, { 'Content-Type': ARTEN[path.extname(datei).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(await readFile(datei));
}

// basis: vorderer Teil der Adresse unter der Hülle (zum Beispiel „/content“). adresse(): die eigene volle Adresse, damit der
// Browser beim Ausgeben die Seiten des Studios öffnen kann. einhaengen: setzt Navigation und Notiz-Knopf der Hülle ein.
export async function erstelleBearbeiter({ basis = '', adresse, einhaengen = null, funktionen, wurzel = WURZEL, marken, stuecke = stueckeOrdner(wurzel), vorlagen = vorlagenOrdner(wurzel), notizen = null, board = null, sammlungen = path.join(wurzel, 'sammlungen') } = {}) {
  const ordner = marken ?? await markenOrdner(wurzel);
  const formate = await liesJson(path.join(wurzel, 'werkzeug', 'formate.json'));
  const webOrdner = path.join(wurzel, 'studio', 'web');
  const marke = (kennung) => ladeMarke(kennung, { wurzel, ordner });
  const einstellungen = liesEinstellungen({ wurzel });
  const an = funktionen ?? einstellungen.funktionen;
  const zumBoard = board ?? erstelleBoard({ umgebung: einstellungen.boardUmgebung ?? 'live' });

  // Startinhalt eines neuen Karussells: vorlagen/_karussell/start.json (Name, Beschreibung, Seiten mit Beispieltext).
  const karussellStart = () => liesJson(path.join(vorlagen, '_karussell', 'start.json'));
  async function startSeiten(m) {
    const sprache = await leseSprache();
    const start = await karussellStart();
    const seiten = [];
    for (const x of start.seiten) seiten.push({ vorlage: x.vorlage, felder: { ...startwerte(await ladeVorlage(x.vorlage, vorlagen), m, sprache), ...(sprache === 'en' ? x.felderEn : x.felder) } });
    return { ...start, name: (sprache === 'en' && start.nameEn) || start.name, seiten };
  }
  // Seiten eines Stücks mit geladener Vorlage. Ein einzelnes Stück hat eine.
  async function ladeSeiten(s, bildBasis = '') {
    const seiten = [];
    for (const x of seitenVon(s)) seiten.push({ vorlage: await ladeVorlage(x.vorlage, vorlagen), felder: x.felder, bildBasis });
    return seiten;
  }
  const gemeinsameFormate = (seiten) => Object.keys(formate).filter((k) => seiten.every((x) => x.vorlage.formate.includes(k)));
  const zwei = (n) => String(n).padStart(2, '0');

  // Inhaltsprüfung für alle Seiten. Beim Karussell nennt jede Meldung ihre Seite.
  function pruefeSeiten(seiten, m, variante) {
    const liste = [];
    seiten.forEach((x, i) => {
      for (const e of pruefeInhalt({ vorlage: x.vorlage, felder: x.felder, marke: m, variante })) {
        if (!e.feld) { if (!liste.some((y) => y.text === e.text)) liste.push(e); continue; }
        liste.push(seiten.length > 1 ? { ...e, seite: i + 1, text: `Seite ${i + 1}: ${e.text}` } : e);
      }
    });
    return liste;
  }

  // Gibt ein Stück frisch aus. Liefert { ok, pruefung, name, adresse, datei, dateien }.
  // Karussell: als PNG eine Datei je Seite, als PDF eine Datei mit allen Seiten.
  async function ausgeben(markenKennung, id, { art = 'png', formatKennung } = {}) {
    const m = await marke(markenKennung);
    const s = await liesStueck(markenKennung, id, stuecke);
    // Ein Stück aus Claude Design hat feste Seiten in festem Format, die Felder der Vorlage wirken nicht.
    const fertig = s.design ? await liesGeholt(stueckOrdner(markenKennung, id, stuecke)) : null;
    const seiten = fertig ? fertig.seiten : await ladeSeiten(s);
    const inhalt = fertig ? [] : pruefeSeiten(seiten, m, s.variante);
    if (hatFehler(inhalt)) return { ok: false, pruefung: inhalt, stueck: s };
    const kennung = fertig ? fertig.format : (formatKennung ?? s.format);
    const format = formate[kennung];
    if (!format) throw new StudioFehler(`Format „${kennung}“ gibt es nicht`);
    const seitenAdresse = `${adresse()}/rahmen/${markenKennung}/stueck/${id}?format=${kennung}&variante=${s.variante}`;
    const ordner = path.join(stueckOrdner(markenKennung, id, stuecke), 'ausgabe');
    const mehrere = seiten.length > 1;
    const auftraege = art === 'png' && mehrere
      ? seiten.map((_, i) => ({ name: `${id}-${kennung}-${zwei(i + 1)}.png`, adresse: `${seitenAdresse}&seite=${i + 1}`, seite: i + 1 }))
      : [{ name: `${id}-${kennung}.${art}`, adresse: seitenAdresse }];
    const pruefung = [...inhalt];
    const dateien = [];
    for (const a of auftraege) {
      const e = await gibAus({ adresse: a.adresse, format, art, ziel: path.join(ordner, a.name), mehrseitig: mehrere });
      pruefung.push(...e.pruefung.map((p) => (a.seite ? { ...p, seite: a.seite, text: `Seite ${a.seite}: ${p.text}` } : p)));
      if (e.ok) dateien.push({ name: a.name, adresse: `${basis}/stueck/${markenKennung}/${id}/ausgabe/${a.name}`, datei: e.datei });
    }
    if (hatFehler(pruefung)) return { ok: false, pruefung, stueck: s };
    return { ok: true, pruefung, ...dateien[0], dateien, stueck: s, format };
  }

  // Ein Post braucht seinen Beitragstext, sonst entsteht im Redaktionsplan ein Beitrag ohne Text. Stories, Banner und
  // Titelbilder werden nicht mit Text gepostet.
  const brauchtText = (kennung) => formate[kennung]?.gruppe === 'Post' && kennung !== 'post-story';

  // Gibt die gewählten Stücke frisch aus und stellt zusammen, was in die Sammlung geht. Ein Karussell ist EIN Stück:
  // das PDF zum Ansehen, die erste Seite als Vorschaubild und alle Seiten als „folien“ in ihrer Reihenfolge.
  async function fuerSammlung(kennung, ids) {
    const fertig = [];
    const ohneText = [];
    for (const id of ids) {
      const e = await ausgeben(kennung, id);
      const durchgefallen = (x) => ({ fehler: `„${x.stueck.name}“ besteht die Prüfung nicht: ${x.pruefung.filter((p) => p.art === 'fehler').map((p) => p.text).join(' ')}` });
      if (!e.ok) return durchgefallen(e);
      const text = String(e.stueck.beitragstext ?? '').trim();
      const formatKennung = Object.keys(formate).find((k) => formate[k] === e.format);
      if (!text && brauchtText(formatKennung)) ohneText.push(e.stueck.name);
      const format = `${e.format.breite} × ${e.format.hoehe}`;
      if (e.dateien.length > 1) {
        const pdf = await ausgeben(kennung, id, { art: 'pdf' });
        if (!pdf.ok) return durchgefallen(pdf);
        const bilder = e.dateien.map((x) => x.datei);
        fertig.push({ id, art: 'pdf', datei: pdf.datei, vorschaubild: bilder[0], folien: bilder, titel: e.stueck.name, format, text });
      } else {
        fertig.push({ id, art: 'bild', datei: e.dateien[0].datei, titel: e.stueck.name, format, text });
      }
    }
    if (ohneText.length) return { fehler: `Ohne Beitragstext: ${ohneText.map((n) => `„${n}“`).join(', ')}. Bitte am Stück eintragen, sonst steht der Beitrag ohne Text im Redaktionsplan.` };
    return { fertig };
  }

  async function boardApi(req, res, url, was) {
    if (was === 'ziel' && req.method === 'GET') {
      const kennung = pruefeKennung(url.searchParams.get('marke'), 'Marke');
      const wunsch = url.searchParams.get('board');
      const zugeordnet = wunsch ? null : await zumBoard.fuerMarke(kennung);
      const name = wunsch ?? zugeordnet?.board ?? null;
      const alle = await zumBoard.liste();
      if (name && !alle.some((b) => b.board === name)) throw new StudioFehler(`Kein Board „${name}“`, 404);
      return sendeJson(res, 200, { board: name, zugeordnet: Boolean(zugeordnet), boards: alle, naechste: name ? await zumBoard.naechste(name) : null, umgebung: zumBoard.umgebung });
    }
    if (was === 'hochladen' && req.method === 'POST') {
      const d = await json(req);
      // Ohne ausdrückliche Bestätigung im Dialog geht nichts hinaus.
      if (d.bestaetigt !== true) throw new StudioFehler('Hochladen nur nach Bestätigung');
      const kennung = pruefeKennung(d.marke, 'Marke');
      const ids = [...new Set(d.stuecke ?? [])].map((i) => pruefeKennung(i, 'Stück'));
      if (!ids.length) throw new StudioFehler('Kein Stück gewählt');
      if (ids.length > 30) throw new StudioFehler('Höchstens 30 Stücke je Runde');
      if (typeof d.board !== 'string' || !(await zumBoard.liste()).some((b) => b.board === d.board)) throw new StudioFehler('Board unbekannt');
      const titel = String(d.titel ?? '').trim().slice(0, 60);
      if (!titel) throw new StudioFehler('Die Runde braucht einen Titel');
      const { fertig, fehler } = await fuerSammlung(kennung, ids);
      if (fehler) return sendeJson(res, 422, { ok: false, fehler });
      const ergebnis = await zumBoard.hochladen({ board: d.board, titel, notiz: String(d.notiz ?? '').trim().slice(0, 300), intern: d.intern === true, freigabe: d.freigabe === true, stuecke: fertig });
      const eintrag = { board: d.board, name: ergebnis.name, version: ergebnis.version, adresse: ergebnis.adresse, datum: new Date().toISOString(), intern: ergebnis.intern };
      for (const id of ids) await merkeBoard(kennung, id, eintrag, stuecke);
      return sendeJson(res, 200, ergebnis);
    }
    // Probe: dieselbe Sammlung nur auf der Platte bauen (sammlungen/<marke>/<titel>/), nichts geht hinaus.
    if (was === 'probe' && req.method === 'POST') {
      const d = await json(req);
      const kennung = pruefeKennung(d.marke, 'Marke');
      const ids = [...new Set(d.stuecke ?? [])].map((i) => pruefeKennung(i, 'Stück'));
      if (!ids.length) throw new StudioFehler('Kein Stück gewählt');
      if (ids.length > 30) throw new StudioFehler('Höchstens 30 Stücke je Runde');
      const titel = String(d.titel ?? '').trim().slice(0, 60);
      if (!titel) throw new StudioFehler('Die Runde braucht einen Titel');
      const { fertig, fehler } = await fuerSammlung(kennung, ids);
      if (fehler) return sendeJson(res, 422, { ok: false, fehler });
      const ziel = path.join(sammlungen, kennung, kennungAus(titel));
      return sendeJson(res, 200, await zumBoard.probe({ ziel, titel, notiz: String(d.notiz ?? '').trim().slice(0, 300), stuecke: fertig }));
    }
    throw new StudioFehler('Unbekannte Adresse', 404);
  }

  async function seiteFuer(url, markenKennung, art, kennung) {
    const m = await marke(markenKennung);
    let seiten, format, variante;
    if (art === 'vorlage' && kennung === 'karussell') {
      seiten = await ladeSeiten(await startSeiten(m));
    } else if (art === 'vorlage') {
      const vorlage = await ladeVorlage(kennung, vorlagen);
      seiten = [{ vorlage, felder: startwerte(vorlage, m, await leseSprache()) }];
    } else {
      const s = await liesStueck(markenKennung, kennung, stuecke);
      if (s.design && url.searchParams.get('vorlage') !== '1') {
        const stand = await liesGeholt(stueckOrdner(markenKennung, kennung, stuecke));
        const nr = url.searchParams.get('seite');
        return baueFertigeSeite({ stand, format: formate[stand.format], name: s.name, nurSeite: nr ? Number(nr) : null });
      }
      seiten = await ladeSeiten(s, `/stueck/${markenKennung}/${kennung}/bilder`);
      ({ format, variante } = s);
    }
    format = url.searchParams.get('format') ?? format ?? gemeinsameFormate(seiten)[0];
    variante = url.searchParams.get('variante') ?? variante ?? 'dunkel';
    const nr = url.searchParams.get('seite');
    return baueSeite({ marke: m, seiten, formate, format, variante, teile: await ladeTeile(vorlagen), nurSeite: nr ? Number(nr) : null });
  }

  async function api(req, res, url, teile) {
    const [, was, a, b, c] = teile; // api, was, …
    if (was === 'lebenszeichen') return sendeJson(res, 200, { studio: 'content-studio' });
    if (was === 'funktionen') return sendeJson(res, 200, an);
    if (was === 'board' && !an.board) throw new StudioFehler('Unbekannte Adresse', 404);
    if (was === 'marken') return sendeJson(res, 200, await listeMarken(ordner));
    if (was === 'formate') return sendeJson(res, 200, formate);
    if (was === 'vorlagen') {
      const alle = await listeVorlagen(vorlagen);
      return sendeJson(res, 200, alle.map(({ html, css, ...rest }) => rest));
    }
    if (was === 'karussell') {
      const start = await karussellStart();
      const seiten = [];
      for (const x of start.seiten) seiten.push({ vorlage: await ladeVorlage(x.vorlage, vorlagen) });
      return sendeJson(res, 200, { name: ((await leseSprache()) === 'en' && start.nameEn) || start.name, beschreibung: start.beschreibung, seiten: start.seiten.length, formate: gemeinsameFormate(seiten), varianten: ['dunkel', 'hell'] });
    }
    if (was === 'board') return boardApi(req, res, url, a);
    if (was !== 'stuecke') throw new StudioFehler('Unbekannte Adresse', 404);

    if (!a && req.method === 'GET') return sendeJson(res, 200, await listeStuecke(pruefeKennung(url.searchParams.get('marke'), 'Marke'), stuecke));
    if (!a && req.method === 'POST') {
      const d = await json(req);
      const m = await marke(d.marke);
      if (d.karussell === true) {
        const start = await startSeiten(m);
        const moeglich = gemeinsameFormate(await ladeSeiten(start));
        return sendeJson(res, 201, await neuesStueck({ marke: m.kennung, name: d.name || start.name, seiten: start.seiten, format: moeglich.includes(d.format) ? d.format : moeglich[0], variante: d.variante === 'hell' ? 'hell' : 'dunkel' }, stuecke));
      }
      const vorlage = await ladeVorlage(d.vorlage, vorlagen);
      return sendeJson(res, 201, await neuesStueck({ marke: m.kennung, vorlage, felder: startwerte(vorlage, m, await leseSprache()), name: d.name }, stuecke));
    }
    const m = await marke(a);
    const mitPruefung = async (s) => {
      const seiten = await ladeSeiten(s);
      const b = await liesBuch(stueckOrdner(a, s.id, stuecke));
      const buch = b && { stand: b.stand, leinwand: b.leinwand, auftrag: b.auftrag ?? null, hochgeladen: b.hochgeladen ?? null, geholt: b.geholt ?? null };
      if (s.design) return { ...s, pruefung: [], formate: [s.design.format], format: s.design.format, variante: s.design.variante, buch };
      return { ...s, pruefung: pruefeSeiten(seiten, m, s.variante), formate: gemeinsameFormate(seiten), buch };
    };
    if (!c && req.method === 'GET') return sendeJson(res, 200, await mitPruefung(await liesStueck(a, b, stuecke)));
    if (!c && req.method === 'PUT') {
      const d = await json(req);
      // Neue Seiten müssen ihre Vorlage kennen und das Format des Stücks tragen.
      if (d.seiten || d.format) {
        const alt = await liesStueck(a, b, stuecke);
        const format = d.format ?? alt.format;
        for (const x of await ladeSeiten({ ...alt, ...(alt.seiten && d.seiten ? { seiten: d.seiten } : {}) })) {
          if (!x.vorlage.formate.includes(format)) throw new StudioFehler(`Vorlage „${x.vorlage.name}“ gibt es nicht im Format „${formate[format]?.name ?? format}“`);
        }
      }
      return sendeJson(res, 200, await mitPruefung(await speichereStueck(a, b, d, stuecke)));
    }
    if (c === 'duplizieren' && req.method === 'POST') return sendeJson(res, 201, await dupliziereStueck(a, b, stuecke));
    if (c === 'bild' && req.method === 'POST') {
      const s = await speichereBild(a, b, url.searchParams.get('feld'), url.searchParams.get('name') ?? 'bild.jpg', await koerper(req), stuecke, url.searchParams.get('seite'));
      return sendeJson(res, 200, await mitPruefung(s));
    }
    // Brücke zu Claude Design: Das Studio schnürt das Paket und vermerkt den Auftrag, hoch und zurück trägt eine Claude-Sitzung.
    if (c === 'design' && an.design && req.method === 'POST') {
      const d = await json(req);
      const ordner = stueckOrdner(a, b, stuecke);
      const s = await liesStueck(a, b, stuecke);
      if (d.was === 'hoch') {
        const pruefung = s.design ? [] : pruefeSeiten(await ladeSeiten(s), m, s.variante);
        if (hatFehler(pruefung)) return sendeJson(res, 422, { ok: false, pruefung });
        const kennung = s.design?.format ?? s.format;
        const lokal = async (adresse) => {
          const t = adresse.split('/').filter(Boolean).map(decodeURIComponent);
          if (t[0] === 'marke' && t[2] === 'assets') return path.join((await marke(t[1])).quelle, 'assets', ...t.slice(3));
          if (t[0] === 'stueck' && t[3] === 'bilder') return path.join(stueckOrdner(t[1], t[2], stuecke), 'bilder', ...t.slice(4));
          throw new StudioFehler(`Unbekannte Adresse im Stück: ${adresse}`);
        };
        await schnuerePaket({ stueck: s, stueckOrdner: ordner, format: formate[kennung], formatKennung: kennung, lokal, basis,
          adresse: `${adresse()}/rahmen/${a}/stueck/${b}?format=${kennung}&variante=${s.variante}` });
      } else if (d.was === 'zurueck') {
        if (!(await liesBuch(ordner))?.leinwand) throw new StudioFehler('Dieses Stück liegt noch nicht in Claude Design');
        await merkeAuftrag(ordner, 'zurueck');
      } else if (d.was === 'vorlage') {
        await speichereStueck(a, b, { design: null }, stuecke);
      } else throw new StudioFehler('Unbekannter Schritt');
      return sendeJson(res, 200, await mitPruefung(await liesStueck(a, b, stuecke)));
    }
    if (c === 'ausgabe' && req.method === 'POST') {
      const d = await json(req);
      const e = await ausgeben(a, b, { art: d.art === 'pdf' ? 'pdf' : 'png', formatKennung: d.format });
      if (!e.ok) return sendeJson(res, 422, { ok: false, pruefung: e.pruefung });
      return sendeJson(res, 200, { ok: true, pruefung: e.pruefung, name: e.name, adresse: e.adresse, datei: e.datei, dateien: e.dateien });
    }
    throw new StudioFehler('Unbekannte Adresse', 404);
  }

  return async function bearbeite(req, res, url) {
    const teile = url.pathname.split('/').filter(Boolean);
    try {
      if (teile[0] === 'api') return await api(req, res, url, teile);
      if (notizen && url.pathname.startsWith('/_notizen')) return await notizen.bearbeite(req, res, url);
      if (teile[0] === 'rahmen' && teile.length === 4 && ['vorlage', 'stueck'].includes(teile[2])) {
        const html = await seiteFuer(url, teile[1], teile[2], teile[3]);
        res.writeHead(200, { 'Content-Type': ARTEN['.html'], 'Cache-Control': 'no-store' });
        return res.end(mitBasis(html, basis));
      }
      if (teile[0] === 'marke' && teile[2] === 'assets') {
        const m = await marke(teile[1]);
        return await sendeDatei(res, path.join(m.quelle, 'assets'), teile.slice(3));
      }
      if (teile[0] === 'stueck' && ['bilder', 'ausgabe'].includes(teile[3])) {
        return await sendeDatei(res, path.join(stueckOrdner(teile[1], teile[2], stuecke), teile[3]), teile.slice(4));
      }
      if (!teile.length || teile[0] === 'index.html') {
        // Nur die Oberfläche wechselt Sprache und Modus, die gestalteten Seiten unter /rahmen/ bleiben, wie sie sind.
        const html = await mitOberflaeche(await readFile(path.join(webOrdner, 'index.html'), 'utf8'));
        res.writeHead(200, { 'Content-Type': ARTEN['.html'], 'Cache-Control': 'no-store' });
        return res.end(einhaengen ? einhaengen(html) : notizen ? knopfEinhaengen(html) : html);
      }
      return await sendeDatei(res, webOrdner, teile);
    } catch (f) {
      const status = f instanceof StudioFehler ? f.status : 500;
      if (status === 500) console.error(f);
      if (!res.headersSent) sendeJson(res, status, { ok: false, fehler: f.message });
      else res.end();
    }
  };
}

// Eigener Server für den Einzelbetrieb und die Tests.
export async function erstelleServer(optionen = {}) {
  let bearbeite;
  const server = http.createServer((req, res) => bearbeite(req, res, new URL(req.url, 'http://localhost')));
  bearbeite = await erstelleBearbeiter({ ...optionen, adresse: () => `http://127.0.0.1:${server.address().port}` });
  return server;
}
