// Schreibvorgänge mit demselben Schlüssel laufen im selben Prozess nacheinander (Server und Befehle).
const ketten = new Map();

export function nacheinander(schluessel, arbeit) {
  const vorher = ketten.get(schluessel) ?? Promise.resolve();
  const jetzt = vorher.catch(() => {}).then(arbeit);
  ketten.set(schluessel, jetzt);
  return jetzt;
}
