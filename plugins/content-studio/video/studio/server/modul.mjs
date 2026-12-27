// Das Video Studio als Baustein der Hülle (Tools/Studio). Immer mit der gebauten Oberfläche; entwickelt wird auf 4490.
import path from 'node:path';
import { stat } from 'node:fs/promises';
import { ladeEinstellungen } from '../../werkzeug/lib/einstellungen.mjs';
import { listeMarken } from '../../werkzeug/lib/marke.mjs';
import { listeProjekte } from './api.mjs';
import { erstelleBearbeiter } from './server.mjs';
import { erstelleWeb } from './web.mjs';

const STAND = {
  gleich: ['bereit', 'bereit'], geaendert: ['geaendert', 'Marke wurde geändert, Video-Profil abgleichen'],
  fehlt: ['fehler', 'Markenquelle nicht gefunden'], unlesbar: ['fehler', 'Video-Profil nicht lesbar'],
};

// Dieselben Wörter wie in der Kopfzeile, wo die Phase aus projekt.json dort anders heißt.
const PHASE = { weitergegeben: 'Animation', pruefung: 'Animation', anordnen: 'Animation', rendern: 'Wird gerendert' };
const phaseText = (p) => PHASE[p] ?? (p ? p[0].toUpperCase() + p.slice(1) : '');

// Zuletzt bearbeitet: die jüngere von projekt.json und schnittliste.json.
async function bearbeitet(ordner) {
  const zeiten = await Promise.all(['projekt.json', 'schnittliste.json'].map((n) => stat(path.join(ordner, n)).then((s) => s.mtimeMs, () => 0)));
  return new Date(Math.max(...zeiten)).toISOString();
}

export async function erstelleModul({ basis = '', einhaengen = (h) => h, ablage = null }) {
  const ort = ablage ?? (await ladeEinstellungen()).ablage;
  const web = await erstelleWeb({ modus: 'fertig', einhaengen });
  const b = erstelleBearbeiter({ ablage: ort, web: () => web });
  return {
    bearbeite: b.bearbeite,
    schliessen: async () => b.schliessen(),
    async uebersicht() {
      const namen = new Map((await listeMarken()).map((m) => [m.marke, m.name]));
      const projekte = await Promise.all((await listeProjekte(ort)).map(async (p) => ({ ...p, datum: await bearbeitet(path.join(ort, p.id)) })));
      return projekte.sort((a, b) => b.datum.localeCompare(a.datum)).slice(0, 6).map((p) => ({
        art: 'video', name: p.name, marke: namen.get(p.marke) ?? p.marke ?? '', datum: p.datum, stand: phaseText(p.phase),
        link: `${basis}/#/projekt/${encodeURIComponent(p.id)}`,
      }));
    },
    marken: async () => (await listeMarken()).map((m) => { const [stand, text] = STAND[m.quelle] ?? STAND.unlesbar; return { kennung: m.marke, stand, text }; }),
  };
}
