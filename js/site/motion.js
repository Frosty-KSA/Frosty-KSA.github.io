// Scroll-driven motion for direction A. Everything degrades to a static page when reduced motion is on.
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Fade-up reveal when elements enter the viewport. */
export function initReveal(root = document) {
  const els = [...root.querySelectorAll('.reveal')];
  if (reduceMotion() || !('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }), { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
  els.forEach((e) => io.observe(e));
}

/** Split text into letters for the hero entrance; screen readers get the whole word from a hidden copy. */
export function splitLetters(el, delayStart = 0) {
  const word = el.textContent;
  const label = document.createElement('span');
  label.className = 'sr-only'; label.textContent = word;
  el.replaceChildren(label, ...[...word].map((c, i) => {
    const s = document.createElement('span');
    s.className = 'ch'; s.setAttribute('aria-hidden', 'true'); s.textContent = c === ' ' ? ' ' : c;
    s.style.transitionDelay = `${delayStart + i * 32}ms`;
    return s;
  }));
}

/** Count numbers up when they become visible (only plain numbers like "3" or "50.8"). */
export function initCountUp(root = document) {
  const els = [...root.querySelectorAll('[data-count]')];
  if (reduceMotion()) return;
  const run = (el) => {
    const end = parseFloat(el.dataset.count);
    const dec = (el.dataset.count.split('.')[1] || '').length;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 1300);
      el.textContent = (end * (1 - (1 - k) ** 3)).toFixed(dec);
      if (k < 1) requestAnimationFrame(step); else el.textContent = el.dataset.count;
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { run(e.target); io.unobserve(e.target); }
  }), { threshold: 0.6 });
  els.forEach((e) => io.observe(e));
}

// ---- telemetry traces (deterministic pseudo-random "lap" signals) ----
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
export function tracePath(seed, base, amp, n = 90) {
  const r = rng(seed); let v = base; const pts = [];
  for (let i = 0; i <= n; i++) {
    v += (r() - 0.5) * amp; v = Math.max(80, Math.min(820, v));
    if (r() > 0.93) v = base + (r() - 0.5) * amp * 6; // braking-zone spike
    pts.push(`${(i / n * 1600).toFixed(1)},${v.toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}

/** One rAF loop for scroll-linked effects. Each effect: fn(scrollY, viewportHeight, velocity). */
const effects = new Set();
let running = false; let lastY = 0; let vel = 0;
export function onScrollFrame(fn) {
  effects.add(fn);
  if (!running) { running = true; lastY = scrollY; requestAnimationFrame(loop); }
  return () => effects.delete(fn);
}
function loop() {
  const y = scrollY;
  vel = vel * 0.85 + (y - lastY) * 0.15; lastY = y;
  for (const fn of effects) { try { fn(y, innerHeight, vel); } catch (e) { console.error(e); effects.delete(fn); } }
  if (effects.size) requestAnimationFrame(loop); else running = false;
}
