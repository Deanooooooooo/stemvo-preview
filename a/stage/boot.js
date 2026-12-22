// Loads the 3D scene only when it can run; anything that fails falls back to the still version.
const html = document.documentElement;
if (html.classList.contains('rb-live')) import('./ribbon.js').catch(e => { console.warn('ribbon scene off', e); html.classList.remove('rb-live', 'rb-ready'); still(); });
else still();
function still() {
  // the greetings still play on a tap
  const a = new Audio(); let on = null; const player = document.getElementById('player');
  const stop = () => { a.pause(); on?.classList.remove('is-playing'); on = null; };
  a.addEventListener('ended', stop); player?.addEventListener('play', stop);
  document.querySelectorAll('[data-hear]').forEach(b => b.addEventListener('click', () => { const again = on === b; stop(); if (again) return; player?.pause(); on = b; b.classList.add('is-playing'); a.src = `audio/greet2-${b.dataset.hear}.mp3`; a.play().catch(stop); }));
}
