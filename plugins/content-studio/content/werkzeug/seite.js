// Läuft in jedem Stück (Vorschau und Ausgabe): passt lange Texte an und prüft, ob alles im Feld bleibt.
(function () {
  const KLEINSTE = 0.6;

  function anpassen() {
    for (const el of document.querySelectorAll('[data-anpassen]')) {
      let skala = 1;
      el.style.setProperty('--skala', '1');
      while (el.scrollHeight > el.clientHeight + 1 && skala > KLEINSTE) {
        skala = Math.round((skala - 0.03) * 100) / 100;
        el.style.setProperty('--skala', String(skala));
      }
    }
  }

  // Liefert Fehler (sperren die Ausgabe) und Warnungen als Liste.
  window.__pruefe = function () {
    const liste = [];
    // Beim Karussell nennt jede Meldung ihre Seite.
    const mehrere = document.querySelectorAll('.seite').length > 1;
    const melde = (el, eintrag) => {
      const nr = Number(el.closest('[data-seite]')?.dataset.seite);
      liste.push(mehrere && nr ? { ...eintrag, seite: nr, text: `Seite ${nr}: ${eintrag.text}` } : eintrag);
    };
    for (const el of document.querySelectorAll('[data-anpassen]')) {
      if (el.scrollHeight > el.clientHeight + 1) melde(el, { art: 'fehler', text: 'Der Text ist zu lang und passt auch verkleinert nicht in das Stück.' });
    }
    for (const el of document.querySelectorAll('[data-feld]')) {
      if (el.scrollWidth > el.clientWidth + 1) melde(el, { art: 'fehler', feld: el.dataset.feld, text: 'Ein Wort ist breiter als das Feld.' });
    }
    for (const bild of document.images) {
      if (!bild.complete || bild.naturalWidth === 0) { melde(bild, { art: 'fehler', text: 'Ein Bild lässt sich nicht laden.' }); continue; }
      const breite = bild.getBoundingClientRect().width;
      if (!bild.src.endsWith('.svg') && bild.naturalWidth < breite * 0.95) melde(bild, { art: 'warnung', text: `Ein Bild ist kleiner als seine Fläche (${bild.naturalWidth} px für ${Math.round(breite)} px).` });
    }
    return liste;
  };

  const bilder = () => Promise.all([...document.images].map((b) => (b.complete ? null : new Promise((ok) => { b.onload = b.onerror = ok; }))));

  Promise.all([document.fonts.ready, bilder()]).then(() => {
    anpassen();
    document.documentElement.dataset.bereit = '1';
    if (window.parent !== window) window.parent.postMessage({ stueckBereit: true }, '*');
  });
})();
