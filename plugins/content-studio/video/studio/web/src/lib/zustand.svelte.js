import { meldungText, t } from './sprache.js';
import * as api from './api.js';
import { gesamtdauer, quelleZuSchnitt, schnittZuQuelle, segmente, segmentIndexBei } from './zeitachse.js';
import { kuerzeAnfang, kuerzeEnde, loeschen, teilen } from './schnitt-aktionen.js';
import { erstelleVerlauf } from './verlauf.js';
import { erstelleSpeicherer } from './speicherer.js';
import { sitzungMitPuls, verbindung as verbindungVon } from './verbindung.js';
import { ABNAHME_PHASEN, SCHNITT_AKTIONEN, abnehmenFrage, offeneMarker, verschiebbar } from './abnahme.js';

const PPS_MIN = 2;
const PPS_MAX = 400;
const BILD = 1 / 30;

export class Studio {
  projekt = $state(null);
  ordner = $state('');
  mitBoard = $state(false);
  schnitt = $state(null);
  woerter = $state([]);
  welle = $state(null);
  marker = $state([]);
  abspielkopf = $state(0);
  gewaehlt = $state(null);
  // Gewählter Baustein der Animation (Id aus einblendungen.json): bleibt gewählt, bis ein anderer gewählt, Esc gedrückt oder er gelöscht wird.
  einblendungGewaehlt = $state(null);
  spielt = $state(false);
  meldung = $state(null);
  chatOffen = $state(true);
  hilfeOffen = $state(false);
  pxProSekunde = $state(40);
  verlaufStand = $state({ zurueck: false, vor: false });
  chat = $state([]);
  sitzung = $state(null);
  jetzt = $state(Date.now());
  markerEntwurf = $state(null);
  einblendungen = $state([]);
  arbeitsvideo = $state(null);
  sounds = $state([]);
  // Phase Farbe: Looks aus looks/, Werte aus projekt.json, zuletzt gerechnetes Bild (Probe oder Bogen).
  looks = $state([]);
  lookGruppen = $state([]);
  farbe = $state(null);
  farbBild = $state(null);
  farbAnsicht = $state('probe');
  rechnet = $state('');
  // Ton-Phase, Klang: Hörprobe (vorher/nachher) und Messwerte.
  klangProbe = $state(null);
  klangMessung = $state(null);
  inAbnahme = $derived(ABNAHME_PHASEN.includes(this.projekt?.phase));
  // Zwischen Weitergeben und Abnahme arbeitet Claude (Arbeitsvideo, Einblendungen, Prüfung): der Schnitt ist gesperrt.
  beiClaude = $derived(['weitergegeben', 'animation', 'pruefung'].includes(this.projekt?.phase));
  verbindung = $derived(verbindungVon(this.sitzung, this.jetzt));

  segs = $derived(this.schnitt && this.projekt ? segmente(this.schnitt, this.projekt.dauer) : []);
  // In der Abnahme ist das Arbeitsvideo die Wahrheit (es kann von einem älteren Schnittstand sein).
  dauer = $derived(this.inAbnahme && this.arbeitsvideo ? this.arbeitsvideo.dauer : gesamtdauer(this.segs));
  quelle = $derived(schnittZuQuelle(this.segs, this.abspielkopf)?.quelle ?? null);
  zoomStufe = $derived(Math.log(this.pxProSekunde / PPS_MIN) / Math.log(PPS_MAX / PPS_MIN));

