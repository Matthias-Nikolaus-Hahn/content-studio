import path from 'node:path';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { existiert, leseJson, schreibeJson } from '../lib/dateien.mjs';
import {
  BAUSTEINE, NAME_MUSTER, abgleichenProfil, kopienFuer, leseProfil, listeMarken, markenOrdner,
  markenOhneProfil, parseRollen, profilAusMarkeJson, profilAusWerten, quelleOrt, quellePfad, quelleStand, themeCss,
} from '../lib/marke.mjs';
import { markenQuellen } from '../lib/einstellungen.mjs';
import { studioAdresse } from '../lib/adresse.mjs';
import { esc, vorlagenOrdner, vorschauHtml } from '../lib/marke-vorschau.mjs';
import { kurzname } from '../lib/projekt.mjs';

const ABLEITEN = 'node werkzeug/cli.mjs marke ableiten [<marke.json|design.md>] <marke> [--werte werte.json] [--rollen accent=signal] [--neu]';
const GESCHMACK = '# Geschmack dieser Marke\n\nBestätigte Regeln aus fertigen Videos. Nur Einträge, die Nutzer bestätigt hat.\n';
const ansichtAdresse = async (marke) => `${(await studioAdresse()).adresse}/#/marken/${marke}`;

function pruefeName(marke) {
  if (!NAME_MUSTER.test(marke)) {
    throw new WerkzeugFehler(`Ungültiger Markenname: ${marke}`, {
      code: 2, hinweis: `Nur Kleinbuchstaben, Ziffern und Bindestrich, zum Beispiel ${kurzname(marke)}`,
    });
  }
}

// <Marken>/<marke>/marke.json, wenn kein Pfad angegeben ist.
async function sucheQuelle(marke) {
  const basis = await markenQuellen();
  const datei = path.join(basis, marke, 'marke.json');
  if (!(await existiert(datei))) {
    throw new WerkzeugFehler(`Keine marke.json für ${marke}: ${datei}`, { hinweis: `Marke dort anlegen, oder den Pfad angeben: ${ABLEITEN}` });
  }
  return datei;
}

async function profilAusQuelle(quelle, marke, optionen) {
  const ergebnis = await leseQuelle(quelle, marke, optionen);
  const { pfad, ...rest } = ergebnis.profil.quelle;
  ergebnis.profil.quelle = { ...rest, ...quelleOrt(pfad, await markenQuellen()) };
  return ergebnis;
}

async function leseQuelle(quelle, marke, { rollen = {}, werte = null } = {}) {
  let text;
  try {
    text = await readFile(quelle, 'utf8');
  } catch {
    throw new WerkzeugFehler(`Markenquelle nicht lesbar: ${quelle}`, { hinweis: 'Pfad zu marke.json oder design.md angeben' });
  }
  if (quelle.toLowerCase().endsWith('.json')) {
    let daten;
    try { daten = JSON.parse(text); } catch (f) { throw new WerkzeugFehler(`marke.json ist kein gültiges JSON: ${f.message}`); }
    const profil = profilAusMarkeJson(daten, { marke, pfad: quelle, text, rollen });
    return { profil, kopien: kopienFuer(profil, path.join(path.dirname(quelle), 'assets')) };
  }
  if (!werte || werte === true) {
    throw new WerkzeugFehler('Bei design.md liest Claude die Werte und übergibt sie mit --werte <datei.json>', { code: 2, hinweis: ABLEITEN });
  }
  return profilAusWerten(await leseJson(path.resolve(werte)), { marke, pfad: quelle, text });
}

// Kopiert nur fehlende Bausteine: was Claude für die Marke angepasst hat, bleibt.
async function vorlagenKopieren(ordner, profil, format = '16:9') {
  const unter = format === '9:16' ? '9x16' : '16x9';
  const karte = {};
  for (const name of BAUSTEINE) {
    const vorlage = path.join(vorlagenOrdner(format), `${name}.html`);
    if (!(await existiert(vorlage))) continue;
    // Im Studio gelöschte Bausteine kommen nicht aus den Vorlagen zurück.
    if (profil.geloeschteBausteine?.[format]?.includes(name)) continue;
    const ziel = path.join(ordner, 'bausteine', unter, `${name}.html`);
    if (!(await existiert(ziel))) {
      let html = await readFile(vorlage, 'utf8');
      const logo = profil.logo?.hell;
      html = logo
        ? html.replaceAll('{{logo-hell}}', `../../${logo}`)
        : html.replace(/\s*<img class="logo"[^>]*\{\{logo-hell\}\}[^>]*>/g, '');
      html = html.replaceAll('{{marke}}', esc(profil.name));
      await mkdir(path.dirname(ziel), { recursive: true });
      await writeFile(ziel, html, 'utf8');
    }
    karte[name] = `bausteine/${unter}/${name}.html`;
  }
  return karte;
}

