// Musterseite einer Marke (Spezifikation E4: vorschau.html, alle Bausteine nebeneinander, im Studio angesehen).
import path from 'node:path';
import { STUDIO_ORDNER } from './einstellungen.mjs';

export const VORLAGEN_ORDNER = path.join(STUDIO_ORDNER, 'werkzeug', 'vorlagen', 'bausteine');
export const vorlagenOrdner = (format) => path.join(VORLAGEN_ORDNER, format === '9:16' ? '9x16' : '16x9');
export const VORLAGEN = vorlagenOrdner('16:9');

const ZEICHEN = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (z) => ZEICHEN[z]);

export function vorschauHtml(p) {
  const s = p.schriften ?? {};
  const schrift = (x, wo) => (x ? `${esc(x.familie)} ${esc(x.gewicht)}` : `Systemschrift (${wo} fehlt in der Quelle)`);
  const farben = Object.entries(p.farben ?? {}).map(([k, v]) => `<div class="farbe"><i style="background:${esc(v)}"></i>${esc(k)}<br><span class="leise">${esc(v)}</span></div>`).join('\n    ');
  const kachelnFuer = (format) => Object.entries(p.bausteine?.[format] ?? {}).map(([name, datei]) => `<figure class="kachel${format === '9:16' ? ' hoch' : ''}"><div class="buehne"><iframe src="${esc(datei)}?abspielen=1" loading="lazy" title="${esc(name)}"></iframe></div><figcaption><span>${esc(name)}</span><button type="button" class="weg" data-name="${esc(name)}" data-format="${esc(format)}" title="Baustein löschen">Löschen</button></figcaption></figure>`).join('\n    ');
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="UTF-8">
<title>${esc(p.name)} · Markenprofil</title>
<link rel="stylesheet" href="theme.css">
<style>
  body { margin: 0; padding: 32px; background: #0b0b0d; color: #e8e8ea; font: 14px/1.5 system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-family: var(--font-display); font-weight: var(--weight-display); font-size: 36px; }
  h2 { margin: 32px 0 12px; font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #d9a521; }
  .leise { color: #8b8b92; }
  .farben { display: flex; flex-wrap: wrap; gap: 12px; }
  .farbe { width: 112px; }
  .farbe i { display: block; height: 56px; margin-bottom: 6px; border-radius: 6px; border: 1px solid #26262b; }
  .display { font-family: var(--font-display); font-weight: var(--weight-display); font-size: 40px; margin: 0; }
  .body { font-family: var(--font-body); font-weight: var(--weight-body); font-size: 18px; margin: 8px 0 0; }
  .raster { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 20px; }
  .kachel { margin: 0; }
  .kachel figcaption { margin-top: 6px; color: #8b8b92; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .weg { font: inherit; font-size: 12px; padding: 3px 10px; border-radius: 6px; border: 1px solid #26262b; background: none; color: #8b8b92; cursor: pointer; }
  .weg:hover { color: #e2553f; border-color: #e2553f; }
  .ohne-studio .weg { display: none; }
  .buehne { position: relative; aspect-ratio: 16 / 9; overflow: hidden; border-radius: 6px; background: linear-gradient(135deg, #3a3f47, #1d2026 60%, #2c2f35); }
  .raster.hoch { grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); }
  .kachel.hoch .buehne { aspect-ratio: 9 / 16; }
  .buehne iframe { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; border: 0; transform-origin: 0 0; pointer-events: none; }
  .kachel.hoch .buehne iframe { width: 1080px; height: 1920px; }
</style>
</head>
<body>
  <h1>${esc(p.name)}</h1>
  <p class="leise">Markenprofil ${esc(p.marke)} · Quelle ${esc(p.quelle?.art)} ${esc(p.quelle?.version ?? '')} · Tempo ${esc(p.tempo?.beat)} s, ${esc(p.tempo?.kurve)} · Wirkung: ${esc((p.tempo?.wirkung ?? []).join(', '))}</p>
  <h2>Farben</h2>
  <div class="farben">
    ${farben}
  </div>
  <h2>Schriften</h2>
  <p class="display">Titel: ${schrift(s.display, 'Titelschrift')}</p>
  <p class="body">Text: ${schrift(s.body, 'Textschrift')}. Wenn die Schrift nicht stimmt, fehlt eine Schriftdatei in assets/fonts.</p>
  <h2>Bausteine 16:9</h2>
  <div class="raster">
    ${kachelnFuer('16:9')}
  </div>
  <h2>Bausteine 9:16</h2>
  <div class="raster hoch">
    ${kachelnFuer('9:16') || `<p class="leise">Noch keine. node werkzeug/cli.mjs marke vorschau ${esc(p.marke)} legt sie an.</p>`}
  </div>
<script>
  const passe = () => document.querySelectorAll('.buehne').forEach((b) => {
    const hoch = b.closest('.kachel').classList.contains('hoch');
    b.querySelector('iframe').style.transform = 'scale(' + b.clientWidth / (hoch ? 1080 : 1920) + ')';
  });
  addEventListener('resize', passe);
  passe();
</script>
<script>
  // Löschen geht nur im Studio: die Seite meldet den Wunsch nach oben, das Studio fragt nach und löscht.
  if (window.parent === window) document.body.classList.add('ohne-studio');
  document.addEventListener('click', (e) => {
    const k = e.target.closest('.weg');
    if (k) window.parent.postMessage({ art: 'baustein-loeschen', name: k.dataset.name, format: k.dataset.format }, '*');
  });
</script>
</body>
</html>
`;
}
