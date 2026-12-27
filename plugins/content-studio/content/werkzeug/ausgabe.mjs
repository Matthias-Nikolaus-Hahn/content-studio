// Macht aus der Seite eines Stücks eine PNG- oder PDF-Datei. Chromium läuft ohne Fenster.
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { StudioFehler } from './dateien.mjs';
import { ladeChromium, starteBrowser } from './umgebung.mjs';

let browser = null;
async function holeBrowser() {
  if (!browser?.isConnected()) browser = await starteBrowser(await ladeChromium());
  return browser;
}
export async function schliesseBrowser() { await browser?.close(); browser = null; }

// adresse: die Rahmen-Seite. Liefert die Prüfliste der Seite; bei Fehlern wird nichts geschrieben.
// art „pruefung“ schreibt nichts und liefert nur die Prüfliste. mehrseitig: PDF mit allen Seiten (Karussell).
export async function gibAus({ adresse, format, art = 'png', ziel, faktor = 1, mehrseitig = false }) {
  if (!['png', 'pdf', 'pruefung'].includes(art)) throw new StudioFehler(`Ausgabeart „${art}“ gibt es nicht`);
  const b = await holeBrowser();
  const kontext = await b.newContext({ viewport: { width: format.breite, height: format.hoehe }, deviceScaleFactor: faktor });
  try {
    const seite = await kontext.newPage();
    await seite.goto(adresse, { waitUntil: 'load' });
    await seite.waitForFunction(() => document.documentElement.dataset.bereit === '1', null, { timeout: 15000 });
    const pruefung = await seite.evaluate(() => window.__pruefe());
    if (pruefung.some((e) => e.art === 'fehler')) return { ok: false, pruefung };
    if (art === 'pruefung') return { ok: true, pruefung };
    await mkdir(path.dirname(ziel), { recursive: true });
    if (art === 'png') {
      await seite.screenshot({ path: ziel, type: 'png', clip: { x: 0, y: 0, width: format.breite, height: format.hoehe } });
    } else {
      await seite.emulateMedia({ media: 'screen' });
      await seite.pdf({ path: ziel, width: `${format.breite}px`, height: `${format.hoehe}px`, printBackground: true, ...(mehrseitig ? {} : { pageRanges: '1' }) });
    }
    return { ok: true, pruefung, datei: ziel };
  } finally {
    await kontext.close();
  }
}

// Öffnet die fertige Seite eines Stücks und gibt sie an eine Funktion, zum Beispiel um sie für Claude Design auszulesen.
export async function mitSeite({ adresse, format }, fn) {
  const b = await holeBrowser();
  const kontext = await b.newContext({ viewport: { width: format.breite, height: format.hoehe } });
  try {
    const seite = await kontext.newPage();
    await seite.goto(adresse, { waitUntil: 'load' });
    await seite.waitForFunction(() => document.documentElement.dataset.bereit === '1', null, { timeout: 15000 });
    return await fn(seite);
  } finally {
    await kontext.close();
  }
}
