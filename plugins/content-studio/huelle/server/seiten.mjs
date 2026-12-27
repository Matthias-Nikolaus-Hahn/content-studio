import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { DATEI, KUNDE, MODI, SPRACHEN, WURZEL, leseModus, leseSprache, merkeOberflaeche } from './einstellungen.mjs';
import { findeMarken, listeMarken } from './marken.mjs';
import { GRENZE, PaketFehler, packe, spieleEin } from './paket.mjs';

const WEB = path.join(WURZEL, 'web');
const ARTEN = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const DATEIEN = new Set(['huelle.js', 'huelle.css', 'leiste.js', 'sprache.js', 'en.js', 'InterTight-Variable.woff2']);

export const navigationEinhaengen = (html) => html.replace('</head>', '  <script type="module" src="/_huelle/leiste.js"></script>\n</head>');

const sende = (res, status, art, inhalt) => { res.writeHead(status, { 'Content-Type': art, 'Cache-Control': 'no-store' }); res.end(inhalt); };
const nichts = (res) => sende(res, 404, 'text/plain; charset=utf-8', 'Nicht gefunden');

async function koerper(req) {
  let text = '';
  for await (const teil of req) { text += teil; if (text.length > 1000) break; }
  try { return JSON.parse(text) ?? {}; } catch { return {}; }
}

async function rohdaten(req) {
  const teile = []; let laenge = 0;
  for await (const t of req) { laenge += t.length; if (laenge > GRENZE) throw new PaketFehler('Die Datei ist größer als 100 MB.', 413); teile.push(t); }
  return Buffer.concat(teile);
}

export function erstelleSeiten({ module, einst, einhaengen, datei: einstDatei = DATEI, kunde = KUNDE, downloads = path.join(os.homedir(), 'Downloads') }) {
  async function uebersicht() {
    const eintraege = [];
    const bereiche = {};
    for (const [b, m] of Object.entries(module)) {
      bereiche[b] = { stand: m.stand, ...(m.meldung ? { meldung: m.meldung } : {}) };
      if (m.stand !== 'bereit') continue;
      try { eintraege.push(...await m.modul.uebersicht()); } catch (f) { bereiche[b] = { stand: 'gestoert', meldung: f.message }; }
    }
    eintraege.sort((a, b) => String(b.datum).localeCompare(String(a.datum)));
    return { kunde: Boolean(kunde), bereiche, eintraege, marken: await listeMarken({ ordner: einst.markenOrdner, module }) };
  }

  // Verpacken geht nur im Original, einspielen nur beim Kunden: So liegt jede Marke an genau einer Stelle zum Ändern.
  async function paket(req, res, url, teile) {
    try {
      if (kunde && teile.length === 3) {
        const tmp = await mkdtemp(path.join(os.tmpdir(), 'markenpaket-'));
        try {
          const quelle = path.join(tmp, 'marke.zip');
          await writeFile(quelle, await rohdaten(req));
          const e = await spieleEin({ quelle, marken: einst.markenOrdner[0], ...einst.ablage, ersetzen: url.searchParams.get('ersetzen') === '1' });
          return sende(res, 200, 'application/json; charset=utf-8', JSON.stringify(e));
        } finally { await rm(tmp, { recursive: true, force: true }); }
      }
      const ort = !kunde && teile.length === 4 && (await findeMarken(einst.markenOrdner)).get(teile[2])?.ort;
      if (!ort) return nichts(res);
      const { videoMarken, contentMarken } = einst.ablage;
      return sende(res, 200, 'application/json; charset=utf-8', JSON.stringify(await packe({ kennung: teile[2], ort, videoMarken, contentMarken, ziel: downloads })));
    } catch (f) {
      if (!(f instanceof PaketFehler)) throw f;
      return sende(res, f.status, 'application/json; charset=utf-8', JSON.stringify({ fehler: f.message, art: f.art }));
    }
  }

  return async (req, res, url) => {
    const teile = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (['/', '/marken'].includes(url.pathname)) {
      const modus = await leseModus({ datei: einstDatei });
      const html = (await readFile(path.join(WEB, 'index.html'), 'utf8')).replace('<html lang="de">', `<html lang="${await leseSprache({ datei: einstDatei })}"${modus ? ` data-modus="${modus}"` : ''}>`);
      return sende(res, 200, 'text/html; charset=utf-8', einhaengen(html));
    }
    if (url.pathname === '/api/oberflaeche' && req.method === 'POST') {
      const { sprache, modus } = await koerper(req);
      const wahl = { ...(SPRACHEN.includes(sprache) && { sprache }), ...(MODI.includes(modus) && { modus }) };
      if (!Object.keys(wahl).length) return sende(res, 400, 'text/plain; charset=utf-8', 'Unbekannte Sprache oder unbekannter Modus');
      await merkeOberflaeche(wahl, { datei: einstDatei });
      return sende(res, 200, 'application/json', JSON.stringify(wahl));
    }
    if (req.method === 'POST' && teile[0] === 'api' && teile[1] === 'marken' && teile.at(-1) === 'paket') return paket(req, res, url, teile);
    if (url.pathname === '/api/lebenszeichen') return sende(res, 200, 'application/json', JSON.stringify({ studio: 'huelle', version: KUNDE?.version ?? null, pid: process.pid }));
    if (url.pathname === '/api/uebersicht') return sende(res, 200, 'application/json; charset=utf-8', JSON.stringify(await uebersicht()));
    if (teile[0] === '_huelle' && DATEIEN.has(teile[1])) return sende(res, 200, ARTEN[path.extname(teile[1])], await readFile(path.join(WEB, teile[1])));
    // Logos und Schriften einer Marke, nur aus ihrem Ordner assets/.
    if (teile[0] === 'marke' && teile.length > 2) {
      const ort = (await findeMarken(einst.markenOrdner)).get(teile[1])?.ort;
      const assets = ort && path.join(ort, 'assets');
      const datei = assets && path.resolve(assets, ...teile.slice(2));
      if (!datei?.startsWith(assets + path.sep) || !ARTEN[path.extname(datei)]) return nichts(res);
      const inhalt = await readFile(datei).catch(() => null);
      return inhalt ? sende(res, 200, ARTEN[path.extname(datei)], inhalt) : nichts(res);
    }
    return nichts(res);
  };
}
