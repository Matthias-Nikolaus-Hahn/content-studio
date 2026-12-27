import { gesamtdauer, naechsterSchritt, schnittZuQuelle, spurZeit } from './zeitachse.js';
import { sichtbarBei } from './ebenen.js';

// Spielt den Schnitt aus den Proxys, ohne zu rendern (Spezifikation „Rendern“, Vorschau im Feinschnitt).
// Takt ist das Tonelement (proxy/ton.m4a, Hauptspur); die Videos laufen stumm mit und werden bei mehr
// als 0,15 s Abweichung nachgezogen. Am Ende eines Segments springen alle Elemente an den nächsten Clip.
export class Spieler {
  constructor({ ton, tonVersatz = 0, videos = [], beiZeit = () => {}, beiStatus = () => {} }) {
    Object.assign(this, { ton, tonVersatz, videos, beiZeit, beiStatus });
    this.segs = [];
    this.index = 0;
    this.zeit = 0;
    this.rate = 1;
    this.laeuft = false;
    this.spult = 0;
    this.zeitgeber = null;
    this.schleife = this.schleife.bind(this);
  }

  elemente() { return [this.ton, ...this.videos.map((v) => v.el)]; }

  // Andere Videoelemente übernehmen (Reel-Aufteilung im Feinschnitt baut ihre eigenen): an die laufende Zeit setzen
  // und mitspielen, wenn gerade abgespielt wird.
  setzeVideos(videos) {
    this.videos = videos.filter((v) => v.el);
    for (const v of this.videos) v.el.playbackRate = this.rate;
    if (this.segs.length) this.springe(this.zeit);
    if (this.laeuft) for (const v of this.videos) v.el.play().catch(() => {});
  }

  setzeSegmente(segs) {
    this.segs = segs;
    this.springe(Math.min(this.zeit, gesamtdauer(segs)));
  }

  melde(t) { this.zeit = t; this.beiZeit(t); }

  springe(t) {
    const r = schnittZuQuelle(this.segs, t);
    if (!r) return this.melde(0);
    this.index = r.index;
    this.setzeQuelle(r.quelle);
    this.melde(t);
  }

  setzeQuelle(q) {
    this.ton.currentTime = Math.max(0, spurZeit(q, this.tonVersatz));
    for (const v of this.videos) {
      const an = sichtbarBei(v.ebene, q);
      v.el.style.visibility = an ? 'visible' : 'hidden';
      if (an) v.el.currentTime = spurZeit(q, v.ebene.versatz);
    }
  }

  angleichen(q) {
    for (const v of this.videos) {
      const an = sichtbarBei(v.ebene, q);
      v.el.style.visibility = an ? 'visible' : 'hidden';
      const z = spurZeit(q, v.ebene.versatz);
      if (an && Math.abs(v.el.currentTime - z) > 0.15) v.el.currentTime = z;
    }
  }

  quelleJetzt() { return this.ton.currentTime + this.tonVersatz; }

  async abspielen(rate = 1) {
    this.stopSpulen();
    if (!this.segs.length) return;
    this.rate = rate;
    for (const el of this.elemente()) el.playbackRate = rate;
    if (this.laeuft) return;
    if (this.zeit >= gesamtdauer(this.segs) - 0.05) this.springe(0);
    this.laeuft = true;
    this.beiStatus(true);
    try { await Promise.all(this.elemente().map((el) => el.play())); } catch { /* Autoplay-Sperre: der nächste Klick startet */ }
    this.weiter();
  }

  anhalten() {
    clearTimeout(this.takt);
    this.stopSpulen();
    this.laeuft = false;
    for (const el of this.elemente()) el.pause();
    this.beiStatus(false);
  }

  // L: abspielen, jedes weitere L doppelt so schnell (bis 4×).
  vorwaerts() { this.abspielen(this.laeuft ? Math.min(4, this.rate * 2) : 1); }

  // J: rückwärts in Schritten (Videoelemente können nicht rückwärts spielen), jedes weitere J schneller.
  zurueckSpulen() {
    const faktor = this.spult ? Math.min(4, this.spult * 2) : 1;
    this.anhalten();
    this.spult = faktor;
    this.zeitgeber = setInterval(() => {
      const t = Math.max(0, this.zeit - 0.1 * this.spult);
      this.springe(t);
      if (t === 0) this.stopSpulen();
    }, 100);
  }

  stopSpulen() {
    clearInterval(this.zeitgeber);
    this.zeitgeber = null;
    this.spult = 0;
  }

  // Takt über setTimeout statt requestAnimationFrame: rAF steht still, wenn die Seite nicht gemalt wird
  // (verdecktes Fenster, Browser-Bereich der App), und dann liefe der Ton über die Schnitte hinweg.
  weiter() { clearTimeout(this.takt); this.takt = setTimeout(this.schleife, 15); }

  schleife() {
    if (!this.laeuft) return;
    const schritt = naechsterSchritt(this.segs, this.index, this.quelleJetzt());
    if (schritt.art === 'ende') {
      this.anhalten();
      this.melde(gesamtdauer(this.segs));
      return;
    }
    if (schritt.art === 'springen') {
      this.index = schritt.index;
      this.setzeQuelle(schritt.quelle);
    } else {
      this.angleichen(this.quelleJetzt());
    }
    const s = this.segs[this.index];
    this.melde(s.start + Math.min(s.bis - s.von, Math.max(0, this.quelleJetzt() - s.von)));
    this.weiter();
  }
}
