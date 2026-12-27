import http from 'node:http';
import { markenOrdner } from '../../werkzeug/lib/marke.mjs';
import { stileOrdner } from '../../werkzeug/lib/videostil.mjs';
import { bearbeiteApi, sendeJson } from './api.mjs';
import { erstelleBeobachter } from './beobachter.mjs';

export function erstelleBearbeiter({ ablage, marken = markenOrdner(), stile = stileOrdner(), notizen = null, board = null, web = () => null }) {
  const beobachter = erstelleBeobachter();
  async function bearbeite(req, res, url) {
    try {
      if (url.pathname.startsWith('/api/')) return await bearbeiteApi(req, res, url, { ablage, beobachter, marken, stile, board });
      if (notizen && url.pathname.startsWith('/_notizen')) return await notizen.bearbeite(req, res, url);
      if (web()) return await web()(req, res, url);
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Keine Oberfläche');
    } catch (f) {
      if (!res.headersSent) sendeJson(res, 500, { ok: false, fehler: f.message });
      else res.end();
    }
  }
  return { bearbeite, schliessen: () => { beobachter.schliessen(); web()?.schliessen?.(); } };
}

export async function erstelleServer({ webFabrik = null, ...optionen }) {
  let web = null;
  const b = erstelleBearbeiter({ ...optionen, web: () => web });
  const server = http.createServer((req, res) => b.bearbeite(req, res, new URL(req.url, 'http://localhost')));
  server.on('close', b.schliessen);
  if (webFabrik) web = await webFabrik(server);
  return server;
}
