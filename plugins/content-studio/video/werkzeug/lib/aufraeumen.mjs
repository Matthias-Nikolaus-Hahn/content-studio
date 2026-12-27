// Aufräumen nach dem fertigen Video (Spezifikation E2): Neu erzeugbares löschen, Rohmaterial verschieben oder löschen.
// Export, Schnittliste, Transkript, Einblendungen, Chat und Marker bleiben immer.
import path from 'node:path';
import { cp, mkdir, readdir, rename, rm, stat } from 'node:fs/promises';

export const NEU_ERZEUGBAR = [
  'proxy', 'render/einblendungen', 'render/ansicht', 'render/verify', 'render/endfassung-roh.mov',
  'animation/assets/schnitt.mp4', 'animation/.hyperframes',
];

export async function groesse(pfad) {
  let s;
  try {
    s = await stat(pfad);
  } catch {
    return 0;
  }
  if (!s.isDirectory()) return s.size;
  let summe = 0;
  for (const name of await readdir(pfad)) summe += await groesse(path.join(pfad, name));
  return summe;
}

export async function aufraeumPlan(ordner, { nach = null, quelleLoeschen = false } = {}) {
  const schritte = [];
  for (const rel of NEU_ERZEUGBAR) {
    const bytes = await groesse(path.join(ordner, rel));
    if (bytes) schritte.push({ pfad: rel, bytes, art: 'loeschen' });
  }
  const quelle = await groesse(path.join(ordner, 'quelle'));
  if (quelle && nach) schritte.push({ pfad: 'quelle', bytes: quelle, art: 'verschieben', nach: path.join(path.resolve(nach), path.basename(ordner), 'quelle') });
  if (quelle && quelleLoeschen) schritte.push({ pfad: 'quelle', bytes: quelle, art: 'loeschen' });
  return schritte;
}

// Umbenennen geht nur auf derselben Platte; sonst kopieren und danach löschen.
export async function verschiebe(von, nach) {
  await mkdir(path.dirname(nach), { recursive: true });
  try {
    await rename(von, nach);
  } catch (fehler) {
    if (fehler.code !== 'EXDEV') throw fehler;
    await cp(von, nach, { recursive: true });
    await rm(von, { recursive: true, force: true });
  }
}