  constructor(id) {
    this.id = id;
    this.spieler = null;          // setzt die Vorschau (Aufgabe 9)
    this.zieht = false;           // Rand wird gerade gezogen: kein Neuladen von außen
    this.bestaetigt = null;       // letzter vom Server bestätigter Stand
    this.meldungsZeit = null;
    this.abmelden = () => {};
    this.verlauf = erstelleVerlauf();
    this.speicherer = erstelleSpeicherer({
      stand: () => $state.snapshot(this.schnitt),
      senden: (liste) => api.schreibeSchnitt(this.id, liste),
      beiErfolg: (neu, nochOffen) => {
        this.bestaetigt = neu;
        if (!nochOffen && !this.zieht) this.schnitt = neu;
      },
      beiKonflikt: (aktuell) => {
        // Eigenen Stand in den Verlauf, damit Rückgängig ihn zurückholt, ohne Claudes Fassung still zu überspringen.
        if (this.schnitt) this.verlauf.merke($state.snapshot(this.schnitt));
        this.schnitt = aktuell;
        this.bestaetigt = aktuell;
        this.stapel();
        this.melde(t('Der Schnitt wurde inzwischen von außen geändert (Claude). Neuer Stand geladen, deine letzte Änderung bitte wiederholen.'), 'warnung');
      },
      beiUngueltig: (probleme) => {
        this.schnitt = this.bestaetigt;
        this.melde(t('Nicht gespeichert: {fehler}', { fehler: meldungText(probleme[0]) }), 'warnung');
      },
      danach: () => this.pruefeAussen(),
    });
  }

  async laden() {
    const p = await api.ladeProjekt(this.id);
    if (!p.ok) {
      this.meldung = { text: meldungText(p.fehler) ?? t('Projekt nicht gefunden'), art: 'warnung' };
      return;
    }
    const s = await api.ladeSchnitt(this.id);
    this.ordner = p.ordner;
    this.mitBoard = Boolean(p.mitBoard);
    this.schnitt = s.schnittliste ?? null;
    this.bestaetigt = this.schnitt;
    this.speicherer.setzeVersion(this.schnitt?.version ?? 0);
    const [woerter, welle, marker] = await Promise.all([
      p.projekt.transkript?.woerter ? api.ladeDatei(this.id, p.projekt.transkript.woerter) : null,
      p.projekt.proxy?.wellenform ? api.ladeDatei(this.id, p.projekt.proxy.wellenform) : null,
      api.ladeDatei(this.id, 'marker.json'),
    ]);
    this.woerter = woerter?.woerter ?? [];
    this.welle = welle;
    this.marker = Array.isArray(marker) ? marker : [];
    await this.ladeAnimation();
    await this.ladeVerbindung();
    this.projekt = p.projekt;   // zuletzt: die Ansicht baut sich auf, sobald projekt gesetzt ist
    this.abmelden = api.beobachte(this.id, (datei) => this.dateiGeaendert(datei));
    this.uhr = setInterval(() => (this.jetzt = Date.now()), 10000);
  }

  async ladeAnimation() {
    const [liste, info, sounds] = await Promise.all([
      api.ladeDatei(this.id, 'einblendungen.json'),
      api.ladeDatei(this.id, 'animation/arbeitsvideo.json'),
      api.ladeDatei(this.id, 'sounds.json'),
    ]);
    this.sounds = Array.isArray(sounds) ? sounds : [];
    this.einblendungen = Array.isArray(liste) ? liste : [];
    this.arbeitsvideo = info;
  }

  schliessen() {
    this.abmelden();
    clearInterval(this.uhr);
    this.spieler?.anhalten();
  }

  async dateiGeaendert(datei) {
    if (datei === 'schnittliste.json') return this.pruefeAussen();
    if (datei === 'projekt.json') {
      const p = await api.ladeProjekt(this.id);
      // Erst Arbeitsvideo und Einblendungen, dann die Phase: die Abnahme baut sich mit beidem auf.
      if (p.ok) {
        await this.ladeAnimation();
        this.projekt = p.projekt;
      }
    }
    if (datei === 'einblendungen.json' || datei === 'sounds.json') return this.ladeAnimation();
    if (['chat.json', 'sitzung.json', 'lebenszeichen.json'].includes(datei)) return this.ladeVerbindung();
    if (datei === 'marker.json') {
      const m = await api.ladeDatei(this.id, 'marker.json');
      this.marker = Array.isArray(m) ? m : [];
    }
  }

  // Hat jemand anderes (Claude) die Schnittliste geschrieben? Dann neuen Stand übernehmen.
  // Der alte Stand kommt in den Verlauf, damit Rückgängig auch Claudes Änderung zurücknimmt.
  async pruefeAussen() {
    if (this.zieht || this.speicherer.laeuft) return;
    const s = await api.ladeSchnitt(this.id);
    if (!s.schnittliste || s.schnittliste.version === this.speicherer.version) return;
    if (this.zieht || this.speicherer.laeuft) return;
    if (this.schnitt) this.verlauf.merke($state.snapshot(this.schnitt));
    this.schnitt = s.schnittliste;
    this.bestaetigt = s.schnittliste;
    this.speicherer.setzeVersion(s.schnittliste.version);
    this.stapel();
    this.melde(t('Schnitt neu geladen: von außen geändert.'), 'info');
  }

