// Oberfläche des Content Studios: Stücke, Vorlagen, Stück bearbeiten. Ohne Bauschritt.
// Texte laufen durch t() mit dem deutschen Satz als Schlüssel, Englisch steht in en.js. meldung() übersetzt, was vom Server oder aus dem Stück kommt.
import { t, meldung, datum } from './sprache.js';

const ansicht = document.getElementById('ansicht');
const markenwahl = document.getElementById('marke');
const zustand = { marken: [], vorlagen: [], formate: {}, funktionen: {}, karussell: null, marke: null, variante: 'dunkel', format: 'post-hoch' };

function h(tag, eigenschaften = {}, ...kinder) {
  const el = document.createElement(tag);
  for (const [k, w] of Object.entries(eigenschaften ?? {})) {
    if (w == null || w === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), w);
    else if (k === 'class') el.className = w;
    else if (k in el && k !== 'list') el[k] = w;
    else el.setAttribute(k, w);
  }
  for (const kind of kinder.flat()) if (kind != null && kind !== false) el.append(kind);
  return el;
}

async function api(pfad, optionen = {}) {
  const antwort = await fetch(`api/${pfad}`, optionen);
  const daten = await antwort.json();
  if (!antwort.ok && antwort.status !== 422) throw new Error(daten.fehler ?? t('Das hat nicht geklappt.'));
  return daten;
}
const sende = (pfad, method, daten) => api(pfad, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten ?? {}) });

const merke = (k, w) => { try { localStorage.setItem(`cs-${k}`, w); } catch { /* ohne Speicher */ } };
const gemerkt = (k) => { try { return localStorage.getItem(`cs-${k}`); } catch { return null; } };

// Vorschau: die echte Seite in Originalgröße, verkleinert auf die Breite des Rahmens.
// seiten: Beim Karussell stehen alle Seiten untereinander, zeige(n) schiebt die gewünschte ins Fenster.
// sicher: zeichnet den sicheren Bereich des Formats als gestrichelte Linie über die Vorschau.
function vorschau(adresse, formatKennung, { beiBereit, seiten = 1, sicher = false } = {}) {
  const f = zustand.formate[formatKennung];
  const rahmen = h('div', { class: 'vorschau' });
  if (!f) { rahmen.append(h('p', { class: 'grau' }, t('Format „{format}“ kennt der Server noch nicht.', { format: formatKennung }))); rahmen.lade = () => {}; rahmen.zeige = () => {}; return rahmen; }
  rahmen.style.aspectRatio = `${f.breite} / ${f.hoehe}`;
  let aktuell = null;
  let seite = 1;
  const skaliere = () => {
    const k = rahmen.clientWidth / f.breite;
    for (const i of rahmen.querySelectorAll('iframe')) i.style.transform = `translateY(${-(seite - 1) * f.hoehe * k}px) scale(${k})`;
  };
  new ResizeObserver(skaliere).observe(rahmen);
  if (sicher && f.sicher) {
    const s = f.sicher;
    const linie = h('div', { class: 'sicher', title: f.hinweis ? t(f.hinweis) : t('Sicherer Bereich') });
    linie.style.inset = `${s.oben / f.hoehe * 100}% ${s.rechts / f.breite * 100}% ${s.unten / f.hoehe * 100}% ${s.links / f.breite * 100}%`;
    rahmen.append(linie);
  }

  // Der neue Rahmen liegt unsichtbar über dem alten und ersetzt ihn erst, wenn er fertig ist. So flackert nichts.
  rahmen.lade = (neueAdresse) => {
    const neu = h('iframe', { src: neueAdresse, width: f.breite, height: f.hoehe * seiten, title: t('Vorschau'), tabIndex: -1 });
    neu.style.opacity = aktuell ? '0' : '1';
    const fertig = (e) => {
      if (e.source !== neu.contentWindow || !e.data?.stueckBereit) return;
      window.removeEventListener('message', fertig);
      neu.style.opacity = '1';
      aktuell?.remove();
      aktuell = neu;
      beiBereit?.(neu);
    };
    window.addEventListener('message', fertig);
    rahmen.prepend(neu);
    skaliere();
  };
  rahmen.zeige = (n) => { seite = n; skaliere(); };
  rahmen.lade(adresse);
  return rahmen;
}

const schalter = (werte, aktiv, beiWahl) => h('div', { class: 'schalter' },
  werte.map(([wert, name]) => h('button', { type: 'button', class: wert === aktiv ? 'aktiv' : '', 'aria-pressed': String(wert === aktiv), onclick: () => beiWahl(wert) }, name)));

// Formatwahl als Liste, nach Gruppen geordnet (Post, Banner, Titelbild).
function formatWahl(kennungen, aktiv, beiWahl) {
  const gruppen = new Map();
  for (const k of kennungen) { const g = zustand.formate[k]?.gruppe ?? 'Format'; gruppen.set(g, [...(gruppen.get(g) ?? []), k]); }
  const wahl = h('select', { 'aria-label': t('Format'), onchange: () => beiWahl(wahl.value) },
    [...gruppen].map(([g, liste]) => h('optgroup', { label: t(g) }, liste.map((k) => {
      const f = zustand.formate[k];
      return h('option', { value: k, selected: k === aktiv }, `${formatName(k)} · ${f?.breite} × ${f?.hoehe}`);
    }))));
  return wahl;
}

