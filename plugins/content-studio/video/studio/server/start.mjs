#!/usr/bin/env node
// Startet das Studio auf http://localhost:4490 (fest, kein Ausweichen). --dev: Vite mit HMR.
import path from 'node:path';
import http from 'node:http';
import { KUNDENFASSUNG, ladeEinstellungen } from '../../werkzeug/lib/einstellungen.mjs';
import { erstelleServer } from './server.mjs';
import { ladeNotizen } from './notizen.mjs';
import { pruefePort } from './port.mjs';
import { erstelleWeb, WEB_ORDNER } from './web.mjs';

const PORT = Number(process.env.VIDEO_STUDIO_PORT ?? 4490);
const dev = process.argv.includes('--dev');
const BELEGT = `Port ${PORT} ist belegt, aber nicht vom Video Studio. Kein Ausweichen auf einen anderen Port: das andere Programm beenden und neu starten.`;

// Vor dem Start prüfen, auf beiden Adressen von localhost (siehe port.mjs).
const belegung = await pruefePort(PORT);
if (belegung === 'studio') {
  console.log(`Studio läuft schon: http://localhost:${PORT}/`);
  process.exit(0);
}
if (belegung === 'fremd') {
  console.error(BELEGT);
  process.exit(1);
}

const einst = await ladeEinstellungen();
// Der Notiz-Knopf legt feedback/notizen.json und src/notizen-schnell.css relativ zum Arbeitsordner ab.
process.chdir(WEB_ORDNER);
const notizen = KUNDENFASSUNG ? null : await ladeNotizen({ schnellDatei: path.join(WEB_ORDNER, 'src', 'notizen-schnell.css') });
const server = await erstelleServer({
  ablage: einst.ablage,
  notizen,
  webFabrik: (s) => erstelleWeb({ modus: dev ? 'dev' : 'fertig', mitKnopf: Boolean(notizen), httpServer: s }),
});

server.on('error', (f) => {
  if (f.code !== 'EADDRINUSE') throw f;
  console.error(BELEGT);
  process.exit(1);
});

// Beide Adressen von „localhost“, nie nach außen. Chrome nimmt bei localhost ::1 und fiel nicht auf
// 127.0.0.1 zurück (18.11.2026: Link öffnete sich nicht). Der zweite Server reicht nur weiter, auch HMR.
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Video Studio: http://localhost:${PORT}/ (${dev ? 'Entwicklung mit Vite' : 'gebaute Oberfläche'}, Ablage ${einst.ablage}, ${notizen ? 'Notiz-Knopf an' : 'ohne Notiz-Knopf'})`);
});
const ipv6 = http.createServer((req, res) => server.emit('request', req, res));
ipv6.on('upgrade', (req, socket, kopf) => server.emit('upgrade', req, socket, kopf));
ipv6.on('error', (f) => console.error(`Ohne ::1 (${f.code}): localhost geht dann nur über 127.0.0.1.`));
ipv6.listen(PORT, '::1');
