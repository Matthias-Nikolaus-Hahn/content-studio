// Markenpaket: eine Marke als eine ZIP-Datei zum Verschicken. Packen geht bei dem, der sie anlegt, einspielen beim Kunden.
// Inhalt: <kennung>/ mit paket.json, marke.json, assets/, dazu video/ (Video-Profil) und content/grafik.json, wenn es sie gibt.
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { KENNUNG } from './marken.mjs';

const ERLAUBT = /\.(json|css|html|svg|png|jpe?g|webp|avif|woff2?|ttf|otf|txt|md)$/i;
const TEXT = /\.(json|css|html|svg|txt|md)$/i;
export const GRENZE = 100 * 1024 * 1024;
const PFLICHT = ['dunkel', 'papier', 'signal'];

export class PaketFehler extends Error {
  constructor(text, status = 400, art = null) { super(text); this.status = status; this.art = art; }
}
const da = (p) => stat(p).then(() => true, () => false);
const zip = (args) => promisify(execFile)('tar', args, { env: { ...process.env, COPYFILE_DISABLE: '1' } });

// Alle Dateien unter einem Ordner, relativ. Verknüpfungen brechen ab, sie könnten aus dem Paket hinaus zeigen.
async function dateien(ordner) {
  const liste = [];
  for (const e of await readdir(ordner, { recursive: true, withFileTypes: true })) {
    if (e.isSymbolicLink()) throw new PaketFehler(`Verknüpfung im Paket ist nicht erlaubt: ${e.name}`);
    if (e.isFile()) liste.push(path.relative(ordner, path.join(e.parentPath, e.name)).split(path.sep).join('/'));
  }
  return liste;
}

async function kopiere(von, nach, namen) {
  for (const n of namen) {
    await mkdir(path.dirname(path.join(nach, n)), { recursive: true });
    await cp(path.join(von, n), path.join(nach, n));
  }
}

async function liesMarke(ordner) {
  let text; let daten;
  try { text = await readFile(path.join(ordner, 'marke.json'), 'utf8'); daten = JSON.parse(text); } catch (f) { throw new PaketFehler(`marke.json nicht lesbar: ${f.message}`); }
  const rollen = new Set((Array.isArray(daten?.gestaltung?.farben) ? daten.gestaltung.farben : []).map((f) => f.rolle));
  const fehlt = PFLICHT.filter((r) => !rollen.has(r));
  if (fehlt.length) throw new PaketFehler(`In der marke.json fehlen Farben: ${fehlt.join(', ')}`);
  return { text, daten, name: String(daten.meta?.kurzname ?? daten.meta?.kunde ?? '') };
}

const ANLEITUNG = (name, kennung) => `Marke: ${name}

So kommt die Marke ins Studio (Deutsch)
1. Diese Datei nicht entpacken, sondern so lassen, wie sie ist.
2. Im Studio auf „Marken“ gehen und „Markenpaket einspielen“ wählen.
   Oder in Claude schreiben: „Spiel das Markenpaket aus meinen Downloads ein.“
3. Von Hand: den Ordner „${kennung}“ nach „Marken“ in deinem Benutzerordner legen.

How to add the brand to the studio (English)
1. Leave this file as it is, do not unpack it.
2. In the studio, open “Brands” and choose “Import brand package”.
   Or tell Claude: “Import the brand package from my downloads.”
3. By hand: put the folder “${kennung}” into “Marken” in your user folder.
`;

