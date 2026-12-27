// Das Content Studio als Baustein der Hülle (Tools/Studio).
import { listeMarken, ladeMarke, markenOrdner } from '../../werkzeug/marke.mjs';
import { listeStuecke } from '../../werkzeug/stueck.mjs';
import { schliesseBrowser } from '../../werkzeug/ausgabe.mjs';
import { erstelleBearbeiter } from './server.mjs';

export async function erstelleModul({ basis = '', adresse, einhaengen = null }) {
  const bearbeite = await erstelleBearbeiter({ basis, adresse, einhaengen });
  return {
    bearbeite,
    async uebersicht() {
      const alle = [];
      for (const m of await listeMarken(await markenOrdner())) {
        for (const s of await listeStuecke(m.kennung)) {
          alle.push({ art: 'content', name: s.name, marke: m.name, datum: s.geaendert, stand: s.seiten ? `Karussell, ${s.seiten.length} Seiten` : '', link: `${basis}/#/stueck/${m.kennung}/${s.id}` });
        }
      }
      return alle.sort((a, b) => String(b.datum).localeCompare(String(a.datum))).slice(0, 6);
    },
    async marken() {
      const liste = [];
      for (const { kennung } of await listeMarken(await markenOrdner())) {
        try { await ladeMarke(kennung); liste.push({ kennung, stand: 'bereit', text: 'bereit' }); }
        catch (f) { liste.push({ kennung, stand: 'fehler', text: f.message }); }
      }
      return liste;
    },
    schliessen: schliesseBrowser,
  };
}
