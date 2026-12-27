// Schickt den Schnitt an den Server. Läuft schon eine Anfrage, wird nur vermerkt, dass danach noch
// einmal gespeichert werden muss; dann geht der dann neueste Stand mit der frisch bestätigten Version raus.
// So meldet das Studio nie einen Konflikt gegen sich selbst (Review Focus 5).
export function erstelleSpeicherer({ stand, senden, beiErfolg, beiKonflikt, beiUngueltig, danach = () => {} }) {
  let laeuft = false;
  let nochmal = false;
  let version = 0;
  return {
    setzeVersion(v) { version = v; },
    get version() { return version; },
    get laeuft() { return laeuft; },
    async speichern() {
      if (laeuft) { nochmal = true; return; }
      laeuft = true;
      try {
        do {
          nochmal = false;
          const antwort = await senden({ ...stand(), version });
          if (antwort.status === 200) {
            version = antwort.schnittliste.version;
            beiErfolg(antwort.schnittliste, nochmal);
          } else if (antwort.status === 409) {
            nochmal = false;
            version = antwort.aktuell?.version ?? version;
            beiKonflikt(antwort.aktuell);
          } else {
            nochmal = false;
            beiUngueltig(antwort.probleme?.length ? antwort.probleme : [antwort.fehler ?? `HTTP ${antwort.status}`]);
          }
        } while (nochmal);
      } finally {
        laeuft = false;
        danach();
      }
    },
  };
}
