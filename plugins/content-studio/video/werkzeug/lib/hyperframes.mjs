// HyperFrames aus der Umgebung (node_modules des Studios, in der Kundenfassung ~/.video-studio/umgebung).
import path from 'node:path';
import { existiert } from './dateien.mjs';
import { umgebungOrdner } from './einstellungen.mjs';
import { laufen } from './programme.mjs';

export const HYPERFRAMES = path.join(umgebungOrdner(), 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs');

// Das Chrome, mit dem HyperFrames rendert: ein eigenes unter ~/.cache/hyperframes oder das installierte. Sonst null.
export async function hyperframesChrome() {
  const aus = await laufen(process.execPath, [HYPERFRAMES, 'browser', 'path']).catch(() => null);
  const pfad = aus?.stdout.trim().split(/\r?\n/).at(-1)?.trim();
  return pfad && path.isAbsolute(pfad) && (await existiert(pfad)) ? pfad : null;
}
