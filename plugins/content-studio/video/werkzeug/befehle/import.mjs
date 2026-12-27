import path from 'node:path';
import { zusatzKopieren } from '../lib/import/screenstudio.mjs';
import { copyFile, mkdir, rm } from 'node:fs/promises';
import { WerkzeugFehler } from '../lib/ausgabe.mjs';
import { medienInfo } from '../lib/programme.mjs';
import { platzPruefen } from '../lib/platz.mjs';
import { projektAnlegen, projektPfad, schreibeProjekt } from '../lib/projekt.mjs';
import { spurenAbgleichen } from '../lib/abgleich.mjs';
import { quellArt, quelleLesen, standardName } from '../lib/import/quelle.mjs';
import { groesse, spurUebernehmen } from '../lib/import/uebernehmen.mjs';
import { gesamtDauer, haupttonWaehlen } from '../lib/import/spuren.mjs';
import { formatVorschlag, stilVorschlag } from '../lib/stil.mjs';

const FORMATE = ['16:9', '9:16'];
const AUFRUF = 'node werkzeug/cli.mjs import <datei|ordner|paket.screenstudio> [--marke m] [--stil s] [--format 16:9|9:16] [--name n] [--spuren kamera=a.mp4,bildschirm=b.mp4,ton=c.wav]';

export async function ausfuehren({ positionen, optionen, einstellungen: einst }) {
  if (!positionen[0]) throw new WerkzeugFehler('Quelle fehlt', { code: 2, hinweis: AUFRUF });
  if (optionen.format !== undefined && !FORMATE.includes(optionen.format)) throw new WerkzeugFehler(`Unbekanntes Format: ${optionen.format}`, { code: 2, hinweis: 'Erlaubt: 16:9 oder 9:16' });
  const quelle = path.resolve(positionen[0]);
  const art = await quellArt(quelle);
  const { spuren: roh, zusatz } = await quelleLesen(art, quelle, optionen.spuren);

  let bedarf = 0;
  for (const s of roh) bedarf += await groesse(s);
  await mkdir(einst.ablage, { recursive: true });
  if (!optionen.trotzdem) await platzPruefen(einst.ablage, bedarf, 'den Import');

  const name = optionen.name ?? standardName(quelle);
  const ordner = await projektAnlegen(einst.ablage, { name });
  try {
    const spuren = [];
    for (const s of roh) {
      const datei = await spurUebernehmen(einst, s, ordner);
      const info = await medienInfo(einst, projektPfad(ordner, datei));
      spuren.push({ name: s.name, datei, dauer: info.dauer, video: info.video, ton: info.ton });
    }
    const hauptton = haupttonWaehlen(spuren);
    await zusatzKopieren(zusatz, ordner);
    const { spuren: abgeglichen, hinweise } = art === 'ordner'
      ? await spurenAbgleichen(einst, spuren, ordner)
      : { spuren: spuren.map((s) => ({ ...s, versatz: 0, abgleich: art === 'screenstudio' ? 'paket' : 'bezug' })), hinweise: [] };
    const format = formatVorschlag(abgeglichen, optionen.format);
    const projekt = {
      version: 1,
      name,
      erstellt: new Date().toISOString(),
      marke: optionen.marke ?? null,
      stil: optionen.stil ?? stilVorschlag(abgeglichen, format),
      format,
      sprache: optionen.sprache ?? einst.sprache,
      phase: 'angelegt',
      entwurf: null,
      quelle: { art, pfad: quelle },
      spuren: abgeglichen,
      hauptton,
      dauer: gesamtDauer(abgeglichen),
      zusatz: zusatz.map((z) => `quelle/${z.nach}`),
    };
    await schreibeProjekt(ordner, projekt);
    return {
      projekt: ordner,
      phase: projekt.phase,
      spuren: abgeglichen.map(({ name: n, versatz, dauer }) => ({ name: n, versatz, dauer })),
      hauptton,
      stil: projekt.stil,
      stilVorgeschlagen: !optionen.stil && Boolean(projekt.stil),
      hinweise,
    };
  } catch (fehler) {
    await rm(ordner, { recursive: true, force: true });
    throw fehler;
  }
}
