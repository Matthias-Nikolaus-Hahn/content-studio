import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { STUDIO_ORDNER } from '../../werkzeug/lib/einstellungen.mjs';
import { mitOberflaeche } from '../../werkzeug/lib/sprache.mjs';
import { sendeDatei } from './dateien.mjs';
import { knopfEinhaengen } from './notizen.mjs';

export const WEB_ORDNER = path.join(STUDIO_ORDNER, 'studio', 'web');

const html = (res, status, text) => {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
};

// dev: Vite als Middleware am selben http-Server (HMR über denselben Port 4490).
// fertig: gebaute Dateien aus dist (npm run studio:bauen).
export async function erstelleWeb({ modus, mitKnopf, httpServer, ordner = WEB_ORDNER, einhaengen = mitKnopf ? knopfEinhaengen : (h) => h }) {
  const istStart = (url) => url.pathname === '/' || url.pathname === '/index.html';

  if (modus === 'dev') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      configFile: path.join(ordner, 'vite.config.js'),
      appType: 'custom',
      server: { middlewareMode: true, hmr: { server: httpServer } },
    });
    const web = async (req, res, url) => {
      if (istStart(url)) {
        const roh = await readFile(path.join(ordner, 'index.html'), 'utf8');
        return html(res, 200, einhaengen(await mitOberflaeche(await vite.transformIndexHtml(url.pathname, roh))));
      }
      vite.middlewares(req, res, () => {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Nicht gefunden');
      });
    };
    web.schliessen = () => vite.close();
    return web;
  }

  const dist = path.join(ordner, 'dist');
  return async (req, res, url) => {
    if (istStart(url)) {
      let text;
      try { text = await readFile(path.join(dist, 'index.html'), 'utf8'); } catch {
        return html(res, 503, '<p>Oberfläche nicht gebaut. Zuerst <code>npm run studio:bauen</code>, oder mit <code>npm run studio:dev</code> starten.</p>');
      }
      return html(res, 200, einhaengen(await mitOberflaeche(text)));
    }
    return sendeDatei(req, res, dist, url.pathname.split('/').filter(Boolean).map(decodeURIComponent));
  };
}
