import { einstellungsPfad, einstellungenVorhanden } from '../lib/einstellungen.mjs';

export async function ausfuehren({ einstellungen }) {
  return {
    datei: einstellungsPfad(),
    vorhanden: await einstellungenVorhanden(),
    einstellungen,
  };
}
