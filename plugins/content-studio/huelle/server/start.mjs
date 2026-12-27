#!/usr/bin/env node
// Startet die Hülle auf http://localhost:4560 (fest, kein Ausweichen).
import http from 'node:http';
import path from 'node:path';
import { WURZEL, ladeEinstellungen, merkeHuelle } from './einstellungen.mjs';
import { erstelleBearbeiter, ladeModule } from './huelle.mjs';
import { erstelleSeiten, navigationEinhaengen } from './seiten.mjs';
import { knopfEinhaengen, ladeNotizen } from './notizen.mjs';

const einst = await ladeEinstellungen();
const adresse = `http://127.0.0.1:${einst.port}`;
// Der Notiz-Knopf legt feedback/ und src/notizen-schnell.css im Arbeitsordner ab.
process.chdir(WURZEL);
const notizen = await ladeNotizen({ schnellDatei: path.join(WURZEL, 'src', 'notizen-schnell.css') });
const einhaengen = (html) => navigationEinhaengen(notizen ? knopfEinhaengen(html) : html);

let bearbeite = (req, res) => { res.writeHead(503); res.end('Startet noch'); };
const server = http.createServer((req, res) => bearbeite(req, res));
server.on('error', async (f) => {
  if (f.code !== 'EADDRINUSE') throw f;
  const laeuft = await fetch(`${adresse}/api/lebenszeichen`).then((a) => a.json()).then((d) => d.studio === 'huelle').catch(() => false);
  console.error(laeuft ? `Das Studio läuft schon: http://localhost:${einst.port}/` : `Port ${einst.port} ist von einem anderen Programm belegt. Kein Ausweichen auf einen anderen Port.`);
  process.exit(laeuft ? 0 : 1);
});
server.listen(einst.port, '127.0.0.1', async () => {
  const module = await ladeModule({ einst, adresse: () => adresse, einhaengen });
  bearbeite = erstelleBearbeiter({ module, notizen, seiten: erstelleSeiten({ module, einst, einhaengen }) });
  await merkeHuelle();
  console.log(`Studio: http://localhost:${einst.port}/ (Video ${module.video.stand}, Content ${module.content.stand})`);
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => { await Promise.all(Object.values(module).map((m) => m.modul?.schliessen())); process.exit(0); });
  }
});
const ipv6 = http.createServer((req, res) => server.emit('request', req, res));
ipv6.on('error', (f) => console.error(`Ohne ::1 (${f.code}): localhost geht dann nur über 127.0.0.1.`));
ipv6.listen(einst.port, '::1');
