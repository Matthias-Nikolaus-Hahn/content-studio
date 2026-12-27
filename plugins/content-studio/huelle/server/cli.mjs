#!/usr/bin/env node
// Befehle für Claude: Einrichtung prüfen, Auswahl merken, Markenpakete packen und einspielen. Antwort ist eine JSON-Zeile.
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { DATEI, KUNDE, MODI, SPRACHEN, WURZEL, ladeEinstellungen, liesDatei, merkeOberflaeche } from './einstellungen.mjs';
import { BEREICHE } from './huelle.mjs';
import { findeMarken, listeMarken } from './marken.mjs';
import { packe, spieleEin } from './paket.mjs';

const { positionals: [befehl, ziel], values: wahl } = parseArgs({
  allowPositionals: true,
  options: { sprache: { type: 'string' }, modus: { type: 'string' }, bereiche: { type: 'string' }, ziel: { type: 'string' }, ersetzen: { type: 'boolean', default: false } },
});
const einst = await ladeEinstellungen();

async function pruefungen(bereiche) {
  const node = Number(process.versions.node.split('.')[0]) >= 22;
  const liste = [{ name: 'node', ok: node, pflicht: true, ...(node ? {} : { hinweis: 'Node 22 oder neuer installieren' }) }];
  if (bereiche.includes('content')) {
    const { pruefeUmgebung } = await import(pathToFileURL(path.join(einst.ordner.content, 'werkzeug', 'umgebung.mjs')).href);
    liste.push(...await pruefeUmgebung());
  }
  return liste;
}

const BEFEHLE = {
  async stand() {
    const e = await liesDatei(DATEI);
    const bereiche = BEREICHE.filter((b) => einst.bereiche[b]);
    const lebt = await fetch(`http://127.0.0.1:${einst.port}/api/lebenszeichen`, { signal: AbortSignal.timeout(1500) }).then((a) => a.json()).catch(() => null);
    const laeuft = lebt?.studio === 'huelle';
    const liste = await pruefungen(bereiche);
    return {
      kunde: Boolean(KUNDE), version: KUNDE?.version ?? null, sprache: e.sprache ?? null, modus: e.modus ?? null, bereiche,
      marken: (await listeMarken({ ordner: einst.markenOrdner, module: {} })).map((m) => ({ kennung: m.kennung, name: m.name, stand: m.hinweis ?? 'lesbar' })),
      pruefungen: liste, fehlend: liste.filter((p) => !p.ok).map((p) => p.name),
      server: { laeuft, pid: laeuft ? lebt.pid : null, version: laeuft ? lebt.version : null, veraltet: laeuft && lebt.version !== (KUNDE?.version ?? null), adresse: `http://localhost:${einst.port}`, start: `node "${path.join(WURZEL, 'server', 'start.mjs')}"` },
    };
  },
  async waehlen() {
    const neu = {};
    if (wahl.sprache) { if (!SPRACHEN.includes(wahl.sprache)) throw new Error('--sprache de oder en'); neu.sprache = wahl.sprache; }
    if (wahl.modus) { if (!MODI.includes(wahl.modus)) throw new Error('--modus hell oder dunkel'); neu.modus = wahl.modus; }
    if (wahl.bereiche) {
      const an = wahl.bereiche.split(',');
      if (an.some((b) => !BEREICHE.includes(b))) throw new Error('--bereiche video, content oder video,content');
      neu.bereiche = { ...(await liesDatei(DATEI)).bereiche, ...Object.fromEntries(an.map((b) => [b, true])) };
    }
    if (!Object.keys(neu).length) throw new Error('Nichts gewählt: --sprache, --modus oder --bereiche angeben');
    await merkeOberflaeche(neu);
    return neu;
  },
  async 'marke-packen'() {
    const ort = (await findeMarken(einst.markenOrdner)).get(ziel)?.ort;
    if (!ort) throw new Error(`Keine Marke „${ziel}“ gefunden`);
    return packe({ kennung: ziel, ort, videoMarken: einst.ablage.videoMarken, contentMarken: einst.ablage.contentMarken, ziel: path.resolve(wahl.ziel ?? path.join(os.homedir(), 'Downloads')) });
  },
  async 'marke-einspielen'() {
    if (!ziel) throw new Error('Datei oder Ordner angeben');
    return spieleEin({ quelle: path.resolve(ziel), marken: einst.markenOrdner[0], ...einst.ablage, ersetzen: wahl.ersetzen });
  },
};

try {
  if (!BEFEHLE[befehl]) throw new Error(`Befehle: ${Object.keys(BEFEHLE).join(', ')}`);
  console.log(JSON.stringify({ ok: true, ...await BEFEHLE[befehl]() }));
} catch (f) {
  console.log(JSON.stringify({ ok: false, fehler: f.message, ...(f.art ? { art: f.art } : {}) }));
  process.exitCode = 1;
}
