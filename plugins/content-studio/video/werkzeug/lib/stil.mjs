// Vorschlag nach docs/video-stil.md, „Wo Stile liegen“. Reine Bildschirmaufnahme hat noch keinen Stil: null,
// dann fragt der Skill nach.
export function stilVorschlag(spuren, format = '16:9') {
  const mitBild = spuren.filter((s) => s.video);
  const namen = mitBild.map((s) => s.name);
  if (namen.includes('bildschirm') && namen.includes('kamera')) return 'screencast-kreis';
  const kamera = mitBild.find((s) => s.name === 'kamera');
  if (kamera) return format === '9:16' || kamera.video.hochformat ? 'reel' : 'sprecher';
  // Nur Bildschirm: im Querformat der Stil nur-bildschirm, im Hochformat reel-ohne-gesicht.
  if (namen.includes('bildschirm')) return format === '9:16' ? 'reel-ohne-gesicht' : 'nur-bildschirm';
  return null;
}

// Ohne --format: 9:16, wenn alle Videospuren hochkant sind (Handy), sonst 16:9. Ein Wunsch geht immer vor.
export function formatVorschlag(spuren, wunsch) {
  if (wunsch) return wunsch;
  const videos = spuren.filter((s) => s.video);
  return videos.length && videos.every((s) => s.video.hochformat) ? '9:16' : '16:9';
}
