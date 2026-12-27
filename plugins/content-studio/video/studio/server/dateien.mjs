import path from 'node:path';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';

const TYPEN = {
  '.mp4': 'video/mp4', '.m4a': 'audio/mp4', '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.aac': 'audio/aac', '.flac': 'audio/flac',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2',
};

export const typVon = (datei) => TYPEN[path.extname(datei).toLowerCase()] ?? 'application/octet-stream';

// Setzt bereits dekodierte URL-Teile zusammen. Teile mit / oder \ oder . und .. werden abgelehnt.
export function sicherVerbinden(basis, teile) {
  if (!teile.length || teile.some((t) => !t || t === '.' || t === '..' || /[\\/\0]/.test(t))) return null;
  const ziel = path.join(basis, ...teile);
  const rel = path.relative(basis, ziel);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? ziel : null;
}

// „bytes=a-b“, „bytes=a-“, „bytes=-n“. Mehrere Bereiche braucht <video> nicht.
export function bereich(kopf, groesse) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(kopf ?? '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start;
  let ende;
  if (m[1] === '') {
    start = Math.max(0, groesse - Number(m[2]));
    ende = groesse - 1;
  } else {
    start = Number(m[1]);
    ende = m[2] === '' ? groesse - 1 : Math.min(Number(m[2]), groesse - 1);
  }
  if (start > ende || start >= groesse) return { ungueltig: true };
  return { start, ende };
}

export async function sendeDatei(req, res, basis, teile) {
  const datei = sicherVerbinden(basis, teile);
  let info = null;
  if (datei) {
    try { info = await stat(datei); } catch { info = null; }
  }
  if (!info?.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Nicht gefunden');
  }
  const kopf = { 'Content-Type': typVon(datei), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  const b = bereich(req.headers.range, info.size);
  if (b?.ungueltig) {
    res.writeHead(416, { 'Content-Range': `bytes */${info.size}` });
    return res.end();
  }
  if (b) {
    res.writeHead(206, { ...kopf, 'Content-Range': `bytes ${b.start}-${b.ende}/${info.size}`, 'Content-Length': b.ende - b.start + 1 });
    if (req.method === 'HEAD') return res.end();
    return createReadStream(datei, { start: b.start, end: b.ende }).pipe(res);
  }
  res.writeHead(200, { ...kopf, 'Content-Length': info.size });
  if (req.method === 'HEAD') return res.end();
  createReadStream(datei).pipe(res);
}
