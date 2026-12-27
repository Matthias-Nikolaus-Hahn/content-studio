// Startet das Content Studio auf dem festen Port 4510. Ist der Port belegt, wird nicht ausgewichen.
import http from 'node:http';
import path from 'node:path';
import { WURZEL } from '../../werkzeug/dateien.mjs';
import { liesEinstellungen } from '../../werkzeug/einstellungen.mjs';
import { erstelleServer } from './server.mjs';
import { ladeNotizen } from './notizen.mjs';
import { schliesseBrowser } from '../../werkzeug/ausgabe.mjs';

// Der Notiz-Knopf legt feedback/notizen.json und src/notizen-schnell.css relativ zum Arbeitsordner ab.
process.chdir(WURZEL);
const { port: PORT } = liesEinstellungen();

const notizen = await ladeNotizen({ schnellDatei: path.join(WURZEL, 'src', 'notizen-schnell.css') });
const server = await erstelleServer({ notizen });

server.on('error', async (f) => {
  if (f.code !== 'EADDRINUSE') throw f;
  let studio = false;
  try { studio = (await (await fetch(`http://localhost:${PORT}/api/lebenszeichen`)).json()).studio === 'content-studio'; } catch { /* fremd */ }
  console.error(studio
    ? `Das Content Studio läuft schon: http://localhost:${PORT}/`
    : `Port ${PORT} ist von einem anderen Programm belegt. Das Content Studio weicht nicht auf einen anderen Port aus.`);
  process.exit(studio ? 0 : 1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Content Studio: http://localhost:${PORT}/ (${notizen ? 'Notiz-Knopf an' : 'ohne Notiz-Knopf: Skill vorschau fehlt'})`);
});
// Browser nehmen für localhost oft ::1. Der zweite Server reicht nur weiter.
const ipv6 = http.createServer((req, res) => server.emit('request', req, res));
ipv6.on('error', (f) => console.error(`Ohne ::1 (${f.code}): localhost geht dann nur über 127.0.0.1.`));
ipv6.listen(PORT, '::1');

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => { await schliesseBrowser(); server.close(); ipv6.close(); process.exit(0); });
}
