// Runs before first paint (classic, render-blocking, tiny) so the page never flashes the wrong theme.
(function () {
  var d = document.documentElement;
  var saved = null, fallback = null;
  try { saved = localStorage.getItem('theme'); fallback = localStorage.getItem('themeDefault'); } catch (e) { /* private mode */ }
  var mode = saved || (fallback && fallback !== 'system' ? fallback : null) ||
    (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  d.dataset.theme = mode;
  d.classList.add('js');
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) d.classList.add('reduce-motion');
})();
