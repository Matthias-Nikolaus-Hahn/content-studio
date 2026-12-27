// Brücke zu Claude Design (Design-Leinwand in Claude). Macht aus einem Stück ein Paket aus Zeichenflächen
// (.dc.html, eine je Seite) und führt Buch darüber, welche lokale Datei dort als welche hochgeladene Datei liegt.
// Hochladen und Zurückholen macht eine Claude-Sitzung, das Studio selbst hat keinen Zugang zur Leinwand.
import path from 'node:path';
import { mkdir, copyFile, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { StudioFehler, liesJson, schreibeJson, existiert } from './dateien.mjs';
import { ohneBasis } from './adressen.mjs';
import { mitSeite } from './ausgabe.mjs';

export const designOrdner = (stueckOrdner) => path.join(stueckOrdner, 'design');
const PLATZ = (n) => `cs-datei-${n}.platzhalter`;

// Die Seite des Stücks im Browser auslesen: Gestaltung, Seiten (mit fertig angepasster Schriftgröße), Merkmale am body.
export async function liesSeite({ adresse, format }) {
  return mitSeite({ adresse, format }, (seite) => seite.evaluate(() => ({
    css: [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n'),
    seiten: [...document.querySelectorAll('.seite')].map((s) => s.outerHTML),
    merkmale: { ...document.body.dataset },
  })));
}

// Gestaltung für eine Zeichenfläche umschreiben: Was am body hing, hängt dort an der Hülle .cs-stueck.
export function cssFuerLeinwand(css) {
  return css
    .replace(/@page\s*\{[^}]*\}/g, '')
    .replace(/^html, body \{[^}]*\}\s*$/m, '')
    .replace(/^html \{[^}]*\}\s*$/m, '')
    .replace(/^body \{/m, '.cs-stueck {');
}