  speichern() {
    this.speicherer.speichern().catch((f) => this.melde(t('Speichern fehlgeschlagen: {fehler}', { fehler: f.message }), 'warnung'));
  }

  aendern(neu) {
    if (!neu) return false;
    this.verlauf.merke($state.snapshot(this.schnitt));
    this.schnitt = neu;
    this.stapel();
    this.speichern();
    return true;
  }

  ziehenFertig(vorher) {
    this.zieht = false;
    if (JSON.stringify(vorher.clips) === JSON.stringify($state.snapshot(this.schnitt).clips)) return;
    this.verlauf.merke(vorher);
    this.stapel();
    this.speichern();
  }

  rueckgaengig() {
    const z = this.verlauf.zurueck($state.snapshot(this.schnitt));
    if (!z) return this.melde(t('Nichts mehr rückgängig zu machen.'), 'info');
    this.schnitt = z;
    this.stapel();
    this.speichern();
  }

  wiederholen() {
    const z = this.verlauf.vor($state.snapshot(this.schnitt));
    if (!z) return;
    this.schnitt = z;
    this.stapel();
    this.speichern();
  }

  async ladeVerbindung() {
    const [chat, sitzung, puls] = await Promise.all(['chat.json', 'sitzung.json', 'lebenszeichen.json'].map((d) => api.ladeDatei(this.id, d)));
    this.chat = Array.isArray(chat) ? chat : [];
    this.sitzung = sitzungMitPuls(sitzung, puls);
    this.jetzt = Date.now();
  }

  // Zusammenhang für Claude bei jeder Nachricht (Spezifikation E1). In der Abnahme zählt nur die Schnittzeit.
  zusammenhang() {
    if (this.inAbnahme) return { abspielkopf: this.abspielkopf, quelle: null, clip: null };
    const k = this.clipAmKopf();
    return { abspielkopf: this.abspielkopf, quelle: k?.quelle ?? null, clip: this.gewaehlt ?? k?.id ?? null };
  }