const formatName = (k) => t(zustand.formate[k]?.name ?? k);
const vorlageName = (k) => t(zustand.vorlagen.find((v) => v.kennung === k)?.name ?? k);

// ---------- Aufs Projektboard ----------
// Zeigt, was hochgeladen würde. Erst der Knopf „Hochladen“ schickt etwas los.
async function boardDialog(marke, stuecke) {
  const dialog = h('dialog', { class: 'dialog', 'aria-labelledby': 'dialog-titel' });
  const inhalt = h('div', { class: 'dialog-inhalt' }, h('p', { class: 'grau' }, t('Projektboard wird gefragt …')));
  dialog.append(inhalt);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();

  async function zeichne(wunschBoard) {
    let ziel;
    try { ziel = await api(`board/ziel?marke=${marke}${wunschBoard ? `&board=${encodeURIComponent(wunschBoard)}` : ''}`); }
    catch (f) { inhalt.replaceChildren(h('h2', { id: 'dialog-titel' }, t('Aufs Projektboard')), h('ul', { class: 'pruefung' }, h('li', { class: 'fehler' }, meldung(f.message))), h('div', { class: 'leiste' }, h('button', { type: 'button', onclick: () => dialog.close() }, t('Schließen')))); return; }

    const wahl = h('select', { id: 'board-wahl', onchange: () => zeichne(wahl.value) },
      !ziel.board && h('option', { value: '' }, t('Bitte wählen')),
      ziel.boards.map((b) => h('option', { value: b.board, selected: b.board === ziel.board }, b.titel)));
    const titel = h('input', { type: 'text', id: 'board-titel', maxLength: 60, value: stuecke.length === 1 ? stuecke[0].name : t('{n} Stücke', { n: stuecke.length }) });
    const notiz = h('textarea', { id: 'board-notiz', rows: 2, maxLength: 300 });
    const intern = h('input', { type: 'checkbox', id: 'board-intern', onchange: () => { freigabe.disabled = intern.checked; if (intern.checked) freigabe.checked = false; } });
    const freigabe = h('input', { type: 'checkbox', id: 'board-freigabe' });
    const meldung = h('div', { role: 'status' });
    const los = h('button', { type: 'button', class: 'haupt', disabled: !ziel.board, onclick: async () => {
      los.disabled = true;
      meldung.replaceChildren(h('p', { class: 'status' }, t('Lädt hoch, das dauert einen Moment …')));
      try {
        const e = await sende('board/hochladen', 'POST', { bestaetigt: true, marke, board: ziel.board, stuecke: stuecke.map((x) => x.id), titel: titel.value, notiz: notiz.value, intern: intern.checked, freigabe: freigabe.checked });
        if (!e.ok) throw new Error(e.fehler ?? t('Das hat nicht geklappt.'));
        inhalt.replaceChildren(h('h2', { id: 'dialog-titel' }, t('{name} ist auf dem Board', { name: e.name })),
          h('ul', { class: 'pruefung' },
            h('li', { class: 'gut' }, e.intern ? t('Hochgeladen, vorerst nur für dich sichtbar.') : t('Hochgeladen und für den Kunden sichtbar.')),
            e.freigabe && h('li', { class: e.freigabe.startsWith('Freigabe') ? 'gut' : 'warnung' }, meldung(e.freigabe)),
            !e.gemeldet && h('li', { class: 'warnung' }, t('Die Seite liegt auf der Vorschau, das Board hat sie aber nicht angenommen.')),
            e.gemeldet && e.stueckeGemeldet === false && h('li', { class: 'warnung' }, t('Die Seite ist im Board, die einzelnen Stücke stehen aber noch nicht im Redaktionsplan. Posten geht erst, wenn sie dort nachgetragen sind.'))),
          h('p', {}, h('a', { href: e.adresse, target: '_blank', rel: 'noopener' }, e.adresse)),
          h('div', { class: 'leiste' }, h('button', { type: 'button', class: 'dunkel', onclick: () => { dialog.close(); weiche(); } }, t('Fertig'))));
      } catch (f) { meldung.replaceChildren(h('ul', { class: 'pruefung' }, h('li', { class: 'fehler' }, meldung(f.message)))); los.disabled = false; }
    } }, t('Hochladen'));

    // {name} bleibt im Satz stehen und wird durch die fett gesetzte Version ersetzt.
    const [vorName, nachName] = !ziel.naechste ? [] : (ziel.umgebung !== 'live'
      ? t('Wird hochgeladen als {name} im Reiter Content (Umgebung {umgebung}).', { umgebung: ziel.umgebung })
      : t('Wird hochgeladen als {name} im Reiter Content.')).split('{name}');

    inhalt.replaceChildren(...[
      h('h2', { id: 'dialog-titel' }, t('Aufs Projektboard')),
      h('div', { class: 'feld' }, h('label', { class: 'oben', for: 'board-wahl' }, t('Board')), wahl,
        h('small', {}, ziel.zugeordnet ? t('Dieses Board ist der Marke zugeordnet.') : t('Dieser Marke ist noch kein Board zugeordnet, bitte von Hand wählen.'))),
      ziel.naechste && h('p', {}, vorName, h('strong', {}, ziel.naechste.name), nachName),
      h('ul', { class: 'stueckliste' }, stuecke.map((x) => h('li', {}, x.name))),
      h('div', { class: 'feld' }, h('label', { class: 'oben', for: 'board-titel' }, t('Titel der Runde')), titel),
      h('div', { class: 'feld' }, h('label', { class: 'oben', for: 'board-notiz' }, t('Notiz für den Kunden')), notiz),
      h('label', { class: 'haken' }, intern, t('Erst nur für mich sichtbar')),
      h('label', { class: 'haken' }, freigabe, t('Freigabe anfragen')),
      meldung,
      h('div', { class: 'leiste' }, h('button', { type: 'button', onclick: () => dialog.close() }, t('Abbrechen')), los)].filter(Boolean));
  }
  await zeichne();
}

