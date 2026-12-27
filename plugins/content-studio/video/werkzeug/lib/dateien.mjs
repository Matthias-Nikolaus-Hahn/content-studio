import path from 'node:path';
import { access, mkdir, readFile, rename, writeFile } from 'node:fs/promises';

export async function schreibeJson(datei, daten) {
  await mkdir(path.dirname(datei), { recursive: true });
  const tmp = `${datei}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify(daten, null, 2) + '\n', 'utf8');
  await rename(tmp, datei);
}

export async function leseJson(datei) {
  return JSON.parse(await readFile(datei, 'utf8'));
}

export async function existiert(pfad) {
  try {
    await access(pfad);
    return true;
  } catch {
    return false;
  }
}
