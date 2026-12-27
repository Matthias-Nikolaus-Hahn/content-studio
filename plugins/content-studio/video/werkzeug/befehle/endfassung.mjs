import { stilMasken } from '../lib/sprecher.mjs';
import path from 'node:path';
import { klicksDesProjekts, leseScreenStudio } from './abnahme.mjs';
import { audioPfad, leseProjektSounds } from '../lib/sounds.mjs';
import { soundZeiten } from '../../studio/web/src/lib/sounds.js';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { arbeitsvideoGraph } from '../lib/arbeitsvideo.mjs';
import { schreibeChatNachricht } from '../lib/chat.mjs';
import { ANIMATION, leseEinblendungen, maskenAuffrischen } from '../lib/einblendungen.mjs';
import { HYPERFRAMES } from '../lib/hyperframes.mjs';
import {
  einblendungDatei, einblendungenUeberlagern, sprachPhrasen, endfassungArgumente, soundsMischen, erwarteteBytes, kompositionArgumente,
  lautheitAnwendenArgumente, lautheitMessenArgumente, leseLoudnormJson, zielGroesse,
} from '../lib/endfassung.mjs';
import { leseProfil } from '../lib/marke.mjs';
import { mitDucking } from '../lib/klang.mjs';
import { leseJson } from '../lib/dateien.mjs';
import { rastern, segmente } from '../../studio/web/src/lib/zeitachse.js';
import { platzPruefen } from '../lib/platz.mjs';
import { laufen } from '../lib/programme.mjs';
import { kurzname, leseProjekt, projektPfad, schreibeProjekt, setzePhase } from '../lib/projekt.mjs';
import { leseSchnitt } from '../lib/schnitt.mjs';
import { ergaenzungsArt, leseStil, stilErgaenzen, stilMitMarke } from '../lib/videostil.mjs';
import { runden3 } from '../lib/zeit.mjs';
import { untertitelStandbilder } from '../lib/standbilder.mjs';

const NACH_ABNAHME = ['rendern', 'fertig'];

async function zeitpunkt(datei) {
  try {
    return (await stat(datei)).mtimeMs;
  } catch {
    return null;
  }
}

// Eine Einblendung nur neu rendern, wenn Komposition oder Theme neuer sind als die fertige Datei
// (spart bei der zweiten und dritten Runde der Selbstprüfung Minuten).
async function einblendungRendern(ordner, e, groesse, einst) {
  const ziel = projektPfad(ordner, einblendungDatei(e, groesse));
  const fertig = await zeitpunkt(ziel);
  const quellen = await Promise.all([e.datei, 'theme.css'].map((d) => zeitpunkt(projektPfad(ordner, `${ANIMATION}/${d}`))));
  if (fertig !== null && quellen.every((q) => q === null || q < fertig)) return false;
  await mkdir(path.dirname(ziel), { recursive: true });
  // Untertitel: nur die Wechselbilder aufnehmen statt jedes Einzelbilds (rund zehnmal schneller).
  if (e.baustein === 'untertitel' && e.werte?.bloecke) {
    await untertitelStandbilder({
      ffmpeg: einst.ffmpeg, komposition: projektPfad(ordner, `${ANIMATION}/${e.datei}`), kompositionId: e.komposition,
      bloecke: JSON.parse(e.werte.bloecke), dauer: e.dauer, groesse, ziel,
    });
    return true;
  }
  await laufen(process.execPath, kompositionArgumente({ cli: HYPERFRAMES, animation: projektPfad(ordner, ANIMATION), datei: e.datei, ziel, groesse }));
  return true;
}

