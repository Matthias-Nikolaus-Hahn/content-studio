import { t } from './sprache.js';
// Abnahme (Phase 8): Arbeitsvideo führt, die Kompositionen folgen seinem Abspielkopf.
// Phasen mit Arbeitsvideo und Einblendungen: anordnen (Animation), ton, abnahme, rendern, fertig.
export const ABNAHME_PHASEN = ['anordnen', 'ton', 'abnahme', 'rendern', 'fertig'];
export const ENTWURF_PHASEN = ['anordnen', 'ton', 'abnahme'];
// In der Abnahme steht der Schnitt fest (studio-stil.md, Werkzeugleiste).
export const SCHNITT_AKTIONEN = ['teilen', 'kuerzeAnfang', 'kuerzeEnde', 'loeschen', 'rueckgaengig', 'wiederholen'];

export const aktiv = (e, t) => t >= e.start && t < e.start + e.dauer;
export const lokaleZeit = (e, t) => Math.max(0, Math.min(e.dauer, t - e.start));

// Gleiche Regel wie offeneMarker in werkzeug/lib/marker.mjs (das Modul nutzt node:path und läuft nicht im Browser).
export const offeneMarker = (liste, entwurf) => liste.filter((m) => m.status === 'offen' && (m.entwurf ?? null) === (entwurf ?? null));

export function abnehmenFrage(entwurf, offen) {
  // Ohne Entwurfsnummer (Projekt ohne „entwurf bereit“) nur „Entwurf“, nicht „Entwurf undefined“.
  const frage = entwurf ? t('Entwurf {n} abnehmen und in Originalqualität rendern?', { n: entwurf }) : t('Den Entwurf abnehmen und in Originalqualität rendern?');
  if (!offen) return frage;
  return `${frage} ${offen === 1 ? t('Es ist noch 1 Marker offen.') : t('Es sind noch {n} Marker offen.', { n: offen })}`;
}

// Bausteine in der Abnahme-Zeitleiste ziehen: 'mitte' verschiebt, 'links' und 'rechts' ändern die Länge.
// Fokusrahmen und Punch-in stecken im Arbeitsvideo und bleiben fest.
export const MIN_DAUER = 0.5;
export const verschiebbar = (e) => (Boolean(e.datei) || e.baustein === 'abdunkeln') && e.baustein !== 'fokusrahmen';
const r2 = (z) => Math.round(z * 20) / 20;
export function zieheEinblendung(e, griff, dt, gesamt) {
  const ende = e.start + e.dauer;
  if (griff === 'links') {
    const start = r2(Math.max(0, Math.min(ende - MIN_DAUER, e.start + dt)));
    return { start, dauer: r2(ende - start) };
  }
  if (griff === 'rechts') return { start: e.start, dauer: r2(Math.max(MIN_DAUER, Math.min(gesamt - e.start, e.dauer + dt))) };
  return { start: r2(Math.max(0, Math.min(gesamt - e.dauer, e.start + dt))), dauer: e.dauer };
}

// Hintergrund abdunkeln (Feld abdunkeln, 0 bis 0.9): weich ein- und ausgeblendet, gleiche Regel wie in
// werkzeug/lib/endfassung.mjs. Die Personenmaske braucht es auch für die Ebene „hinter“.
export const freigestellt = (e) => e.ebene === 'hinter' || (e.abdunkeln ?? 0) > 0;
export const blendeAbdunkeln = (dauer) => Math.min(0.4, dauer / 4);
export function dunkelBei(e, t) {
  if (!(e.abdunkeln > 0) || !aktiv(e, t)) return 0;
  const lokal = t - e.start;
  const b = blendeAbdunkeln(e.dauer);
  return e.abdunkeln * Math.max(0, Math.min(1, lokal / b, (e.dauer - lokal) / b));
}

export const liveSchild = (n) => t(n === 1 ? 'Live aus {n} Komposition, nicht gerendert' : 'Live aus {n} Kompositionen, nicht gerendert', { n });

// Spieler für ein einzelnes <video> mit Ton. Zeitgeber statt requestAnimationFrame: rAF stand im
// Browser-Bereich der App still (Stufe 3).
export class AbnahmeSpieler {
  constructor({ video, beiZeit, beiStatus }) {
    this.video = video;
    this.beiZeit = beiZeit;
    this.beiStatus = beiStatus;
    this.uhr = null;
    this.ende = () => this.anhalten();
    video.addEventListener('ended', this.ende);
  }

  abspielen(rate = 1) {
    this.video.playbackRate = rate;
    this.video.play();
    clearInterval(this.uhr);
    this.uhr = setInterval(() => this.beiZeit(this.video.currentTime), 40);
    this.beiStatus(true);
  }

  anhalten() {
    this.video.pause();
    this.video.playbackRate = 1;
    clearInterval(this.uhr);
    this.uhr = null;
    this.beiZeit(this.video.currentTime);
    this.beiStatus(false);
  }

  springe(t) {
    this.video.currentTime = t;
    this.beiZeit(t);
  }

  vorwaerts() {
    this.abspielen(this.uhr ? Math.min(4, this.video.playbackRate * 2) : 1);
  }

  zurueckSpulen() {
    this.springe(Math.max(0, this.video.currentTime - 5));
  }

  setzeSegmente() {}

  schliessen() {
    clearInterval(this.uhr);
    this.video.removeEventListener('ended', this.ende);
  }
}
