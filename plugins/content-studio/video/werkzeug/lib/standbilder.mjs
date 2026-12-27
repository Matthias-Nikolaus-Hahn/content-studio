// Untertitel als Standbilder (Plan „Renderzeit der Untertitel“, 20.11.2026): Die Untertitel ändern sich nur, wenn
// ein Block oder ein Wort beginnt oder endet. Statt jedes Einzelbild durch HyperFrames zu schicken, nimmt Chrome nur
// diese Wechselbilder auf (Timeline per seek, durchsichtiger Hintergrund), ffmpeg setzt sie mit ihren Dauern zu einer
// MOV mit Alphakanal zusammen. Gleiches Bild wie der volle Durchlauf, nur ein Bruchteil der Bilder.
import os from 'node:os';
import path from 'node:path';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { WerkzeugFehler } from './ausgabe.mjs';
import { FPS } from './arbeitsvideo.mjs';
import { laufen } from './programme.mjs';
import { ladePaket } from './einstellungen.mjs';
import { hyperframesChrome } from './hyperframes.mjs';

// Länge des kleinen Aufploppens im Baustein (fromTo scale 0.92 → 1 über 0.08 s): diese Bilder einzeln aufnehmen.
const POP = 0.08;

// Zustand eines Einzelbilds: sichtbarer Block, leuchtendes Wort, Bild im Aufploppen. Gleicher Zustand = gleiches Bild.
function zustand(bloecke, t, f) {
  const b = bloecke.findIndex((x) => t >= x.start && t < x.ende);
  if (b < 0) return '-';
  const block = bloecke[b];
  let w = -1;
  block.woerter.forEach((x, j) => { if (t >= x.s) w = j; });
  const pop = t - block.start < POP ? f : 'x';
  return `${b}:${w}:${pop}`;
}

// Einzelbilder (Nummern), an denen sich das Bild ändert, mit ihrer Länge in Bildern.
export function wechselBilder(bloecke, dauer, fps = FPS) {
  const gesamt = Math.max(1, Math.round(dauer * fps));
  const liste = [];
  let vorher = null;
  for (let f = 0; f < gesamt; f += 1) {
    const z = zustand(bloecke, f / fps, f);
    if (z !== vorher) liste.push({ bild: f, laenge: 0, leer: z === '-' });
    liste.at(-1).laenge += 1;
    vorher = z;
  }
  return liste;
}

// Chrome aus dem Puppeteer-Speicher (~/.cache/puppeteer), sonst das Chrome von HyperFrames. Auf einem frischen Rechner
// gibt es nur das zweite.
async function browserPfad() {
  const { getInstalledBrowsers } = await ladePaket('@puppeteer/browsers');
  const cacheDir = process.env.PUPPETEER_CACHE_DIR ?? path.join(os.homedir(), '.cache', 'puppeteer');
  const da = await getInstalledBrowsers({ cacheDir }).catch(() => []);
  const wahl = da.find((b) => b.browser === 'chrome-headless-shell') ?? da.find((b) => b.browser === 'chrome');
  if (!wahl) {
    const pfad = await hyperframesChrome();
    if (pfad) return pfad;
    throw new WerkzeugFehler('Kein Chrome für die Untertitel gefunden', { hinweis: 'node werkzeug/cli.mjs einrichtung zeigt, wie Chrome geladen wird' });
  }
  return wahl.executablePath;
}

export const concatListe = (wechsel, fps = FPS) => {
  const zeilen = ['ffconcat version 1.0'];
  // Ohne „option framerate“ liest concat jedes Bild mit 25 Bildern pro Sekunde und rundet die Zeiten falsch.
  const datei = (w) => [`file 'b${w.bild}.png'`, `option framerate ${fps}`];
  for (const w of wechsel) zeilen.push(...datei(w), `duration ${(w.laenge / fps).toFixed(6)}`);
  // Das letzte Bild noch einmal nennen, sonst gilt seine Dauer beim concat-Demuxer nicht.
  zeilen.push(...datei(wechsel.at(-1)));
  return `${zeilen.join('\n')}\n`;
};

export async function untertitelStandbilder({ ffmpeg, komposition, kompositionId, bloecke, dauer, groesse, ziel }) {
  const wechsel = wechselBilder(bloecke, dauer);
  const arbeit = `${ziel}.bilder`;
  await rm(arbeit, { recursive: true, force: true });
  await mkdir(arbeit, { recursive: true });
  const { default: puppeteer } = await ladePaket('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: await browserPfad(), headless: true, protocolTimeout: 60000, args: ['--hide-scrollbars'] });
  try {
    const page = await browser.newPage();
    const hoch = groesse.hoehe > groesse.breite;
    const basis = hoch ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
    await page.setViewport({ ...basis, deviceScaleFactor: groesse.breite / basis.width });
    await page.goto(pathToFileURL(komposition).href, { waitUntil: 'networkidle0', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const da = await page.evaluate((id) => Boolean(window.__timelines?.[id]), kompositionId);
    if (!da) throw new WerkzeugFehler(`Timeline ${kompositionId} fehlt in ${komposition}`, { hinweis: 'GSAP vom CDN geladen? Internetverbindung prüfen' });
    let leer = null;
    for (const w of wechsel) {
      const datei = path.join(arbeit, `b${w.bild}.png`);
      // Leere Bilder sind alle gleich: einmal aufnehmen, danach nur kopieren.
      if (w.leer && leer) { await writeFile(datei, leer); continue; }
      await page.evaluate((id, t) => { window.__timelines[id].seek(t, false); }, kompositionId, w.bild / FPS);
      const png = await page.screenshot({ omitBackground: true, type: 'png' });
      await writeFile(datei, png);
      if (w.leer) leer = png;
    }
  } finally {
    await browser.close();
  }
  await writeFile(path.join(arbeit, 'liste.txt'), concatListe(wechsel), 'utf8');
  // Feste Bildrate (fps auf das nächste Bild gerundet), QuickTime-RLE: hält den Alphakanal, gleiche Bilder kosten fast nichts.
  await laufen(ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(arbeit, 'liste.txt'),
    '-vf', `fps=${FPS}:round=near`, '-c:v', 'qtrle', '-pix_fmt', 'argb', ziel]);
  const bilder = (await readdir(arbeit)).length - 1;
  await rm(arbeit, { recursive: true, force: true });
  return { bilder, einzelbilder: Math.round(dauer * FPS) };
}
