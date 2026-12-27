// Notiz-Knopf (Anmerkungstool aus dem Skill vorschau), wie im Video Studio.
// Lösch-Notizen landen in src/notizen-schnell.css und werden als /_notizen/schnell.css ausgeliefert.
import os from 'node:os';
import path from 'node:path';
import { access, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const existiert = (datei) => access(datei).then(() => true, () => false);

export const NOTIZ_ORDNER = path.join(os.homedir(), '.claude', 'skills', 'vorschau', 'lokal');

const KNOPF = '  <script src="/_notizen/feedback.js" defer data-vorschau-feedback data-slug="lokal" data-lokal="1" data-ohne-hochladen data-ziel="/_notizen/"></script>\n'
  + '  <link rel="stylesheet" href="/_notizen/schnell.css">\n';

export function knopfEinhaengen(html) {
  return html.includes('data-vorschau-feedback') ? html : html.replace('</head>', `${KNOPF}</head>`);
}

const koerper = (req) => new Promise((ok) => {
  const t = [];
  req.on('data', (d) => t.push(d));
  req.on('end', () => ok(Buffer.concat(t)));
});

export async function ladeNotizen({ ordner = NOTIZ_ORDNER, schnellDatei }) {
  if (!(await existiert(path.join(ordner, 'endpunkt.mjs')))) return null;
  const endpunkt = await import(pathToFileURL(path.join(ordner, 'endpunkt.mjs')).href);
  const skript = await import(pathToFileURL(path.join(ordner, 'skript.mjs')).href);

  async function bearbeite(req, res, url) {
    if (url.pathname.endsWith('/schnell.css')) {
      let css = '';
      try { css = await readFile(schnellDatei, 'utf8'); } catch { css = ''; }
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(css);
    }
    const kopf = {};
    for (const k of ['content-type', 'origin', 'cookie', 'accept']) if (req.headers[k]) kopf[k] = req.headers[k];
    const daten = ['GET', 'HEAD'].includes(req.method) ? undefined : await koerper(req);
    const request = new Request(url, { method: req.method, headers: kopf, body: daten });
    const antwort = url.pathname.endsWith('/feedback.js') ? await skript.GET()
      : req.method === 'POST' ? await endpunkt.POST({ request, url }) : await endpunkt.GET({ url, request });
    res.writeHead(antwort.status, Object.fromEntries(antwort.headers));
    res.end(Buffer.from(await antwort.arrayBuffer()));
  }
  return { bearbeite };
}