// Adressen des Studios (/marke/…, /stueck/…) in HTML und CSS finden.
export function findeDateien(text) {
  return [...new Set([...text.matchAll(/(?:url\(\s*['"]?|src=")(\/(?:marke|stueck)\/[^'")\s]+)/g)].map((m) => m[1]))];
}

const merkmalText = (m) => Object.entries(m).map(([k, w]) => ` data-${k.replace(/[A-Z]/g, (g) => `-${g.toLowerCase()}`)}="${String(w).replace(/"/g, '&quot;')}"`).join('');

export function baueZeichenflaeche({ titel, css, seiteHtml, merkmale, format, sprache = 'de' }) {
  // {{ wäre auf der Leinwand ein Platzhalter. In Texten des Stücks kommt das nicht vor, sicher ist sicher.
  const innen = seiteHtml.replace(/\{\{/g, '{&#123;');
  return `<!doctype html>
<html lang="${sprache}">
<head>
<meta charset="utf-8">
<title>${titel.replace(/[<&]/g, ' ')}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<style>
body{margin:0}
${cssFuerLeinwand(css)}
</style>
</helmet>
<div class="cs-stueck"${merkmalText(merkmale)} style="width: ${format.breite}px; height: ${format.hoehe}px; position: relative; overflow: hidden">
${innen}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${format.breite},"height":${format.hoehe}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;
}

// Schnürt das Paket nach <stueck>/design/paket/. lokal(adresse) liefert zu einer Studio-Adresse die Datei auf der Platte.
// Die Dateien liegen danach unter paket/dateien/, in den Zeichenflächen stehen Platzhalter, bis sie hochgeladen sind.
export async function schnuerePaket({ stueck, stueckOrdner, format, formatKennung, adresse, lokal, basis = '' }) {
  const roh = await liesSeite({ adresse, format });
  const css = ohneBasis(roh.css, basis);
  const seiten = roh.seiten.map((s) => ohneBasis(s, basis));
  const { merkmale } = roh;
  if (!seiten.length) throw new StudioFehler('Die Seite des Stücks ist leer');
  const ordner = path.join(designOrdner(stueckOrdner), 'paket');
  await rm(ordner, { recursive: true, force: true });
  await mkdir(path.join(ordner, 'dateien'), { recursive: true });
  // Die Leinwand erwartet ihre Dateien unter project/.
  await mkdir(path.join(ordner, 'project'), { recursive: true });

  const adressen = findeDateien([css, ...seiten].join('\n'));
  const dateien = [];
  for (const [n, a] of adressen.entries()) {
    const quelle = await lokal(a);
    const name = `${String(n + 1).padStart(2, '0')}-${path.basename(quelle).replace(/[^A-Za-z0-9._-]/g, '-')}`;
    await copyFile(quelle, path.join(ordner, 'dateien', name));
    dateien.push({ nr: n, studio: a, datei: `dateien/${name}`, platz: PLATZ(n), hochgeladen: null });
  }
  const setze = (t) => dateien.reduce((x, d) => x.split(d.studio).join(d.platz), t);

  const zwei = (n) => String(n).padStart(2, '0');
  const boards = {};
  const flaechen = [];
  for (const [i, html] of seiten.entries()) {
    const name = i === 0 ? 'Main.dc.html' : `Seite-${zwei(i + 1)}.dc.html`;
    const titel = seiten.length > 1 ? `${stueck.name}, Seite ${i + 1}` : stueck.name;
    await writeFile(path.join(ordner, 'project', name), baueZeichenflaeche({ titel, css: setze(css), seiteHtml: setze(html), merkmale, format }));
    boards[name] = { x: i * (format.breite + 80), y: 0, w: format.breite, h: format.hoehe, title: titel };
    flaechen.push(name);
  }
  const jetzt = new Date().toISOString();
  await schreibeJson(path.join(ordner, 'project', 'canvas.json'), {
    v: 3, createdOnFiles: { v: 1, at: jetzt.replace(/\.\d+Z$/, 'Z') }, title: `Content Studio: ${stueck.name}`,
    launch: { view: 'canvas' }, pages: [], boards, order: flaechen, notes: {}, designSystems: [],
  });
  const alt = await liesBuch(stueckOrdner);
  const buch = { ...(alt?.geholt ? { geholt: alt.geholt } : {}), stand: 'geschnuert', auftrag: { art: 'hoch', seit: jetzt }, marke: stueck.marke, stueck: stueck.id, name: stueck.name, format: formatKennung, variante: stueck.variante, geschnuert: jetzt, leinwand: null, flaechen, dateien };
  await schreibeJson(path.join(designOrdner(stueckOrdner), 'buch.json'), buch);
  return { ordner, buch };
}

// Nach dem Hochladen der Dateien: Platzhalter durch die Adressen auf der Leinwand ersetzen.
// zuordnung: { "<nr>": "/_blob/…" }. Danach ist das Paket fertig zum Veröffentlichen.
export async function trageHochgeladeneEin({ stueckOrdner, leinwand, zuordnung }) {
  const basis = designOrdner(stueckOrdner);
  const buch = await liesJson(path.join(basis, 'buch.json'));
  for (const d of buch.dateien) {
    const neu = zuordnung[String(d.nr)];
    if (!neu) throw new StudioFehler(`Für ${d.datei} fehlt die hochgeladene Adresse`);
    if (!/^\/_blob\/[A-Za-z0-9_-]+$/.test(neu)) throw new StudioFehler(`Unerwartete Adresse: ${neu}`);
    d.hochgeladen = neu;
  }
  for (const name of buch.flaechen) {
    const datei = path.join(basis, 'paket', 'project', name);
    let t = await readFile(datei, 'utf8');
    for (const d of buch.dateien) t = t.split(d.platz).join(d.hochgeladen);
    await writeFile(datei, t);
  }
  buch.leinwand = leinwand;
  buch.stand = 'hochgeladen';
  delete buch.auftrag;
  buch.hochgeladen = new Date().toISOString();
  await schreibeJson(path.join(basis, 'buch.json'), buch);
  return buch;
}

export async function liesBuch(stueckOrdner) {
  const datei = path.join(designOrdner(stueckOrdner), 'buch.json');
  return (await existiert(datei)) ? liesJson(datei) : null;
}

// ---------- Zurück: von der Leinwand ins Studio ----------

// Eine Zeichenfläche wieder in ihre Teile zerlegen: Gestaltung, Merkmale der Hülle, Inhalt.
export function zerlegeZeichenflaeche(text) {
  const css = /<helmet>\s*<style>([\s\S]*?)<\/style>\s*<\/helmet>/.exec(text)?.[1];
  const huelle = /<div class="cs-stueck"([^>]*)>([\s\S]*)<\/div>\s*<\/x-dc>/.exec(text);
  if (css == null || !huelle) throw new StudioFehler('Die Zeichenfläche hat nicht mehr die Form, die das Studio hochgeladen hat (Hülle .cs-stueck fehlt)');
  const merkmale = [...huelle[1].matchAll(/\sdata-([a-z-]+)="([^"]*)"/g)].map(([, k, w]) => ` data-${k}="${w}"`).join('');
  return { css: css.replace(/^\s*body\{margin:0\}\s*/, ''), merkmale, innen: huelle[2].trim() };
}

// Was von der Leinwand kommt, läuft im Studio als Seite. Skripte und Ereignis-Attribute haben dort nichts verloren.
export const entschaerfe = (html) => html
  .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
  .replace(/<(iframe|object|embed)\b[\s\S]*?<\/\1\s*>/gi, '')
  .replace(/<\/?(iframe|object|embed)\b[^>]*>/gi, '')
  .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  .replace(/javascript:/gi, '');

async function alleDateien(ordner) {
  const liste = [];
  for (const e of await readdir(ordner, { withFileTypes: true }).catch(() => [])) {
    if (e.isDirectory()) liste.push(...await alleDateien(path.join(ordner, e.name)));
    else liste.push(path.join(ordner, e.name));
  }
  return liste;
}

// quelle: Ordner mit den geholten Dateien (project/<fläche>.dc.html, dazu neue Bilder, benannt nach ihrer Kennung).
// Legt den Stand unter <stueck>/design/geholt.json ab. Fehlen neue Bilder, nennt der Fehler ihre Kennungen.
export async function holeZurueck({ stueckOrdner, quelle, bildAdresse }) {
  const basis = designOrdner(stueckOrdner);
  const buch = await liesBuch(stueckOrdner);
  if (!buch?.leinwand) throw new StudioFehler('Dieses Stück liegt noch nicht auf einer Leinwand');
  const dateien = await alleDateien(quelle);
  const zurueck = new Map(buch.dateien.map((d) => [d.hochgeladen, d.studio]));
  const fehlend = new Set();
  let css = null; let merkmale = '';
  const seiten = [];
  for (const name of buch.flaechen) {
    const datei = dateien.find((d) => d.endsWith(path.join('project', name)));
    if (!datei) continue; // Zeichenfläche auf der Leinwand gelöscht
    const teil = zerlegeZeichenflaeche(await readFile(datei, 'utf8'));
    css ??= teil.css; merkmale ||= teil.merkmale;
    seiten.push(entschaerfe(teil.innen));
  }
  if (!seiten.length) throw new StudioFehler(`In ${quelle} liegt keine Zeichenfläche dieses Stücks (${buch.flaechen.join(', ')})`);
  const uebersetze = async (text) => {
    let t = text;
    for (const adresse of new Set(text.match(/\/_blob\/[A-Za-z0-9_-]+/g) ?? [])) {
      if (!zurueck.has(adresse)) {
        // Auf der Leinwand neu eingesetztes Bild: in den Ordner des Stücks übernehmen.
        const kennung = adresse.split('/').pop();
        const fund = dateien.find((d) => path.basename(d).startsWith(kennung));
        if (!fund) { fehlend.add(kennung); continue; }
        const neu = `design-${kennung.slice(0, 12)}${path.extname(fund).toLowerCase()}`;
        await mkdir(path.join(stueckOrdner, 'bilder'), { recursive: true });
        await copyFile(fund, path.join(stueckOrdner, 'bilder', neu));
        zurueck.set(adresse, bildAdresse(neu));
      }
      t = t.split(adresse).join(zurueck.get(adresse));
    }
    return t;
  };
  const stand = { css: await uebersetze(css), merkmale, seiten: [] };
  for (const s of seiten) stand.seiten.push(await uebersetze(s));
  if (fehlend.size) throw new StudioFehler(`Neue Bilder von der Leinwand fehlen noch: ${[...fehlend].join(', ')}`);
  const jetzt = new Date().toISOString();
  await schreibeJson(path.join(basis, 'geholt.json'), { ...stand, format: buch.format, variante: buch.variante, leinwand: buch.leinwand, geholt: jetzt });
  buch.geholt = jetzt;
  delete buch.auftrag;
  await schreibeJson(path.join(basis, 'buch.json'), buch);
  return { seiten: stand.seiten.length, format: buch.format, variante: buch.variante, leinwand: buch.leinwand, geholt: jetzt };
}

export async function liesGeholt(stueckOrdner) {
  const datei = path.join(designOrdner(stueckOrdner), 'geholt.json');
  if (!(await existiert(datei))) throw new StudioFehler('Der Stand aus Claude Design fehlt (design/geholt.json)', 404);
  return liesJson(datei);
}

// Im Studio den Auftrag vermerken, den eine Claude-Sitzung abarbeitet.
export async function merkeAuftrag(stueckOrdner, art) {
  const buch = await liesBuch(stueckOrdner);
  if (!buch) throw new StudioFehler('Für dieses Stück gibt es noch kein Paket');
  buch.auftrag = { art, seit: new Date().toISOString() };
  await schreibeJson(path.join(designOrdner(stueckOrdner), 'buch.json'), buch);
  return buch;
}