// ---------- Ansicht: Stücke ----------
async function zeigeStart() {
  const stuecke = await api(`stuecke?marke=${zustand.marke}`);
  const gewaehlt = new Set();
  const knopfBoard = h('button', { type: 'button', disabled: true, onclick: () => boardDialog(zustand.marke, stuecke.filter((s) => gewaehlt.has(s.id))).catch(melde) }, t('Aufs Projektboard'));
  const zaehle = () => { knopfBoard.disabled = !gewaehlt.size; knopfBoard.textContent = gewaehlt.size ? t('Aufs Projektboard ({n})', { n: gewaehlt.size }) : t('Aufs Projektboard'); };
  const kopf = h('div', { class: 'seitenkopf' },
    h('div', {}, h('h1', {}, t('Stücke')), h('p', { class: 'grau' }, t('Alles, was für {marke} angelegt ist. Neueste zuerst.', { marke: markenName() }))),
    h('div', { class: 'leiste' }, stuecke.length && zustand.funktionen.board ? knopfBoard : null, h('a', { class: 'knopf', href: '#/vorlagen' }, t('Neues Stück'))));
  const kachel = (s) => {
    const haken = h('input', { type: 'checkbox', onchange: () => { if (haken.checked) gewaehlt.add(s.id); else gewaehlt.delete(s.id); zaehle(); } });
    return h('div', { class: 'kachel' },
      h('a', { class: 'kachel-link', href: `#/stueck/${s.marke}/${s.id}` },
        vorschau(`rahmen/${s.marke}/stueck/${s.id}`, s.format),
        h('div', { class: 'unten' }, h('h2', {}, s.name), h('small', {}, `${s.seiten ? t('Karussell, {n} Seiten', { n: s.seiten.length }) : vorlageName(s.vorlage)} · ${formatName(s.format)} · ${datum(s.geaendert)}`))),
      h('div', { class: 'zeile' },
        zustand.funktionen.board && h('label', { class: 'haken' }, haken, t('Auswählen')),
        s.board?.[0] && h('a', { class: 'marke-board', href: s.board[0].adresse, target: '_blank', rel: 'noopener' }, t('Board: {name}', { name: s.board[0].name }))));
  };
  const inhalt = stuecke.length
    ? h('div', { class: 'raster' }, stuecke.map(kachel))
    : h('div', { class: 'leer' }, h('h2', {}, t('Noch kein Stück für diese Marke')), h('p', { class: 'grau' }, t('Such dir eine Vorlage aus, der Beispieltext steht schon drin.')), h('a', { class: 'knopf', href: '#/vorlagen' }, t('Vorlagen ansehen')));
  ansicht.replaceChildren(h('div', { class: 'seite' }, kopf, inhalt));
}