  async senden(text) {
    const r = await api.sendeEreignis(this.id, { art: 'chat', text, ...this.zusammenhang() });
    if (!r.ok) {
      this.melde(t('Nicht gesendet: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
      return false;
    }
    await this.ladeVerbindung();
    return true;
  }

  async ladeFarbe() {
    const r = await api.aendereFarbe(this.id, { aktion: 'liste' });
    if (!r.ok) return this.melde(t('Looks nicht geladen: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    this.looks = r.looks;
    this.lookGruppen = r.gruppen ?? [];
    this.farbe = r.farbe;
  }

  async farbeSetzen(werte) {
    const r = await api.aendereFarbe(this.id, { aktion: 'setzen', ...werte });
    if (!r.ok) return this.melde(t('Farbe nicht gespeichert: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    this.farbe = r.farbe;
    this.projekt = { ...this.projekt, farbe: r.farbe };
    if (this.farbAnsicht !== 'probe') this.farbAnsicht = 'probe';
    await this.farbProbe();
  }

  // Ein Bild zur Zeit: neue Anfragen während des Rechnens laufen danach einmal mit dem neuesten Stand.
  async farbRechnen(aktion, daten) {
    if (this.rechnet) { this.nochmal = [aktion, daten]; return; }
    this.rechnet = aktion;
    const r = await api.aendereFarbe(this.id, { aktion, ...daten });
    this.rechnet = '';
    if (!r.ok) this.melde(t(aktion === 'bogen' ? 'Bogen nicht gerechnet: {fehler}' : 'Probe nicht gerechnet: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    else this.farbBild = { art: aktion, url: `${api.dateiUrl(this.id, r.datei)}?t=${r.stand}`, zeilen: r.zeilen ?? null, bei: r.bei ?? null };
    if (this.nochmal) { const [a, d] = this.nochmal; this.nochmal = null; await this.farbRechnen(a, d); }
  }

  farbProbe() { return this.farbRechnen('probe', { bei: this.abspielkopf }); }
  // Bogen für das Paket des gewählten Looks (alle Looks auf einmal wären bei großen Paketen zu viel).
  farbBogen() {
    this.farbAnsicht = 'bogen';
    const gruppe = this.lookGruppen.find((g) => g.looks.some((l) => l.id === this.farbe?.look)) ?? this.lookGruppen[0];
    const looks = gruppe ? gruppe.looks.map((l) => l.id).join(',') : undefined;
    return this.farbRechnen('bogen', { staerke: this.farbe?.staerke ?? 1, looks });
  }

  async klangSetzen(klang) {
    const r = await api.aendereKlang(this.id, { aktion: 'setzen', klang });
    if (!r.ok) return this.melde(t('Klang nicht gespeichert: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    const projekt = { ...this.projekt };
    if (r.klang) projekt.klang = r.klang; else delete projekt.klang;
    this.projekt = projekt;
    this.klangProbe = null;
  }

  async alsMarkenStandard(feld) {
    if (!confirm(t(feld === 'farbe' ? 'Diese Farbe als Standard für die Marke {marke} speichern? Neue Videos der Marke starten dann damit.'
      : 'Diesen Klang als Standard für die Marke {marke} speichern? Neue Videos der Marke starten dann damit.', { marke: this.projekt.marke }))) return;
    const r = await (feld === 'farbe' ? api.aendereFarbe : api.aendereKlang)(this.id, { aktion: 'alsStandard' });
    this.melde(r.ok ? t('Als Standard für {marke} gespeichert.', { marke: r.marke }) : t('Nicht gespeichert: {fehler}', { fehler: meldungText(r.fehler) }), r.ok ? 'info' : 'warnung');
  }

  async klangRechnen(aktion) {
    this.spieler?.anhalten();
    this.rechnet = aktion;
    const r = await api.aendereKlang(this.id, aktion === 'probe' ? { aktion, bei: this.abspielkopf, dauer: 20 } : { aktion });
    this.rechnet = '';
    if (!r.ok) return this.melde(t('Nicht gerechnet: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    if (aktion === 'probe') this.klangProbe = { vorher: `${api.dateiUrl(this.id, r.vorher)}?t=${r.stand}`, nachher: `${api.dateiUrl(this.id, r.nachher)}?t=${r.stand}`, bei: r.bei };
    else this.klangMessung = r;
  }

  async weitergeben() {
    if (!confirm(t('Feinschnitt weitergeben? Claude rendert daraus das Arbeitsvideo und baut die Animationen.'))) return;
    const r = await api.sendeEreignis(this.id, { art: 'weitergeben', ...this.zusammenhang() });
    if (!r.ok) return this.melde(t('Nicht weitergegeben: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    await this.ladeVerbindung();
    this.melde(this.verbindung.verbunden
      ? t('Weitergegeben. Claude ist informiert.')
      : t('Weitergegeben. Claude ist gerade nicht verbunden und sieht es beim nächsten Lauschen.'), 'info');
  }

  async feedbackSpeichern() {
    const n = this.projekt.entwurf;
    const nachbessern = this.projekt.phase === 'fertig';
    const r = await api.sendeEreignis(this.id, { art: 'feedback', ...this.zusammenhang() });
    if (!r.ok) return this.melde(r.hinweis ? `${meldungText(r.fehler)}. ${meldungText(r.hinweis)}` : meldungText(r.fehler), 'warnung');
    await this.ladeVerbindung();
    if (nachbessern) this.projekt = { ...this.projekt, phase: 'abnahme' };
    this.melde(n ? t('Feedback zu V{n} gespeichert. Claude baut V{naechste}.', { n, naechste: n + 1 }) : t('Feedback gespeichert. Claude baut den nächsten Entwurf.'), 'info');
  }

  async zurueckInAbnahme() {
    const r = await api.sendeEreignis(this.id, { art: 'nachbessern', ...this.zusammenhang() });
    if (!r.ok) return this.melde(t('Nicht zurückgesetzt: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    this.projekt = { ...this.projekt, phase: 'abnahme' };
    await this.ladeVerbindung();
    this.melde(t('Zurück in der Abnahme. Zum Verschieben auf „Animation“ oder „Ton“ klicken, sonst „Rendern“.'), 'info');
  }

  // Zwischen den Entwurfsphasen Animation (anordnen), Ton und Abnahme wechseln.
  async wechslePhase(ziel) {
    this.spieler?.anhalten();
    const r = await api.wechslePhase(this.id, ziel);
    if (!r.ok) return this.melde(t('Nicht gewechselt: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    this.projekt = r.projekt ?? { ...this.projekt, phase: r.phase };
  }

  async zurueckInFeinschnitt() {
    const frage = this.beiClaude
      ? t('Claude arbeitet gerade an diesem Stand. Trotzdem zurück in den Feinschnitt?')
      : t('Zurück in den Feinschnitt? Die Einblendungen bleiben erhalten; nach dem Weitergeben passt Claude sie an den neuen Schnitt an.');
    if (!confirm(frage)) return;
    const r = await api.sendeEreignis(this.id, { art: 'feinschnitt', ...this.zusammenhang() });
    if (!r.ok) return this.melde(t('Nicht zurückgesetzt: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    await this.laden();
    await this.ladeVerbindung();
    this.melde(t('Zurück im Feinschnitt. Nach dem Schneiden wieder weitergeben.'), 'info');
  }

  async abnehmen() {
    const n = this.projekt.entwurf;
    if (!confirm(abnehmenFrage(n, offeneMarker(this.marker, n).length))) return;
    const r = await api.sendeEreignis(this.id, { art: 'abnehmen', ...this.zusammenhang() });
    if (!r.ok) return this.melde(t('Nicht abgenommen: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
    await this.ladeVerbindung();
    this.melde(n ? t('Entwurf {n} abgenommen. Claude rendert jetzt.', { n }) : t('Entwurf abgenommen. Claude rendert jetzt.'), 'info');
  }

  markerBeginnen() {
    this.spieler?.anhalten();
    this.markerEntwurf = { zeit: this.inAbnahme ? this.abspielkopf : (this.quelle ?? 0), abspielkopf: this.abspielkopf };
  }

  markerAbbrechen() {
    this.markerEntwurf = null;
  }

  async markerSpeichern(text) {
    if (!this.markerEntwurf || !text.trim()) return false;
    const r = await api.setzeMarker(this.id, { zeit: this.markerEntwurf.zeit, text, ...this.zusammenhang() });
    if (!r.ok) {
      this.melde(t('Marker nicht gespeichert: {fehler}', { fehler: meldungText(r.fehler) }), 'warnung');
      return false;
    }
    this.markerEntwurf = null;
    this.marker = [...this.marker.filter((m) => m.id !== r.marker.id), r.marker];
    return true;
  }
  stapel() {
    this.verlaufStand = { zurueck: this.verlauf.kannZurueck, vor: this.verlauf.kannVor };
  }

  melde(text, art = 'info') {
    this.meldung = { text, art };
    clearTimeout(this.meldungsZeit);
    this.meldungsZeit = setTimeout(() => (this.meldung = null), art === 'warnung' ? 8000 : 4000);
  }

  springe(t) {
    const ziel = Math.max(0, Math.min(t, this.dauer));
    this.abspielkopf = ziel;
    this.spieler?.springe(ziel);
  }

  umschalten() {
    if (this.spielt) this.spieler?.anhalten();
    else this.spieler?.abspielen(1);
  }

  bild(richtung) {
    this.spieler?.anhalten();
    this.springe(this.abspielkopf + richtung * BILD);
  }

  clipSprung(richtung) {
    const i = segmentIndexBei(this.segs, this.abspielkopf);
    if (i < 0) return;
    if (richtung < 0 && this.abspielkopf - this.segs[i].start > 0.3) return this.springe(this.segs[i].start);
    const j = Math.max(0, Math.min(this.segs.length - 1, i + richtung));
    this.springe(this.segs[j].start);
  }

  zoom(faktor) {
    this.pxProSekunde = Math.max(PPS_MIN, Math.min(PPS_MAX, this.pxProSekunde * faktor));
  }

  setzeZoomStufe(s) {
    this.pxProSekunde = PPS_MIN * (PPS_MAX / PPS_MIN) ** Math.max(0, Math.min(1, s));
  }

  clipAmKopf() {
    const r = schnittZuQuelle(this.segs, this.abspielkopf);
    return r ? { id: this.segs[r.index].id, quelle: r.quelle } : null;
  }

  // Werkzeug anwenden und den Abspielkopf auf derselben Stelle im Inhalt halten.
  werkzeug(neu, sonst) {
    if (!neu) return this.melde(sonst, 'info');
    const q = this.clipAmKopf()?.quelle;
    this.aendern(neu);
    if (q !== undefined) this.springe(quelleZuSchnitt(this.segs, q) ?? this.abspielkopf);
  }

  async einblendungLoeschen() {
    const e = this.einblendungen.find((x) => x.id === this.einblendungGewaehlt);
    if (!e) { this.einblendungGewaehlt = null; return; }
    if (this.projekt.phase !== 'anordnen') return this.melde(t('Bausteine lassen sich nur in der Phase Animation löschen.'), 'info');
    if (!verschiebbar(e)) return this.melde(t('{name} steckt im Arbeitsvideo. Zum Entfernen Claude im Chat bitten.', { name: e.baustein ?? e.name }), 'info');
    if (!confirm(t('Baustein „{name}“ ({id}) löschen? Das lässt sich nicht rückgängig machen.', { name: e.baustein ?? e.name, id: e.id }))) return;
    const a = await api.aendereEinblendung(this.id, { aktion: 'entfernen', id: e.id });
    if (!a.ok) return this.melde(meldungText(a.fehler) ?? t('Löschen ging nicht'), 'warnung');
    this.einblendungGewaehlt = null;
    await this.ladeAnimation();
    this.melde(t('{name} gelöscht.', { name: e.baustein ?? e.name }), 'info');
  }

  taste(aktion) {
    if (aktion === 'hilfe') { this.hilfeOffen = !this.hilfeOffen; return; }
    if (aktion === 'marker') return this.markerBeginnen();
    if (aktion === 'abwaehlen') { this.einblendungGewaehlt = null; return; }
    if (this.inAbnahme && aktion === 'loeschen' && this.einblendungGewaehlt) return this.einblendungLoeschen();
    if (this.inAbnahme && SCHNITT_AKTIONEN.includes(aktion)) {
      return this.melde(t('In der Abnahme steht der Schnitt fest. Wünsche bitte als Marker (M).'), 'info');
    }
    if (!this.schnitt) return this.melde(t('Noch kein Schnitt angelegt.'), 'info');
    const k = this.clipAmKopf();
    switch (aktion) {
      case 'abspielen': return this.umschalten();
      case 'halt': return this.spieler?.anhalten();
      case 'vorwaerts': return this.spieler?.vorwaerts();
      case 'rueckwaerts': return this.spieler?.zurueckSpulen();
      case 'bildVor': return this.bild(1);
      case 'bildZurueck': return this.bild(-1);
      case 'teilen':
        return this.werkzeug(k && teilen(this.schnitt, k.id, k.quelle), t('Teilen geht nur im Inhalt eines Clips, mindestens 0,1 s vom Rand entfernt.'));
      case 'kuerzeAnfang':
        return this.werkzeug(k && kuerzeAnfang(this.schnitt, k.id, k.quelle), t('Q kürzt den Clip unter dem Abspielkopf bis hierher; der Abspielkopf steht gerade nicht im Inhalt eines Clips.'));
      case 'kuerzeEnde':
        return this.werkzeug(k && kuerzeEnde(this.schnitt, k.id, k.quelle), t('W kürzt den Clip unter dem Abspielkopf ab hier; der Abspielkopf steht gerade nicht im Inhalt eines Clips.'));
      case 'loeschen': {
        const ziel = this.gewaehlt ?? k?.id;
        const neu = ziel ? loeschen(this.schnitt, ziel) : null;
        if (neu) this.gewaehlt = null;
        return this.werkzeug(neu, t('Kein Clip gewählt.'));
      }
      case 'rueckgaengig': return this.rueckgaengig();
      case 'wiederholen': return this.wiederholen();
      default: return undefined;
    }
  }
}
