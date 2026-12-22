// Aubergine CTAs: the ribbon end is sized from the real button height (--h).
// Touch screens (no hover) keep the plain pill: the ribbon only shows on real mouse hover (Dean 30.10 23:11).
(() => {
  const btns = [...document.querySelectorAll('.v5 .btn-signal, .btn-solid')];
  const size = () => btns.forEach(b => { const h = b.offsetHeight; if (h) b.style.setProperty('--h', h + 'px'); });
  size(); addEventListener('resize', size, { passive: true }); addEventListener('load', size);
})();
