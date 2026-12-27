import { leseEreignisse } from './ereignisse.mjs';
import { aendereSitzung, leseSitzung } from './sitzung.mjs';

// Gibt erst alle offenen Ereignisse aus, dann jedes neue. Als verarbeitet gilt ein Ereignis erst nach
// `antworten --zu <nr>`: Bricht die Sitzung ab, kommt es beim nächsten Lauschen wieder (Review Focus 2).
export async function lausche({ ordner, ausgabe, signal, pulsMs = 15000, pruefMs = 500 }) {
  const { verarbeitet } = await leseSitzung(ordner);
  let zuletzt = verarbeitet ?? 0;
  const offen = (await leseEreignisse(ordner)).filter((e) => e.nr > zuletzt);
  ausgabe({ ok: true, lauschen: ordner, offen: offen.length });
  for (const e of offen) { ausgabe(e); zuletzt = e.nr; }
  await aendereSitzung(ordner, { lebenszeichen: new Date().toISOString(), status: 'wartet', was: null });

  return new Promise((fertig) => {
    let pruefeGerade = false;
    const pruefen = setInterval(async () => {
      if (pruefeGerade) return;
      pruefeGerade = true;
      try {
        for (const e of (await leseEreignisse(ordner)).filter((x) => x.nr > zuletzt)) { ausgabe(e); zuletzt = e.nr; }
      } finally {
        pruefeGerade = false;
      }
    }, pruefMs);
    const puls = setInterval(() => { aendereSitzung(ordner, { lebenszeichen: new Date().toISOString() }).catch(() => {}); }, pulsMs);
    const ende = () => { clearInterval(pruefen); clearInterval(puls); fertig({ beendet: true }); };
    if (signal.aborted) ende();
    else signal.addEventListener('abort', ende, { once: true });
  });
}
