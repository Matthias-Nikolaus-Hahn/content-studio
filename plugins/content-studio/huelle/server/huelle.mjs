// Nimmt Anfragen an und gibt sie an den Bereich weiter: /video/… und /content/…, alles andere sind Seiten der Hülle.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const BEREICHE = ['video', 'content'];
const LOKAL = new Set(['localhost', '127.0.0.1', '[::1]']);
const ausOrdner = (ordner) => import(pathToFileURL(path.join(ordner, 'studio', 'server', 'modul.mjs')).href);

export async function ladeModule({ einst, adresse = () => '', einhaengen, lade = ausOrdner }) {
  const module = {};
  for (const b of BEREICHE) {
    if (!einst.bereiche[b]) { module[b] = { stand: 'aus' }; continue; }
    try {
      const { erstelleModul } = await lade(einst.ordner[b]);
      module[b] = { stand: 'bereit', modul: await erstelleModul({ basis: `/${b}`, adresse: () => `${adresse()}/${b}`, einhaengen }) };
    } catch (f) {
      console.error(`Bereich ${b} startet nicht:`, f);
      module[b] = { stand: 'gestoert', meldung: f.message };
    }
  }
  return module;
}

const text = (res, status, inhalt) => { res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(inhalt); };

// Nur Aufrufe an localhost, und Änderungen nur von Seiten der Hülle selbst.
function erlaubt(req) {
  const host = req.headers.host ?? '';
  if (!LOKAL.has(host.replace(/:\d+$/, ''))) return false;
  if (['GET', 'HEAD'].includes(req.method) || !req.headers.origin) return true;
  return req.headers.origin === `http://${host}`;
}

export function erstelleBearbeiter({ module, seiten, notizen = null }) {
  return async (req, res) => {
    try {
      if (!erlaubt(req)) return text(res, 403, 'Nicht erlaubt');
      const url = new URL(req.url, 'http://localhost');
      if (notizen && url.pathname.startsWith('/_notizen')) return await notizen.bearbeite(req, res, url);
      const b = BEREICHE.find((x) => url.pathname === `/${x}` || url.pathname.startsWith(`/${x}/`));
      if (!b) return await seiten(req, res, url);
      if (url.pathname === `/${b}`) { res.writeHead(302, { Location: `/${b}/${url.search}` }); return res.end(); }
      if (module[b].stand !== 'bereit') return text(res, 503, module[b].meldung ?? 'Dieser Bereich ist nicht eingerichtet.');
      url.pathname = url.pathname.slice(b.length + 1);
      return await module[b].modul.bearbeite(req, res, url);
    } catch (f) {
      console.error(f);
      if (!res.headersSent) text(res, 500, f.message); else res.end();
    }
  };
}
