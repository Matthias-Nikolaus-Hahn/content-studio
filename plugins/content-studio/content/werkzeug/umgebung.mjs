// Was zum Ausgeben gebraucht wird: playwright-core und ein Browser. Im Plugin des Kunden liegt das Paket außerhalb,
// in ~/.studio/umgebung, weil der Plugin-Ordner bei jedem Update ersetzt wird.
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { StudioFehler } from './dateien.mjs';

export const umgebungOrdner = () => path.join(os.homedir(), '.studio', 'umgebung');
const PAKET_FEHLT = 'Zum Ausgeben fehlt noch ein Programm. Sag Claude: „Richte im Studio den Bereich Beiträge ein.“';
const BROWSER_FEHLT = 'Zum Ausgeben fehlt Google Chrome. Sag Claude: „Richte im Studio den Bereich Beiträge ein.“';

// Erst beim Ausgeben laden: Fehlt das Paket, startet das Studio trotzdem.
export async function ladeChromium({ ordner = umgebungOrdner(), eigenes = () => import('playwright-core') } = {}) {
  let m;
  try { m = await eigenes(); } catch (f) {
    if (f.code !== 'ERR_MODULE_NOT_FOUND') throw f;
    try { m = await import(pathToFileURL(createRequire(path.join(ordner, 'package.json')).resolve('playwright-core')).href); }
    catch { throw new StudioFehler(PAKET_FEHLT, 503); }
  }
  // Über den aufgelösten Pfad kommt die CommonJS-Fassung, die alles unter „default“ hat.
  return m.chromium ?? m.default.chromium;
}

export async function starteBrowser(chromium) {
  const starte = (wahl) => chromium.launch({ ...wahl, headless: true, timeout: 30_000 });
  for (const wahl of [{ channel: 'chrome' }, {}]) {
    // Chrome bleibt beim Start selten einmal hängen, der zweite Versuch klappt dann.
    try { return await starte(wahl).catch((f) => { if (f.name !== 'TimeoutError') throw f; return starte(wahl); }); } catch { /* nächster Versuch */ }
  }
  throw new StudioFehler(BROWSER_FEHLT, 503);
}

export async function pruefeUmgebung() {
  const ordner = umgebungOrdner();
  let chromium;
  try { chromium = await ladeChromium(); } catch {
    return ['playwright-core', 'browser'].map((name) => ({ name, ok: false, pflicht: true, hinweis: name === 'browser' ? 'Erst nach playwright-core prüfbar' : `npm install --prefix "${ordner}" playwright-core@1.65.1` }));
  }
  const browser = await starteBrowser(chromium).then(async (b) => { await b.close(); return true; }, () => false);
  return [{ name: 'playwright-core', ok: true, pflicht: true },
    { name: 'browser', ok: browser, pflicht: true, ...(browser ? {} : { hinweis: `node "${path.join(ordner, 'node_modules', 'playwright-core', 'cli.js')}" install chromium` }) }];
}