// Bausteine beider Formate; vorhandene Einträge im Profil gehen vor.
async function bausteineErgaenzen(ordner, profil) {
  const b = profil.bausteine ?? {};
  profil.bausteine = {
    ...b,
    '16:9': { ...(await vorlagenKopieren(ordner, profil, '16:9')), ...b['16:9'] },
    '9:16': { ...(await vorlagenKopieren(ordner, profil, '9:16')), ...b['9:16'] },
  };
  return profil;
}

async function schreibeAnsicht(ordner, profil) {
  await writeFile(path.join(ordner, 'theme.css'), themeCss(profil), 'utf8');
  await writeFile(path.join(ordner, 'vorschau.html'), vorschauHtml(profil), 'utf8');
}

async function speichere(ordner, profil, kopien) {
  const fehlend = [];
  for (const k of kopien) {
    if (!(await existiert(k.von))) {
      fehlend.push(k.von);
      continue;
    }
    const ziel = path.join(ordner, ...k.nach.split('/'));
    await mkdir(path.dirname(ziel), { recursive: true });
    await copyFile(k.von, ziel);
  }
  await mkdir(ordner, { recursive: true });
  await bausteineErgaenzen(ordner, profil);
  await schreibeJson(path.join(ordner, 'profil.json'), profil);
  await schreibeAnsicht(ordner, profil);
  if (!(await existiert(path.join(ordner, 'geschmack.md')))) await writeFile(path.join(ordner, 'geschmack.md'), GESCHMACK, 'utf8');
  return {
    marke: profil.marke,
    ordner,
    farben: profil.farben,
    schriften: { display: profil.schriften?.display?.familie ?? null, body: profil.schriften?.body?.familie ?? null },
    fehlend,
    adresse: await ansichtAdresse(profil.marke),
  };
}

export async function ableiten({ positionen, optionen }) {
  const marke = positionen[1] ?? positionen[0];
  if (!marke) throw new WerkzeugFehler('Quelle oder Markenname fehlt', { code: 2, hinweis: ABLEITEN });
  pruefeName(marke);
  const quelle = positionen[1] ? path.resolve(positionen[0]) : await sucheQuelle(marke);
  const ordner = path.join(markenOrdner(), marke);
  if (!optionen.neu && (await existiert(path.join(ordner, 'profil.json')))) {
    throw new WerkzeugFehler(`Marke ${marke} gibt es schon`, {
      code: 2,
      hinweis: `Änderungen der Quelle übernehmen: node werkzeug/cli.mjs marke abgleichen ${marke}. Ganz neu ableiten (Video-Zusätze gehen verloren): --neu`,
    });
  }
  const { profil, kopien } = await profilAusQuelle(quelle, marke, { rollen: parseRollen(optionen.rollen), werte: optionen.werte });
  return speichere(ordner, profil, kopien);
}

export async function abgleichen({ positionen, optionen }) {
  const marke = positionen[0];
  if (!marke) throw new WerkzeugFehler('Markenname fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs marke abgleichen <marke> [--quelle [<pfad>]] [--rollen muted=mittel] [--werte werte.json]' });
  const alt = await leseProfil(marke);
  // --quelle wechselt die Quelle (ohne Pfad: <Marken>/<marke>/marke.json). Video-Zusätze und Bausteine bleiben.
  let datei = quellePfad(alt.quelle, await markenQuellen());
  if (optionen.quelle) datei = optionen.quelle === true ? await sucheQuelle(marke) : path.resolve(String(optionen.quelle));
  else {
    const stand = await quelleStand(alt);
    if (stand === 'fehlt') {
      throw new WerkzeugFehler(`Markenquelle fehlt: ${datei}`, {
        hinweis: `Neue Quelle angeben, Video-Zusätze bleiben: node werkzeug/cli.mjs marke abgleichen ${marke} --quelle <pfad>`,
      });
    }
    if (stand === 'gleich' && !optionen.trotzdem && !optionen.rollen) return { marke, geaendert: false };
  }
  const { profil, kopien } = await profilAusQuelle(datei, marke, { rollen: { ...alt.farbRollen, ...parseRollen(optionen.rollen) }, werte: optionen.werte });
  return { ...(await speichere(path.join(markenOrdner(), marke), abgleichenProfil(alt, profil), kopien)), geaendert: true };
}

export async function liste() {
  const quellen = await markenQuellen();
  return { marken: await listeMarken(), ohneProfil: await markenOhneProfil(quellen), quellen };
}

// Nach Änderungen an profil.json (Tempo, Zusätze): Theme und Musterseite neu schreiben.
export async function vorschau({ positionen }) {
  const marke = positionen[0];
  if (!marke) throw new WerkzeugFehler('Markenname fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs marke vorschau <marke>' });
  const ordner = path.join(markenOrdner(), marke);
  const profil = await bausteineErgaenzen(ordner, await leseProfil(marke));
  await schreibeJson(path.join(ordner, 'profil.json'), profil);
  await schreibeAnsicht(ordner, profil);
  return { marke, datei: path.join(ordner, 'vorschau.html'), adresse: await ansichtAdresse(marke), bausteine: profil.bausteine };
}
