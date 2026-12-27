// Liest die Marken aus den gemeinsamen Ordnern. Nur ansehen, nie schreiben.
import path from 'node:path';
import { readdir, readFile } from 'node:fs/promises';

export const KENNUNG = /^[a-z0-9][a-z0-9-]*$/;
const FEHLT = { video: 'Video-Profil fehlt', content: 'Marke hier nicht gefunden' };

export async function findeMarken(ordner) {
  const gefunden = new Map();
  for (const o of ordner) {
    const eintraege = await readdir(o, { withFileTypes: true }).catch(() => []);
    for (const e of eintraege) {
      if (!KENNUNG.test(e.name) || gefunden.has(e.name)) continue;
      const text = await readFile(path.join(o, e.name, 'marke.json'), 'utf8').catch(() => null);
      if (text !== null) gefunden.set(e.name, { ort: path.join(o, e.name), text });
    }
  }
  return gefunden;
}

export async function listeMarken({ ordner, module }) {
  const stand = {};
  for (const [b, m] of Object.entries(module)) {
    if (m.stand === 'bereit') stand[b] = new Map((await m.modul.marken().catch(() => [])).map((x) => [x.kennung, { stand: x.stand, text: x.text }]));
  }
  const liste = [];
  for (const [kennung, { text }] of await findeMarken(ordner)) {
    const eintrag = { kennung, name: kennung, farben: [], schriften: [], logo: null, stand: {} };
    for (const b of Object.keys(stand)) eintrag.stand[b] = stand[b].get(kennung) ?? { stand: 'fehlt', text: FEHLT[b] };
    try {
      const d = JSON.parse(text);
      const g = d.gestaltung ?? {};
      eintrag.name = String(d.meta?.kurzname ?? d.meta?.kunde ?? kennung);
      eintrag.farben = (g.farben ?? []).map((f) => ({ name: f.name ?? f.rolle, hex: f.hex }));
      eintrag.schriften = [...new Set([g.schrift?.titel?.familie, g.schrift?.text?.familie].filter(Boolean))];
      const logo = g.marke?.logoDunkel ?? g.marke?.logoHell;
      eintrag.logo = logo ? `/marke/${kennung}/${logo}` : null;
    } catch (f) { eintrag.hinweis = `marke.json nicht lesbar: ${f.message}`; }
    liste.push(eintrag);
  }
  return liste.sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
