export class WerkzeugFehler extends Error {
  constructor(meldung, { code = 1, hinweis = null, art = null } = {}) {
    super(meldung);
    this.name = 'WerkzeugFehler';
    this.code = code;
    this.hinweis = hinweis;
    this.art = art;
  }
}

export function zeile(objekt) {
  return JSON.stringify(objekt) + '\n';
}