export async function rendern({ optionen, einstellungen: einst }) {
  if (!optionen.projekt) {
    throw new WerkzeugFehler('--projekt fehlt', { code: 2, hinweis: 'node werkzeug/cli.mjs rendern --projekt <ordner> [--aufloesung 1080p|4k]' });
  }
  const ordner = path.resolve(optionen.projekt);
  const projekt = await leseProjekt(ordner);
  if (!NACH_ABNAHME.includes(projekt.phase) && !optionen.trotzdem) {
    throw new WerkzeugFehler(`Erst abnehmen: Phase ist ${projekt.phase}`, {
      hinweis: 'Im Studio „Abnehmen und rendern“ drücken, oder mit --trotzdem einen Probelauf rendern',
    });
  }
  const schnitt = await leseSchnitt(ordner);
  if (!schnitt?.clips?.length) throw new WerkzeugFehler('Keine Schnittliste mit Clips', { hinweis: 'Erst im Studio schneiden' });
  const profil = projekt.marke ? await leseProfil(projekt.marke).catch(() => null) : null;
  const stil = projekt.stil ? await stilErgaenzen(stilMitMarke(await leseStil(projekt.stil), profil, projekt), ergaenzungsArt(projekt)) : null;
  const groesse = zielGroesse(projekt, optionen.aufloesung);
  await maskenAuffrischen(ordner);
  const einblendungen = await leseEinblendungen(ordner);
  const t0 = Date.now();

  // Erst alles prüfen, was schiefgehen kann, dann die langen Schritte.
  const g = arbeitsvideoGraph({
    projekt, schnitt, stil, einblendungen, groesse, quelle: 'original', screenStudio: await leseScreenStudio(ordner), tonAusgang: 'tonroh',
    masken: await stilMasken(ordner, projekt, stil),
  });
  const u = einblendungenUeberlagern(g, einblendungen, groesse);
  const projektSounds = await leseProjektSounds(ordner);
  const klickZeiten = projektSounds.some((s) => s.klicks) ? ((await klicksDesProjekts(ordner)) ?? []) : [];
  const zeiten = soundZeiten(projektSounds, einblendungen, klickZeiten).filter((x) => x.zeit < g.dauer);
  const woerter = mitDucking(projekt.klang) && projekt.transkript?.woerter
    ? ((await leseJson(projektPfad(ordner, projekt.transkript.woerter)).catch(() => null))?.woerter ?? []) : [];
  const phrasen = sprachPhrasen(woerter, rastern(segmente(schnitt, projekt.dauer)));
  const m = soundsMischen(u.graph, { ersterEingang: g.eingaenge.length + u.dateien.length, zeiten, ducking: phrasen.length ? { phrasen } : null });
  await platzPruefen(ordner, erwarteteBytes(g.dauer, groesse), 'die Endfassung');

  let neu = 0;
  for (const e of einblendungen.filter((x) => x.datei && x.komposition)) {
    if (await einblendungRendern(ordner, e, groesse, einst)) neu += 1;
  }

  const graphDatei = projektPfad(ordner, 'render/endfassung-graph.txt');
  const roh = projektPfad(ordner, 'render/endfassung-roh.mov');
  await mkdir(path.dirname(graphDatei), { recursive: true });
  await writeFile(graphDatei, m.graph, 'utf8');
  await laufen(einst.ffmpeg, endfassungArgumente({
    eingaenge: [...[...g.eingaenge, ...u.dateien].map((e) => projektPfad(ordner, e)), ...m.dateien.map((d) => audioPfad(d))],
    graphDatei, ausgang: u.ausgang, ziel: roh, dauer: g.dauer,
  }));

  const messung = leseLoudnormJson((await laufen(einst.ffmpeg, lautheitMessenArgumente(roh))).stderr);
  if (!messung) throw new WerkzeugFehler('Lautheit ließ sich nicht messen', { hinweis: `Zwischendatei ansehen: ${roh}` });
  const datei = `export/${kurzname(projekt.name)}.mp4`;
  await mkdir(projektPfad(ordner, 'export'), { recursive: true });
  await laufen(einst.ffmpeg, lautheitAnwendenArgumente({ roh, ziel: projektPfad(ordner, datei), messung }));
  await rm(roh, { force: true });

  const sekunden = runden3((Date.now() - t0) / 1000);
  const aktuell = await leseProjekt(ordner);
  aktuell.endfassung = { datei, aufloesung: groesse.name, entwurf: aktuell.entwurf ?? null, erstellt: new Date().toISOString(), sekunden };
  await schreibeProjekt(ordner, aktuell);
  if (NACH_ABNAHME.includes(projekt.phase)) await setzePhase(ordner, 'fertig');
  await schreibeChatNachricht(ordner, { von: 'studio', text: `Endfassung fertig (${groesse.breite} × ${groesse.hoehe}): ${datei}` });
  return {
    datei, aufloesung: `${groesse.breite}x${groesse.hoehe}`, dauer: g.dauer, einblendungen: u.anzahl, sounds: zeiten.length, neuGerendert: neu,
    sekunden, lautheitVorher: Number(messung.input_i),
  };
}
