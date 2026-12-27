// Standardwerte für Farbe und Klang aus dem Markenprofil (profil.json: "farbe", "klang").
// Ins Projekt kopiert, wenn es dort noch nichts gibt; so sieht man sie im Studio und kann sie je Video ändern.
import path from 'node:path';
import { WerkzeugFehler } from './ausgabe.mjs';
import { schreibeJson } from './dateien.mjs';
import { leseProfil, markenOrdner } from './marke.mjs';
import { leseProjekt, schreibeProjekt } from './projekt.mjs';

export const STANDARD_FELDER = ['farbe', 'klang'];

export async function markenStandard(ordner, felder = STANDARD_FELDER, marken = markenOrdner()) {
  const projekt = await leseProjekt(ordner);
  if (!projekt.marke) return [];
  const profil = await leseProfil(projekt.marke, marken).catch(() => null);
  const neu = felder.filter((f) => projekt[f] === undefined && profil?.[f]);
  if (!neu.length) return [];
  for (const f of neu) projekt[f] = structuredClone(profil[f]);
  await schreibeProjekt(ordner, projekt);
  return neu;
}

export async function alsMarkenStandard(ordner, feld, marken = markenOrdner()) {
  if (!STANDARD_FELDER.includes(feld)) throw new WerkzeugFehler(`Kein Standardfeld: ${feld}`, { code: 2 });
  const projekt = await leseProjekt(ordner);
  if (!projekt.marke) throw new WerkzeugFehler('Projekt hat keine Marke', { code: 2 });
  const profil = await leseProfil(projekt.marke, marken);
  if (projekt[feld]) profil[feld] = structuredClone(projekt[feld]);
  else delete profil[feld];
  await schreibeJson(path.join(marken, projekt.marke, 'profil.json'), profil);
  return { marke: projekt.marke, [feld]: profil[feld] ?? null };
}