// ort: Ordner der Marke. ziel: Ordner, in den die ZIP-Datei kommt.
export async function packe({ kennung, ort, videoMarken, contentMarken, ziel }) {
  if (!KENNUNG.test(kennung)) throw new PaketFehler(`Ungültige Kennung: ${kennung}`);
  const { text, daten, name } = await liesMarke(ort);
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'markenpaket-'));
  try {
    const o = path.join(tmp, kennung);
    await mkdir(o);
    await writeFile(path.join(o, 'marke.json'), text);
    const assets = (await da(path.join(ort, 'assets'))) ? (await dateien(path.join(ort, 'assets'))).filter((n) => ERLAUBT.test(n)) : [];
    await kopiere(path.join(ort, 'assets'), path.join(o, 'assets'), assets);
    const hinweise = [];

    const video = path.join(videoMarken, kennung);
    const teile = { video: false, content: false };
    if (await da(path.join(video, 'profil.json'))) {
      const profil = JSON.parse(await readFile(path.join(video, 'profil.json'), 'utf8'));
      if (profil.quelle?.pruefsumme !== createHash('sha256').update(text).digest('hex')) {
        hinweise.push('Das Video-Profil passt nicht zur aktuellen marke.json und ist nicht im Paket. Erst abgleichen, dann neu packen.');
      } else {
        await kopiere(video, path.join(o, 'video'), (await dateien(video)).filter((n) => ERLAUBT.test(n) && n !== 'geschmack.md'));
        const { pfad, ...quelle } = profil.quelle;
        await writeFile(path.join(o, 'video', 'profil.json'), `${JSON.stringify({ ...profil, quelle: { ...quelle, ort: 'marken', pfad: `${kennung}/marke.json` } }, null, 2)}\n`);
        teile.video = true;
      }
    } else hinweise.push('Ohne Video-Profil. Claude leitet es beim Kunden ab.');
    if (await da(path.join(contentMarken, kennung, 'grafik.json'))) {
      await kopiere(path.join(contentMarken, kennung), path.join(o, 'content'), ['grafik.json']);
      teile.content = true;
    }
    await writeFile(path.join(o, 'paket.json'), `${JSON.stringify({ art: 'studio-marke', fassung: 1, kennung, name, version: daten.meta?.version ?? null }, null, 2)}\n`);
    await writeFile(path.join(o, 'SO-GEHTS.txt'), ANLEITUNG(name, kennung));

    for (const n of await dateien(o)) {
      if (TEXT.test(n) && (await readFile(path.join(o, n), 'utf8')).includes(os.homedir())) throw new PaketFehler(`In ${n} steht ein Pfad von diesem Rechner. Bitte erst entfernen.`);
    }
    await mkdir(ziel, { recursive: true });
    const datei = path.join(ziel, `${kennung}-marke.zip`);
    await rm(datei, { force: true });
    await zip(['--format', 'zip', '-cf', datei, '-C', tmp, kennung]);
    return { datei, kennung, name, teile, schriften: assets.filter((n) => n.startsWith('fonts/')), hinweise, groesse: (await stat(datei)).size };
  } finally { await rm(tmp, { recursive: true, force: true }); }
}

// Der Ordner mit der marke.json: das Paket selbst oder genau ein Ordner darin.
async function findeWurzel(ordner) {
  if (await da(path.join(ordner, 'marke.json'))) return ordner;
  const treffer = [];
  for (const e of await readdir(ordner, { withFileTypes: true })) {
    if (e.isDirectory() && e.name !== '__MACOSX' && await da(path.join(ordner, e.name, 'marke.json'))) treffer.push(path.join(ordner, e.name));
  }
  if (treffer.length !== 1) throw new PaketFehler(treffer.length ? 'In der Datei stecken mehrere Marken. Bitte einzeln einspielen.' : 'Das ist kein Markenpaket: Es fehlt die Datei marke.json.');
  return treffer[0];
}

// quelle: ZIP-Datei oder schon entpackter Ordner (Safari entpackt Downloads von selbst).
// Umbenennen geht nur auf derselben Platte. Liegt ~/Marken woanders, wird kopiert und danach gelöscht.
async function verschiebe(von, nach) {
  await mkdir(path.dirname(nach), { recursive: true });
  try { await rename(von, nach); } catch (f) {
    if (f.code !== 'EXDEV') throw f;
    try { await cp(von, nach, { recursive: true }); } catch (g) { await rm(nach, { recursive: true, force: true }); throw g; }
    await rm(von, { recursive: true, force: true });
  }
}

