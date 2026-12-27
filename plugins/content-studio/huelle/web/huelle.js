import { ORT, meldung, t } from './sprache.js';

const ansicht = document.getElementById('huelle');
const h = (tag, eig = {}, ...kinder) => {
  const el = Object.assign(document.createElement(tag), eig);
  el.append(...kinder.flat().filter((k) => k != null && k !== false));
  return el;
};
const datum = (iso) => (iso ? new Date(iso).toLocaleDateString(ORT) : '');
const BEREICH = {
  video: { name: t('Videos'), alle: t('Alle Videos'), link: '/video/#/', satz: t('Richte im Studio den Bereich Video ein.') },
  content: { name: t('Beiträge'), alle: t('Alle Beiträge'), link: '/content/#/', satz: t('Richte im Studio den Bereich Beiträge ein.') },
};

function kopierKnopf(name, text) {
  const knopf = h('button', { type: 'button', className: 'knopf' }, name);
  knopf.onclick = async () => {
    try { await navigator.clipboard.writeText(text); knopf.textContent = t('Kopiert'); } catch { knopf.textContent = t('Bitte von Hand kopieren'); }
  };
  return knopf;
}
function neuesVideo() {
  const knopf = kopierKnopf(t('Befehl kopieren'), '/content-studio:videoschnitt');
  return h('div', { className: 'karte' }, h('h2', {}, t('Neues Video')), h('p', { className: 'leise' }, t('Ein Video beginnt in Claude. Gib dort ein:'), ' ', h('code', {}, '/content-studio:videoschnitt')), knopf);
}
const neuerBeitrag = () => h('div', { className: 'karte' }, h('h2', {}, t('Neuer Beitrag')), h('p', { className: 'leise' }, t('Vorlage aussuchen und ausfüllen.')), h('a', { className: 'knopf', href: '/content/#/vorlagen' }, t('Vorlagen ansehen')));
const ruhig = (b, m) => h('div', { className: 'karte' }, h('h2', {}, BEREICH[b].name),
  h('p', { className: 'leise' }, m.stand === 'gestoert' ? t('Dieser Bereich startet gerade nicht: {grund}', { grund: m.meldung }) : t('Noch nicht eingerichtet. Sag Claude: „{satz}“', { satz: BEREICH[b].satz })));

const MARKE_BEFEHL = t('/content-studio:marke Ich möchte eine neue Marke einrichten.');
const markenHilfe = () => h('section', { className: 'karte hilfe' },
  h('h2', {}, t('So kommt deine Marke ins Studio')),
  h('ol', {},
    h('li', {}, h('strong', {}, t('Material bereitlegen.')), ' ', t('Logo als SVG oder PNG, am besten in einer hellen und einer dunklen Fassung. Dazu deine Farben und die Schriftdateien, für die du eine Lizenz hast. Die Adresse deiner Website hilft auch.')),
    h('li', {}, h('strong', {}, t('Claude Bescheid geben.')), ' ', t('Öffne eine Sitzung in Claude Code und füge diesen Satz ein:'), ' ', h('code', {}, MARKE_BEFEHL)),
    h('li', {}, h('strong', {}, t('Dateien mitgeben.')), ' ', t('Zieh Logo und Schriften in den Chat oder nenne den Ordner, in dem sie liegen.')),
    h('li', {}, h('strong', {}, t('Vorschlag prüfen.')), ' ', t('Claude zeigt dir Farben, Schriften und Logo. Passt alles, sag Ja. Erst dann wird die Marke angelegt.')),
    h('li', {}, h('strong', {}, t('Seite neu laden.')), ' ', t('Deine Marke steht dann hier. Auf der Karte siehst du, ob sie für Videos und Beiträge bereit ist.'))),
  kopierKnopf(t('Satz kopieren'), MARKE_BEFEHL),
  h('p', { className: 'leise' }, t('Zum Ändern sagst du Claude, was anders werden soll, zum Beispiel: „Tausch bei meiner Marke das Logo aus.“')));

const zeile = (e) => h('a', { className: 'zeile', href: e.link },
  h('strong', {}, e.name), h('span', { className: 'leise' }, [e.marke, meldung(e.stand), datum(e.datum)].filter(Boolean).join(' · ')));

// Videos und Beiträge nebeneinander, damit viele Beiträge die Videos nicht nach unten schieben.
const spalte = (b, eintraege) => h('div', {},
  h('div', { className: 'spaltenkopf' }, h('h3', {}, h('a', { href: BEREICH[b].link }, BEREICH[b].name)), h('a', { className: 'knopf', href: BEREICH[b].link }, BEREICH[b].alle)),
  eintraege.length ? h('div', { className: 'liste' }, eintraege.map(zeile)) : h('p', { className: 'leise' }, t('Noch nichts da.')));

