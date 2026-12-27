import { sprache, t } from './sprache.js';

const ORTE = [['/', t('Start')], ['/video/', t('Videos')], ['/content/', t('Beiträge')], ['/marken', t('Marken')]];

// Ohne Wahl ist der Schnittplatz dunkel, alles andere hell.
const modus = document.documentElement.dataset.modus ?? (location.pathname.startsWith('/video') ? 'dunkel' : 'hell');
const bild = (inhalt, breite = 20) => `<svg viewBox="0 0 ${breite} 14" width="20" height="14" aria-hidden="true">${inhalt}</svg>`;
const ZEICHEN = {
  de: bild('<path fill="#000" d="M0 0h20v5H0z"/><path fill="#d00" d="M0 4.67h20v4.67H0z"/><path fill="#ffce00" d="M0 9.33h20V14H0z"/>'),
  en: bild('<path fill="#012169" d="M0 0h20v14H0z"/><path stroke="#fff" stroke-width="2.8" d="M0 0l20 14M20 0L0 14"/><path stroke="#c8102e" stroke-width="1.1" d="M0 0l20 14M20 0L0 14"/><path stroke="#fff" stroke-width="4.6" d="M10 0v14M0 7h20"/><path stroke="#c8102e" stroke-width="2.6" d="M10 0v14M0 7h20"/>'),
  hell: bild('<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="10" cy="7" r="2.6"/><path d="M10 .9v1.2M10 11.9v1.2M3.9 7h1.2M14.9 7h1.2M5.7 2.7l.8.8M13.5 10.5l.8.8M5.7 11.3l.8-.8M13.5 3.5l.8-.8"/></g>'),
  dunkel: bild('<path fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" d="M15.2 8.6A5.6 5.6 0 0 1 8.4 1.5a5.7 5.7 0 1 0 6.8 7.1z"/>'),
};

function schalter(zeichen, name, wahl) {
  const knopf = Object.assign(document.createElement('button'), { type: 'button', innerHTML: `${ZEICHEN[zeichen]}<span>${name}</span>` });
  if (wahl.sprache) knopf.lang = wahl.sprache;
  knopf.onclick = async () => {
    const a = await fetch('/api/oberflaeche', { method: 'POST', body: JSON.stringify(wahl) }).catch(() => null);
    if (a?.ok) location.reload(); else knopf.lastChild.textContent = t('Umschalten ging nicht');
  };
  return knopf;
}

customElements.define('studio-wahl', class extends HTMLElement {
  connectedCallback() {
    if (this.shadowRoot) return;
    const hier = ORTE.findLast(([o]) => (o === '/' ? location.pathname === '/' : location.pathname.startsWith(o))) ?? ORTE[0];
    const wurzel = this.attachShadow({ mode: 'open' });
    const [karte, linie, text, leise, hoch] = modus === 'dunkel' ? ['#17171a', '#2c2c32', '#e8e8ea', '#a6a6ad', '#26262b'] : ['#fff', '#e4e4e2', '#161616', '#5f5f66', '#f6f6f5'];
    wurzel.innerHTML = `<style>
      details { position: relative; margin-left: -12px; font-size: 14.5px; }
      summary { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; list-style: none; padding: 7px 10px 7px 12px; border-radius: 100px; color: ${text}; font-size: 19.5px; font-weight: 700; line-height: 1.45; letter-spacing: -.01em; white-space: nowrap; }
      summary:hover, details[open] > summary { background: ${hoch}; }
      .strich { flex: none; width: 22px; height: 5px; border-radius: 100px; background: linear-gradient(81deg, #a578ff 0%, #ff4037 36%, #ffcc1b 100%); }
      summary svg { width: 14px; height: 14px; transition: transform .15s; } details[open] summary svg { transform: rotate(180deg); }
      summary::-webkit-details-marker { display: none; }
      nav { position: absolute; z-index: 50; top: calc(100% + 10px); left: 0; min-width: 210px; padding: 10px; background: ${karte}; border: 1px solid ${linie}; border-radius: 20px; box-shadow: 0 14px 36px rgb(0 0 0 / ${modus === 'dunkel' ? .45 : .12}); }
      a, button { display: block; box-sizing: border-box; padding: 9px 12px; border-radius: 12px; font-weight: 500; color: ${text}; text-decoration: none; }
      button { display: flex; align-items: center; gap: 10px; width: 100%; font: inherit; font-weight: 500; text-align: left; white-space: nowrap; background: none; border: 0; cursor: pointer; color: ${leise}; }
      hr { margin: 8px 12px; border: 0; border-top: 1px solid ${linie}; }
      svg { flex: none; border-radius: 2px; }
      a:hover, button:hover, a[aria-current] { background: ${hoch}; } a[aria-current] { font-weight: 650; }
      :focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
    </style><details><summary><span></span><i class="strich"></i><svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5l4 4 4-4"/></svg></summary><nav></nav></details>`;
    const details = wurzel.querySelector('details');
    wurzel.querySelector('summary span').textContent = hier[1];
    wurzel.querySelector('nav').setAttribute('aria-label', t('Bereiche'));
    for (const [ort, name] of ORTE) {
      const a = Object.assign(document.createElement('a'), { href: ort, textContent: name });
      if (ort === hier[0]) {
        a.setAttribute('aria-current', 'page');
        // Im selben Bereich ändert sich nur der Teil hinter #, dann lädt die Seite nicht neu.
        a.addEventListener('click', (e) => { details.open = false; if (location.hash) { e.preventDefault(); location.hash = '#/'; } });
      }
      wurzel.querySelector('nav').append(a);
    }
    const anderer = modus === 'hell' ? 'dunkel' : 'hell';
    const andere = sprache === 'en' ? 'de' : 'en';
    wurzel.querySelector('nav').append(document.createElement('hr'),
      schalter(anderer, anderer === 'hell' ? 'Light Mode' : 'Dark Mode', { modus: anderer }),
      schalter(andere, andere === 'de' ? 'Deutsch' : 'English', { sprache: andere }));
    this.zu = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !e.composedPath().includes(this)) details.open = false; };
    document.addEventListener('click', this.zu);
    document.addEventListener('keydown', this.zu);
  }
  disconnectedCallback() { document.removeEventListener('click', this.zu); document.removeEventListener('keydown', this.zu); }
});