export async function spieleEin({ quelle, marken, videoMarken, contentMarken, sicherung, ersetzen = false }) {
  const info = await stat(quelle).catch(() => { throw new PaketFehler(`Nicht gefunden: ${quelle}`, 404); });
  await mkdir(marken, { recursive: true });
  // Neben dem Ziel, damit das Umbenennen am Ende auf derselben Platte bleibt. Der Punkt hält den Ordner aus der Markenliste.
  const tmp = await mkdtemp(path.join(marken, '.einspielen-'));
  try {
    let basis = quelle;
    if (info.isFile()) {
      if (info.size > GRENZE) throw new PaketFehler('Die Datei ist größer als 100 MB.', 413);
      basis = path.join(tmp, 'roh');
      await mkdir(basis);
      await zip(['-xf', quelle, '-C', basis]).catch(() => { throw new PaketFehler('Die Datei lässt sich nicht öffnen. Erwartet wird ein Markenpaket als ZIP-Datei.'); });
    }
    const wurzel = await findeWurzel(basis);
    const { name } = await liesMarke(wurzel);
    const paket = await readFile(path.join(wurzel, 'paket.json'), 'utf8').then(JSON.parse, () => ({}));
    const kennung = paket.kennung ?? path.basename(wurzel);
    if (!KENNUNG.test(kennung)) throw new PaketFehler(`Der Ordnername „${kennung}“ geht nicht. Erlaubt sind Kleinbuchstaben, Ziffern und Bindestrich.`);

    const alle = await dateien(wurzel);
    const nimm = { marke: [], video: [], content: [] };
    const ausgelassen = [];
    for (const n of alle) {
      if (['paket.json', 'SO-GEHTS.txt'].includes(n) || /(^|\/)(\.DS_Store|\._[^/]*)$/.test(n)) continue;
      if (!ERLAUBT.test(n)) ausgelassen.push(n);
      else if (n === 'marke.json' || n.startsWith('assets/')) nimm.marke.push(n);
      else if (n.startsWith('video/')) nimm.video.push(n.slice(6));
      else if (n === 'content/grafik.json') nimm.content.push('grafik.json');
      else ausgelassen.push(n);
    }
    if (!nimm.video.includes('profil.json')) nimm.video = [];

    const ziele = { marke: path.join(marken, kennung), video: path.join(videoMarken, kennung), content: path.join(contentMarken, kennung) };
    const vorhanden = await da(path.join(ziele.marke, 'marke.json'));
    if (vorhanden && !ersetzen) throw new PaketFehler(`Die Marke „${name || kennung}“ gibt es schon.`, 409, 'vorhanden');

    // Erst alles bereitlegen, dann tauschen. Bricht das Kopieren ab, bleibt die alte Marke unberührt.
    const quellen = { marke: wurzel, video: path.join(wurzel, 'video'), content: path.join(wurzel, 'content') };
    const neu = Object.keys(nimm).filter((k) => nimm[k].length);
    for (const k of neu) await kopiere(quellen[k], path.join(tmp, 'neu', k), nimm[k]);
    if (neu.includes('video')) await cp(path.join(ziele.video, 'geschmack.md'), path.join(tmp, 'neu', 'video', 'geschmack.md')).catch(() => {});
    const alt = path.join(sicherung, `${kennung}-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    let gesichert = null;
    const zurueck = [];
    try {
      for (const k of neu) {
        if (await da(ziele[k])) {
          await verschiebe(ziele[k], path.join(alt, k));
          gesichert = alt;
          zurueck.unshift(() => verschiebe(path.join(alt, k), ziele[k]));
        }
        await verschiebe(path.join(tmp, 'neu', k), ziele[k]);
        zurueck.unshift(() => rm(ziele[k], { recursive: true, force: true }));
      }
    } catch (f) {
      try { for (const schritt of zurueck) await schritt(); } catch { throw new PaketFehler(`Das Einspielen ist abgebrochen (${f.code ?? f.message}). Die alte Fassung liegt in ${alt}.`, 500); }
      throw new PaketFehler(`Das Einspielen ist abgebrochen (${f.code ?? f.message}). Es ist alles wie vorher.`, 500);
    }
    return { kennung, name, ersetzt: vorhanden, teile: { video: neu.includes('video'), content: neu.includes('content') }, ausgelassen, sicherung: gesichert };
  } finally { await rm(tmp, { recursive: true, force: true }); }
}
