// Unter der Hülle liegt das Studio in einem Unterordner (basis, zum Beispiel „/content“). Gespeichert wird immer ohne
// basis; sie kommt erst beim Ausliefern dazu und wird beim Zurücklesen einer Seite wieder entfernt.
// Claude Design schreibt Adressen auch mit ', &quot; oder in srcset (nach einem Komma).
const STELLE = /(["'(=]\s*|&quot;|&#39;|,\s*)\/(marke|stueck)\//g;
export const mitBasis = (text, basis) => (basis ? text.replace(STELLE, (_, vorne, art) => `${vorne}${basis}/${art}/`) : text);
export const ohneBasis = (text, basis) => (basis ? text.split(`${basis}/marke/`).join('/marke/').split(`${basis}/stueck/`).join('/stueck/') : text);