// ---------- Ansicht: Vorlagen ----------
function zeigeVorlagen() {
  // design: Das neue Stück bekommt gleich sein Paket für Claude Design, im Stück steht dann der Auftrag „Design hoch“.
  const oeffne = async (s, design) => {
    if (design) {
      const e = await sende(`stuecke/${s.marke}/${s.id}/design`, 'POST', { was: 'hoch' });
      if (e.ok === false) throw new Error(e.fehler ?? t('Das Paket für Claude Design ließ sich nicht schnüren.'));
    }
    location.hash = `#/stueck/${s.marke}/${s.id}`;
  };
  const neu = async (v, design = false) => {
    const s = await sende('stuecke', 'POST', { marke: zustand.marke, vorlage: v.kennung });
    await sende(`stuecke/${s.marke}/${s.id}`, 'PUT', { format: v.formate.includes(zustand.format) ? zustand.format : v.formate[0], variante: zustand.variante });
    await oeffne(s, design);
  };
  const neuesKarussell = async (design = false) => {
    const s = await sende('stuecke', 'POST', { marke: zustand.marke, karussell: true, format: zustand.format, variante: zustand.variante });
    await oeffne(s, design);
  };
  // Zwei Wege je Vorlage: im Studio ausfüllen oder mit dem Beispieltext nach Claude Design geben.
  const knoepfe = (anlegen, text) => h('div', { class: 'kachel-knoepfe' },
    h('button', { type: 'button', class: 'dunkel', onclick: (e) => { e.currentTarget.disabled = true; anlegen(false).catch(melde); } }, text),
    zustand.funktionen.design && h('button', { type: 'button', title: t('Legt ein Stück mit dem Beispieltext an und schnürt das Paket für Claude Design'), onclick: (e) => { e.currentTarget.disabled = true; anlegen(true).catch(melde); } }, t('In Claude Design bearbeiten')));
  const f = zustand.formate[zustand.format];
  const kopf = h('div', { class: 'seitenkopf' },
    h('div', {}, h('h1', {}, t('Vorlagen')), h('p', { class: 'grau' }, t('Jede Vorlage im Design von {marke}, mit ihrem Beispieltext.', { marke: markenName() }), f.hinweis ? ` ${t(f.name)}: ${t(f.hinweis)}` : '')),
    h('div', { class: 'leiste' },
      formatWahl(Object.keys(zustand.formate), zustand.format, (w) => { zustand.format = w; merke('format', w); zeigeVorlagen(); }),
      schalter([['dunkel', t('Dunkel')], ['hell', t('Hell')]], zustand.variante, (w) => { zustand.variante = w; merke('variante', w); zeigeVorlagen(); })));
  const kacheln = zustand.vorlagen.filter((v) => v.formate.includes(zustand.format)).map((v) => h('div', { class: 'kachel' },
    vorschau(`rahmen/${zustand.marke}/vorlage/${v.kennung}?format=${zustand.format}&variante=${zustand.variante}`, zustand.format),
    h('div', { class: 'unten' }, h('h2', {}, t(v.name)), h('small', {}, t(v.beschreibung))),
    knoepfe((design) => neu(v, design), t('Stück anlegen'))));
  const k = zustand.karussell;
  if (k?.formate.includes(zustand.format)) kacheln.push(h('div', { class: 'kachel' },
    vorschau(`rahmen/${zustand.marke}/vorlage/karussell?format=${zustand.format}&variante=${zustand.variante}`, zustand.format),
    h('div', { class: 'unten' }, h('h2', {}, t('{name} ({n} Seiten)', { name: t(k.name), n: k.seiten })), h('small', {}, t(k.beschreibung))),
    knoepfe((design) => neuesKarussell(design), t('Karussell anlegen'))));
  const breit = f.breite / f.hoehe > 1.4;
  ansicht.replaceChildren(h('div', { class: 'seite' }, kopf, h('div', { class: breit ? 'raster breit' : 'raster' }, kacheln)));
}

