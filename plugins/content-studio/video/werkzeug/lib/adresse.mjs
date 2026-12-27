// Wo läuft das Studio gerade? Zuerst die gemeinsame Hülle (Tools/Studio), sonst das einzelne Studio.
const HUELLE = 'http://localhost:4560/video';
const EINZELN = 'http://localhost:4490';

const lebt = async (url) => {
  try {
    const a = await fetch(url, { signal: AbortSignal.timeout(1500) });
    return (await a.json()).studio === 'video-studio';
  } catch { return false; }
};

export async function studioAdresse({ hole = lebt } = {}) {
  for (const adresse of [HUELLE, EINZELN]) {
    if (await hole(`${adresse}/api/lebenszeichen`)) return { laeuft: true, adresse };
  }
  return { laeuft: false, adresse: EINZELN };
}
