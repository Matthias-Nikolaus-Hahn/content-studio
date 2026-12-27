// Rückgängig und Wiederholen im Studio. Jeder Stand ist zusätzlich auf der Platte in verlauf/ gesichert
// (Aufgabe 1); dieser Stapel ist nur der schnelle Weg innerhalb einer Sitzung im Browser.
export function erstelleVerlauf(max = 100) {
  let zurueckStapel = [];
  let vorStapel = [];
  return {
    merke(zustand) {
      zurueckStapel.push(zustand);
      if (zurueckStapel.length > max) zurueckStapel.shift();
      vorStapel = [];
    },
    zurueck(aktuell) {
      const z = zurueckStapel.pop();
      if (z === undefined) return null;
      vorStapel.push(aktuell);
      return z;
    },
    vor(aktuell) {
      const z = vorStapel.pop();
      if (z === undefined) return null;
      zurueckStapel.push(aktuell);
      return z;
    },
    leeren() { zurueckStapel = []; vorStapel = []; },
    get kannZurueck() { return zurueckStapel.length > 0; },
    get kannVor() { return vorStapel.length > 0; },
  };
}