// ---------- Ansicht: Stück bearbeiten ----------
// Ein Karussell hat mehrere Seiten, jede aus einer eigenen Vorlage. Bearbeitet wird immer die gewählte Seite.
async function zeigeStueck(marke, id) {
  let stueck = await api(`stuecke/${marke}/${id}`);
  const karussell = Boolean(stueck.seiten);
  const vorlageVon = (k) => zustand.vorlagen.find((v) => v.kennung === k);
  let aktiv = 1;
  const seiten = () => stueck.seiten ?? [{ vorlage: stueck.vorlage, felder: stueck.felder }];
  const seite = () => seiten()[aktiv - 1];
  let seitenPruefung = [];
  let ausgaben = [];
  let warteAufSpeichern = null;

  const status = h('p', { class: 'status', role: 'status' });
  const pruefListe = h('ul', { class: 'pruefung' });
  const ausgabeListe = h('div', { class: 'ausgaben' });
  const knopfPng = h('button', { type: 'button', class: 'haupt', onclick: () => gibAus('png') }, karussell ? t('PNG ausgeben (je Seite)') : t('PNG ausgeben'));
  const knopfPdf = h('button', { type: 'button', onclick: () => gibAus('pdf') }, karussell ? t('PDF ausgeben (alle Seiten)') : t('PDF ausgeben'));
  const adresse = () => `rahmen/${marke}/stueck/${id}?format=${stueck.format}&variante=${stueck.variante}&t=${Date.now()}`;
  const beiBereit = (rahmen) => { try { seitenPruefung = rahmen.contentWindow.__pruefe(); } catch { seitenPruefung = []; } zeigePruefung(); };
  const neueVorschau = () => { const v = vorschau(adresse(), stueck.format, { beiBereit, seiten: stueck.design?.seiten ?? seiten().length, sicher: true }); v.zeige(aktiv); return v; };

  let bild = neueVorschau();
  const buehneInnen = h('div', {}, bild);
  const formular = h('div', { class: 'felder' });
  const seitenLeiste = h('div', { class: 'seitenleiste' });

  function zeigePruefung() {
    const alle = [...(stueck.pruefung ?? []), ...seitenPruefung];
    const fehler = alle.some((e) => e.art === 'fehler');
    pruefListe.replaceChildren(...(alle.length
      ? alle.map((e) => h('li', { class: e.art }, meldung(e.text)))
      : [h('li', { class: 'gut' }, t('Alles in Ordnung, das Stück kann raus.'))]));
    knopfPng.disabled = knopfPdf.disabled = fehler;
  }
  function zeigeAusgaben() {
    ausgabeListe.replaceChildren(...ausgaben.map((a) => h('div', {}, h('a', { href: a.adresse, target: '_blank', rel: 'noopener' }, a.name), h('br'), h('small', { class: 'grau' }, a.datei))));
  }

  async function speichere(aenderung, { neuerRahmen = false } = {}) {
    status.textContent = t('Speichert …');
    stueck = await sende(`stuecke/${marke}/${id}`, 'PUT', aenderung);
    if (stueck.ok === false) throw new Error(stueck.fehler ?? t('Das hat nicht geklappt.'));
    status.textContent = t('Gespeichert');
    if (neuerRahmen) { bild = neueVorschau(); buehneInnen.replaceChildren(bild); breiteBegrenzen(); } else bild.lade(adresse());
    zeigePruefung();
  }
  // Gespeichert wird kurz nach dem Tippen. sofort() holt das nach, bevor etwas anderes passiert (Seite wechseln, ausgeben).
  // Name und Felder werden gesammelt, damit das eine das andere nicht verdrängt.
  let offen = null;
  const sofort = async () => {
    clearTimeout(warteAufSpeichern);
    if (!offen) return;
    const a = offen; offen = null;
    await speichere(Object.assign({}, ...Object.values(a).map((f) => f())));
  };
  const spaeter = (was, aenderung) => {
    clearTimeout(warteAufSpeichern);
    offen = { ...offen, [was]: aenderung };
    status.textContent = '…';
    warteAufSpeichern = setTimeout(() => sofort().catch(melde), 350);
  };
  // Was sich an den Feldern der gewählten Seite ändert, als Auftrag an den Server.
  const mitFeldern = (felder) => (karussell
    ? { seiten: seiten().map((x, i) => (i === aktiv - 1 ? { vorlage: x.vorlage, felder } : { vorlage: x.vorlage, felder: x.felder })) }
    : { felder });

  async function gibAus(art) {
    knopfPng.disabled = knopfPdf.disabled = true;
    try {
      await sofort();
      status.textContent = t('{art} wird ausgegeben …', { art: art.toUpperCase() });
      const e = await sende(`stuecke/${marke}/${id}/ausgabe`, 'POST', { art, format: stueck.format });
      if (e.ok) {
        const neu = e.dateien ?? [e];
        ausgaben = [...neu, ...ausgaben.filter((a) => !neu.some((n) => n.name === a.name))];
        zeigeAusgaben();
        status.textContent = neu.length > 1 ? t('Fertig: {n} Dateien', { n: neu.length }) : t('Fertig: {name}', { name: e.name });
      } else { stueck.pruefung = e.pruefung; seitenPruefung = []; status.textContent = t('Nicht ausgegeben, siehe Prüfung.'); }
    } catch (f) { melde(f); }
    zeigePruefung();
  }

  function zeichneFormular() {
    if (stueck.design) {
      formular.replaceChildren(h('ul', { class: 'pruefung' }, h('li', { class: 'warnung' },
        t('Dieses Stück zeigt den Stand aus Claude Design vom {datum}. Text und Gestaltung stehen fest, die Felder der Vorlage wirken hier nicht. Weiter bearbeiten kannst du es in Claude Design.', { datum: datum(stueck.design.geholt) }))));
      return;
    }
    const vorlage = vorlageVon(seite().vorlage);
    const werte = { ...seite().felder };
    // Versteckte Felder (zum Beispiel der Schwerpunkt eines Fotos) haben keine eigene Zeile, ein anderes Feld setzt sie.
    formular.replaceChildren(...vorlage.felder.filter((f) => !f.versteckt).map((f) => {
      if (f.art === 'auswahl') {
        const wahl = h('select', { id: `feld-${f.id}`, onchange: () => { werte[f.id] = wahl.value; spaeter('felder', () => mitFeldern({ ...werte })); } },
          (f.optionen ?? []).map((o) => h('option', { value: o.wert, selected: (werte[f.id] || f.beispiel) === o.wert }, t(o.name))));
        return h('div', { class: 'feld' }, h('label', { class: 'oben', for: `feld-${f.id}` }, t(f.name)), wahl, f.hinweis && h('small', {}, t(f.hinweis)));
      }
      if (f.art === 'bild') {
        // Schwerpunkt: Felder aus „punkt“ (waagrecht, senkrecht, in Prozent). Ein Klick ins Foto setzt ihn.
        const [px, py] = f.punkt ?? [];
        const adresseVon = (name) => (name ? `stueck/${marke}/${id}/bilder/${encodeURIComponent(name)}` : '');
        const zeiger = h('span', { class: 'zeiger' });
        const setzeZeiger = () => { zeiger.style.left = `${werte[px] || 50}%`; zeiger.style.top = `${werte[py] || 50}%`; };
        const gross = h('img', { alt: '', src: adresseVon(werte[f.id]) });
        const punktwahl = px && h('div', { class: 'schwerpunkt', hidden: !werte[f.id], title: t('Klick setzt den Schwerpunkt'), onclick: (ev) => {
          const r = gross.getBoundingClientRect();
          const prozent = (v) => String(Math.round(Math.min(1, Math.max(0, v)) * 100));
          werte[px] = prozent((ev.clientX - r.left) / r.width); werte[py] = prozent((ev.clientY - r.top) / r.height);
          setzeZeiger(); spaeter('felder', () => mitFeldern({ ...werte }));
        } }, gross, zeiger);
        if (px) setzeZeiger();
        const klein = h('img', { alt: '', hidden: !werte[f.id], src: werte[f.id] ? `stueck/${marke}/${id}/bilder/${encodeURIComponent(werte[f.id])}` : '' });
        const wahl = h('input', { type: 'file', accept: 'image/*', id: `feld-${f.id}`, onchange: async () => {
          const datei = wahl.files[0];
          if (!datei) return;
          try {
            await sofort();
            stueck = await api(`stuecke/${marke}/${id}/bild?feld=${f.id}&name=${encodeURIComponent(datei.name)}${karussell ? `&seite=${aktiv}` : ''}`, { method: 'POST', body: datei });
            werte[f.id] = seite().felder[f.id];
            klein.src = `stueck/${marke}/${id}/bilder/${encodeURIComponent(werte[f.id])}`; klein.hidden = false;
            if (punktwahl) { gross.src = adresseVon(werte[f.id]); punktwahl.hidden = false; }
            bild.lade(adresse()); zeigePruefung();
          } catch (fehler) { melde(fehler); }
        } });
        const weg = h('button', { type: 'button', onclick: async () => { await sofort().catch(melde); werte[f.id] = ''; klein.hidden = true; if (punktwahl) punktwahl.hidden = true; wahl.value = ''; speichere(mitFeldern({ ...werte })).catch(melde); } }, t('Ohne Bild'));
        return h('div', { class: 'feld' }, h('label', { class: 'oben', for: `feld-${f.id}` }, t(f.name)), h('div', { class: 'bildwahl' }, klein, wahl), punktwahl, punktwahl && h('small', {}, t('Ein Klick ins Foto setzt den Schwerpunkt. Er bleibt im Bild, wenn das Format das Foto beschneidet.')), f.hinweis && h('small', {}, t(f.hinweis)), weg);
      }
      const zaehler = h('span', { class: 'zaehler' });
      const zaehle = () => {
        if (!f.max) return;
        const n = eingabe.value.replace(/\*/g, '').length;
        zaehler.textContent = `${n} / ${f.max}`;
        zaehler.classList.toggle('drueber', n > f.max);
      };
      const eingabe = h('textarea', { id: `feld-${f.id}`, rows: f.art === 'liste' ? 6 : (f.max ?? 0) > 60 ? 4 : 1, value: werte[f.id] ?? '', oninput: () => { werte[f.id] = eingabe.value; zaehle(); spaeter('felder', () => mitFeldern({ ...werte })); } });
      zaehle();
      return h('div', { class: 'feld' },
        h('label', { class: 'oben', for: `feld-${f.id}` }, h('span', {}, t(f.name) + (f.pflicht ? ' *' : '')), zaehler),
        eingabe, f.hinweis && h('small', {}, t(f.hinweis)));
    }));
  }

  // Karussell: Seite wählen, hinzufügen, verschieben, löschen. baue(alle, i) liefert die neue Seitenfolge.
  const alleSeiten = () => seiten().map((x) => ({ vorlage: x.vorlage, felder: x.felder }));
  async function aendereSeiten(baue, neueAktive) {
    await sofort();
    const neu = baue(alleSeiten(), aktiv - 1);
    aktiv = neueAktive;
    await speichere({ seiten: neu }, { neuerRahmen: true });
    zeichneSeiten(); zeichneFormular(); zeichneLeiste();
  }
  function zeichneSeiten() {
    if (!karussell || stueck.design) { seitenLeiste.replaceChildren(); return; }
    const alle = alleSeiten();
    const i = aktiv - 1;
    const tausche = (b) => (n, a) => { [n[a], n[a + b]] = [n[a + b], n[a]]; return n; };
    const dazu = h('select', { 'aria-label': t('Seite hinzufügen'), onchange: () => {
      const v = vorlageVon(dazu.value);
      if (!v) return;
      aendereSeiten((n, a) => {
        const felder = Object.fromEntries(v.felder.map((f) => [f.id, ['absender', 'zusatz'].includes(f.id) ? (n[a].felder[f.id] ?? '') : (f.beispiel ?? '')]));
        return [...n.slice(0, a + 1), { vorlage: v.kennung, felder }, ...n.slice(a + 1)];
      }, aktiv + 1).catch(melde);
    } }, h('option', { value: '' }, t('Seite hinzufügen …')),
      zustand.vorlagen.filter((v) => v.formate.includes(stueck.format)).map((v) => h('option', { value: v.kennung }, t(v.name))));
    seitenLeiste.replaceChildren(
      h('div', { class: 'seitenwahl', role: 'group', 'aria-label': t('Seiten') }, alle.map((x, n) => h('button', {
        type: 'button', class: n === i ? 'aktiv' : '', 'aria-pressed': String(n === i), title: vorlageName(x.vorlage),
        onclick: async () => { try { await sofort(); } catch (f) { melde(f); } aktiv = n + 1; bild.zeige(aktiv); zeichneSeiten(); zeichneFormular(); },
      }, String(n + 1)))),
      h('small', { class: 'grau' }, t('Seite {n} von {m}: {vorlage}', { n: aktiv, m: alle.length, vorlage: vorlageName(alle[i].vorlage) })),
      h('div', { class: 'leiste' },
        h('button', { type: 'button', disabled: i === 0, onclick: () => aendereSeiten(tausche(-1), aktiv - 1).catch(melde) }, t('Nach vorn')),
        h('button', { type: 'button', disabled: i === alle.length - 1, onclick: () => aendereSeiten(tausche(1), aktiv + 1).catch(melde) }, t('Nach hinten')),
        h('button', { type: 'button', disabled: alle.length < 2, onclick: () => aendereSeiten((n, a) => n.filter((_, k) => k !== a), Math.max(1, Math.min(aktiv, alle.length - 1))).catch(melde) }, t('Seite löschen'))),
      dazu);
  }

  const name = h('input', { type: 'text', id: 'stueck-name', value: stueck.name, oninput: () => spaeter('name', () => ({ name: name.value })) });
  // Beitragstext: steht beim Posten unter dem Bild und geht mit aufs Projektboard. Instagram zeigt höchstens 2200 Zeichen.
  const textZaehler = h('span', { class: 'zaehler' });
  const zaehleText = () => { const n = beitragstext.value.trim().length; textZaehler.textContent = `${n} / 2200`; textZaehler.classList.toggle('drueber', n > 2200); };
  const beitragstext = h('textarea', { id: 'stueck-beitragstext', rows: 7, maxLength: 5000, value: stueck.beitragstext ?? '', oninput: () => { zaehleText(); spaeter('beitragstext', () => ({ beitragstext: beitragstext.value })); } });
  zaehleText();
  const textFeld = h('div', { class: 'feld' },
    h('label', { class: 'oben', for: 'stueck-beitragstext' }, h('span', {}, t('Beitragstext')), textZaehler), beitragstext,
    h('small', {}, t('Der Text unter dem Beitrag auf Instagram und Facebook. Er geht mit aufs Projektboard, ein Post ohne ihn wird nicht hochgeladen.')));
  const links = h('section', { class: 'spalte', 'aria-label': t('Inhalt') },
    h('div', { class: 'feld' }, h('label', { class: 'oben', for: 'stueck-name' }, t('Name des Stücks')), name,
      h('small', {}, karussell ? t('Karussell. Der Ordner heißt {id}.', { id }) : t('Vorlage {name}. Der Ordner heißt {id}.', { name: vorlageName(stueck.vorlage), id }))),
    karussell && seitenLeiste,
    formular,
    textFeld);

  const erlaubt = () => stueck.formate ?? vorlageVon(seite().vorlage).formate;
  const varianten = () => ['dunkel', 'hell'].filter((k) => seiten().every((x) => (vorlageVon(x.vorlage).varianten ?? ['dunkel']).includes(k)));
  const leiste = h('div', { class: 'leiste' });
  const hinweis = h('small', { class: 'grau' });
  const zeichneLeiste = () => {
    if (stueck.design) { leiste.replaceChildren(h('small', { class: 'grau' }, t('Aus Claude Design · {format}', { format: formatName(stueck.format) }))); return; }
    leiste.replaceChildren(
      formatWahl(erlaubt(), stueck.format, async (w) => { try { await sofort(); await speichere({ format: w }, { neuerRahmen: true }); } catch (f) { melde(f); } zeichneLeiste(); zeichneSeiten(); }),
      schalter(varianten().map((k) => [k, k === 'hell' ? t('Hell') : t('Dunkel')]), stueck.variante, async (w) => { await sofort(); await speichere({ variante: w }); zeichneLeiste(); }));
    const f = zustand.formate[stueck.format];
    hinweis.textContent = f?.sicher ? `${t('Gestrichelt: der sichere Bereich.')} ${f.hinweis ? t(f.hinweis) : ''}` : (f?.hinweis ? t(f.hinweis) : '');
  };
  // Die Vorschau soll ganz ins Fenster passen: Breite aus der verfügbaren Höhe ableiten.
  const breiteBegrenzen = () => {
    const f = zustand.formate[stueck.format];
    bild.style.maxWidth = `${Math.max(240, (window.innerHeight - 210) * f.breite / f.hoehe)}px`;
  };
  breiteBegrenzen();
  zeichneLeiste(); zeichneSeiten(); zeichneFormular();
  const mitte = h('section', { class: 'buehne', 'aria-label': t('Vorschau') }, leiste, buehneInnen, hinweis);

  const rechts = h('section', { class: 'spalte', 'aria-label': t('Prüfung und Ausgabe') },
    h('h2', {}, t('Prüfung')), pruefListe,
    h('h2', {}, t('Ausgabe')), knopfPng, knopfPdf, status, ausgabeListe,
    zustand.funktionen.board && h('button', { type: 'button', onclick: async () => { await sofort().catch(melde); boardDialog(marke, [{ id, name: stueck.name }]).catch(melde); } }, t('Aufs Projektboard')),
    stueck.board?.[0] && h('small', { class: 'grau' }, `${t('Zuletzt auf dem Board:')} `, h('a', { href: stueck.board[0].adresse, target: '_blank', rel: 'noopener' }, stueck.board[0].name)),
    h('button', { type: 'button', onclick: async () => { await sofort().catch(melde); const n = await sende(`stuecke/${marke}/${id}/duplizieren`, 'POST'); location.hash = `#/stueck/${n.marke}/${n.id}`; } }, t('Duplizieren')));

  // Claude Design: Das Studio schnürt das Paket und vermerkt den Auftrag. Hoch und zurück trägt eine Claude-Sitzung.
  const design = h('div', { class: 'design' });
  const schritt = async (was) => {
    try {
      await sofort();
      const e = await sende(`stuecke/${marke}/${id}/design`, 'POST', { was });
      if (e.ok === false) { stueck.pruefung = e.pruefung ?? stueck.pruefung; zeigePruefung(); throw new Error(e.fehler ?? t('Das Stück besteht die Prüfung nicht.')); }
      await zeigeStueck(marke, id);
    } catch (f) { melde(f); }
  };
  const b = stueck.buch;
  const sag = (satz) => h('ul', { class: 'pruefung' }, h('li', { class: 'warnung' }, `${t('Auftrag liegt bereit. Sag Claude in der Sitzung zum Content Studio:')} `, h('strong', {}, t('„{satz}“', { satz }))));
  design.replaceChildren(...[
    h('h2', {}, t('Claude Design')),
    b?.auftrag?.art === 'hoch' && sag(t('Design hoch')),
    b?.auftrag?.art === 'zurueck' && sag(t('Design zurück')),
    b?.leinwand && h('a', { class: 'knopf', href: b.leinwand, target: '_blank', rel: 'noopener' }, t('In Claude Design öffnen')),
    b?.leinwand && h('small', { class: 'grau' }, b.geholt ? t('Hochgeladen am {datum}, zuletzt geholt am {geholt}.', { datum: datum(b.hochgeladen), geholt: datum(b.geholt) }) : t('Hochgeladen am {datum}.', { datum: datum(b.hochgeladen) })),
    h('button', { type: 'button', onclick: () => schritt('hoch') }, b?.leinwand ? t('Neu nach Claude Design laden') : t('In Claude Design bearbeiten')),
    b?.leinwand && h('button', { type: 'button', onclick: () => schritt('zurueck') }, t('Aus Claude Design holen')),
    stueck.design && h('button', { type: 'button', onclick: () => schritt('vorlage') }, t('Zurück zur Vorlage')),
  ].filter(Boolean));
  if (zustand.funktionen.design) rechts.append(design);

  zeigePruefung();
  ansicht.replaceChildren(h('div', { class: 'werkbank' }, links, mitte, rechts));
}

