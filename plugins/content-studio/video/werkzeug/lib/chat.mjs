import path from 'node:path';
import { WerkzeugFehler } from './ausgabe.mjs';
import { leseJson, schreibeJson } from './dateien.mjs';
import { nacheinander } from './nacheinander.mjs';

export const CHAT_DATEI = 'chat.json';
export const VON = ['nutzer', 'claude', 'studio'];

export async function leseChat(ordner) {
  try {
    const liste = await leseJson(path.join(ordner, CHAT_DATEI));
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

export function schreibeChatNachricht(ordner, { von, text, ereignis = null }) {
  return nacheinander(`${path.resolve(ordner)}|chat`, async () => {
    if (!VON.includes(von)) throw new WerkzeugFehler(`Unbekannter Absender: ${von}`, { code: 2 });
    if (!String(text ?? '').trim()) throw new WerkzeugFehler('Leere Nachricht', { code: 2, hinweis: 'Text mit --text "…" oder --datei <datei> angeben' });
    const liste = await leseChat(ordner);
    const nachricht = {
      nr: liste.reduce((m, n) => Math.max(m, n.nr ?? 0), 0) + 1,
      zeit: new Date().toISOString(),
      von,
      text: String(text),
      ereignis,
    };
    liste.push(nachricht);
    await schreibeJson(path.join(ordner, CHAT_DATEI), liste);
    return nachricht;
  });
}
