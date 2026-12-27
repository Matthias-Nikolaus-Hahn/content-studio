import net from 'node:net';

// „localhost“ kann auf 127.0.0.1 und auf ::1 zeigen. Ein Programm, das nur eine der beiden Adressen
// belegt, würde sonst still neben dem Studio laufen (gefunden am 18.11.2026 mit der HyperFrames-Vorschau).
const ADRESSEN = ['127.0.0.1', '::1'];

function verbindet(host, port) {
  return new Promise((ok) => {
    const s = net.connect({ host, port });
    const ende = (ja) => { s.destroy(); ok(ja); };
    s.once('connect', () => ende(true));
    s.once('error', () => ende(false));
    s.setTimeout(1000, () => ende(false));
  });
}

async function istStudio(host, port) {
  const adresse = host.includes(':') ? `[${host}]` : host;
  try {
    const antwort = await fetch(`http://${adresse}:${port}/api/lebenszeichen`, { signal: AbortSignal.timeout(1500) });
    return (await antwort.json()).studio === 'video-studio';
  } catch {
    return false;
  }
}

// 'frei' | 'studio' (das Studio läuft schon) | 'fremd' (etwas anderes belegt den Port)
export async function pruefePort(port) {
  let studio = false;
  for (const host of ADRESSEN) {
    if (!(await verbindet(host, port))) continue;
    if (!(await istStudio(host, port))) return 'fremd';
    studio = true;
  }
  return studio ? 'studio' : 'frei';
}