// ---------- Rahmen ----------
const markenName = () => zustand.marken.find((m) => m.kennung === zustand.marke)?.name ?? zustand.marke;
function melde(fehler) {
  console.error(fehler);
  ansicht.prepend(h('div', { class: 'seite' }, h('ul', { class: 'pruefung' }, h('li', { class: 'fehler', role: 'alert' }, meldung(fehler.message)))));
}

async function weiche() {
  const teile = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const welche = teile[0] === 'vorlagen' ? 'vorlagen' : teile[0] === 'stueck' ? 'stueck' : 'start';
  for (const a of document.querySelectorAll('.kopf nav a')) {
    const an = a.dataset.ansicht === welche || (welche === 'stueck' && a.dataset.ansicht === 'start');
    a.classList.toggle('aktiv', an);
    if (an) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  try {
    if (welche === 'vorlagen') zeigeVorlagen();
    else if (welche === 'stueck') {
      if (teile[1] !== zustand.marke) { zustand.marke = teile[1]; markenwahl.value = teile[1]; }
      await zeigeStueck(teile[1], teile[2]);
    } else await zeigeStart();
  } catch (f) { ansicht.replaceChildren(); melde(f); }
}

// Die festen Texte der index.html. Auf Deutsch ändert sich nichts.
function uebersetzeKopf() {
  document.querySelector('.kopf [data-ansicht="start"]').textContent = t('Stücke');
  document.querySelector('.kopf [data-ansicht="vorlagen"]').textContent = t('Vorlagen');
  markenwahl.parentElement.firstChild.textContent = `${t('Marke')} `;
}

async function start() {
  uebersetzeKopf();
  [zustand.funktionen, zustand.marken, zustand.vorlagen, zustand.formate, zustand.karussell] = await Promise.all([api('funktionen'), api('marken'), api('vorlagen'), api('formate'), api('karussell').catch(() => null)]);
  if (!zustand.marken.length) {
    markenwahl.parentElement.hidden = true;
    ansicht.replaceChildren(h('div', { class: 'seite' }, h('div', { class: 'seitenkopf' }, h('div', {}, h('h1', {}, t('Noch keine Marke')), h('p', { class: 'grau' }, t('Beiträge brauchen Farben, Schriften und Logo einer Marke. Unter „Marken“ steht, wie du eine anlegst.'))), h('a', { class: 'knopf', href: '/marken' }, t('Zu den Marken')))));
    return;
  }
  const wunsch = gemerkt('marke');
  zustand.marke = zustand.marken.some((m) => m.kennung === wunsch) ? wunsch : zustand.marken[0]?.kennung;
  zustand.variante = gemerkt('variante') === 'hell' ? 'hell' : 'dunkel';
  zustand.format = zustand.formate[gemerkt('format')] ? gemerkt('format') : Object.keys(zustand.formate)[0];
  markenwahl.replaceChildren(...zustand.marken.map((m) => h('option', { value: m.kennung }, m.name)));
  markenwahl.value = zustand.marke;
  markenwahl.addEventListener('change', () => {
    zustand.marke = markenwahl.value; merke('marke', zustand.marke);
    if (location.hash.startsWith('#/stueck')) location.hash = '#/'; else weiche();
  });
  window.addEventListener('hashchange', weiche);
  weiche();
}
start().catch(melde);