const markenKarte = (m) => h('div', { className: 'karte' },
  h('h2', {}, m.name),
  m.hinweis ? h('p', { className: 'fehler' }, meldung(m.hinweis)) : h('div', { className: 'farben' }, m.farben.map((f) => { const p = h('span', { title: `${f.name} ${f.hex}` }); p.style.background = f.hex; return p; })),
  m.schriften.length > 0 && h('p', { className: 'leise' }, m.schriften.join(', ')),
  h('div', {}, Object.entries(m.stand).map(([b, s]) => h('p', { className: s.stand === 'bereit' ? 'leise' : 'fehler' }, `${BEREICH[b].name}: ${meldung(s.text)}`))),
  d.kunde && m.stand.video?.text === 'Video-Profil fehlt' && h('p', { className: 'leise' }, t('Sag Claude: „Richte das Video-Profil für {marke} ein.“', { marke: m.name })),
  m.logo && h('img', { className: 'logo', src: m.logo, alt: '' }),
  !d.kunde && packKnopf(m));

function packKnopf(m) {
  const info = h('p', { className: 'leise', role: 'status' });
  const knopf = h('button', { type: 'button', className: 'knopf' }, t('Für Kunden verpacken'));
  knopf.onclick = async () => {
    knopf.disabled = true;
    try {
      const a = await fetch(`/api/marken/${m.kennung}/paket`, { method: 'POST' });
      const e = await a.json();
      info.textContent = a.ok
        ? [t('Liegt in deinen Downloads: {datei}.', { datei: e.datei.split(/[\\/]/).pop() }), e.schriften.length && t('Es sind Schriftdateien dabei. Schick sie nur mit, wenn deine Lizenz das erlaubt.'), ...e.hinweise.map(meldung)].filter(Boolean).join(' ')
        : meldung(e.fehler);
    } catch (f) { info.textContent = f.message; }
    knopf.disabled = false;
  };
  return h('div', { className: 'paket' }, knopf, info);
}

function paketEinspielen() {
  const info = h('p', { className: 'fehler', role: 'status' });
  const wahl = h('input', { type: 'file', accept: '.zip,application/zip', hidden: true });
  const knopf = h('button', { type: 'button', className: 'knopf', onclick: () => wahl.click() }, t('Datei auswählen'));
  const schicke = async (datei, ersetzen) => {
    knopf.disabled = true;
    try {
      const a = await fetch(`/api/marken/paket${ersetzen ? '?ersetzen=1' : ''}`, { method: 'POST', body: datei });
      if (a.ok) { location.reload(); return; }
      const e = await a.json();
      if (e.art === 'vorhanden' && !ersetzen) {
        if (confirm(t('Diese Marke gibt es schon. Durch die neue Fassung ersetzen? Die alte wird gesichert.'))) return await schicke(datei, true);
      } else info.textContent = meldung(e.fehler);
    } catch (f) { info.textContent = f.message; } finally { knopf.disabled = false; }
  };
  wahl.onchange = () => { if (wahl.files[0]) schicke(wahl.files[0], false); wahl.value = ''; };
  return h('section', { className: 'karte hilfe' }, h('h2', {}, t('Markenpaket einspielen')),
    h('p', { className: 'leise' }, t('Hast du eine Marke als ZIP-Datei bekommen, wähl sie hier aus. Hat dein Browser sie schon entpackt, sag Claude: „Spiel das Markenpaket aus meinen Downloads ein.“')), knopf, wahl, info);
}

const d = await fetch('/api/uebersicht').then((a) => { if (!a.ok) throw new Error(`Status ${a.status}`); return a.json(); }).catch((f) => {
  ansicht.replaceChildren(h('p', { className: 'fehler' }, t('Die Übersicht lässt sich nicht laden: {grund}', { grund: f.message })));
  throw f;
});
if (location.pathname === '/marken') {
  ansicht.replaceChildren(h('h1', {}, t('Marken')), h('p', { className: 'leise' }, t('Marken legst du mit Claude an und änderst sie dort.')),
    ...(d.marken.length ? [] : [h('p', { className: 'leise' }, t('Noch keine Marke da.'))]),
    h('div', { className: 'raster' }, d.marken.map(markenKarte)),
    ...(d.kunde ? [paketEinspielen()] : []), markenHilfe());
} else {
  const neu = { video: neuesVideo, content: neuerBeitrag };
  ansicht.replaceChildren(
    h('h1', {}, t('Zuletzt bearbeitet')),
    h('div', { className: 'zwei' }, Object.keys(d.bereiche).filter((b) => d.bereiche[b].stand === 'bereit').map((b) => spalte(b, d.eintraege.filter((e) => e.art === b)))),
    h('h1', {}, t('Neu anfangen')),
    h('div', { className: 'zwei' }, Object.entries(d.bereiche).map(([b, m]) => (m.stand === 'bereit' ? neu[b]() : ruhig(b, m)))),
    h('h1', {}, t('Marken')),
    d.marken.length ? h('div', { className: 'raster' }, d.marken.map(markenKarte))
      : h('p', { className: 'leise' }, t('Noch keine Marke da.'), ' ', h('a', { href: '/marken' }, t('So kommt deine Marke ins Studio'))));
}
