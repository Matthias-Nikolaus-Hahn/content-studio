import { gebiet, t } from './sprache.js';
// Aufs Projektboard: Was hochgeladen werden darf, entscheiden Server und Oberfläche mit derselben Regel.
// Hoch geht nur ein gerendertes Video. Ein Entwurf existiert nur live im Studio.
export const BOARD_PHASEN = ['abnahme', 'fertig'];

export function boardStand(projekt) {
  const e = projekt?.endfassung;
  if (!e?.datei) return { bereit: false, grund: t('Erst rendern: Aufs Projektboard geht nur das fertige Video, ein Entwurf existiert nur hier im Studio.') };
  if (projekt.phase !== 'fertig' && (e.entwurf ?? null) !== (projekt.entwurf ?? null)) {
    return { bereit: false, grund: t('Erst rendern: Das gerenderte Video zeigt noch Entwurf {alt}, im Studio liegt Entwurf {neu}.', { alt: e.entwurf ?? '?', neu: projekt.entwurf ?? '?' }) };
  }
  return { bereit: true, grund: null };
}

// Der neueste Vermerk „Auf dem Board: Content V3“ (projekt.board ist eine Liste, das Neueste hinten).
export const boardVermerk = (projekt) => projekt?.board?.at(-1) ?? null;

export const datumText = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(gebiet, { day: '2-digit', month: '2-digit', year: 'numeric' });
};
