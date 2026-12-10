// Mockup A — Telemetry. Throwaway prototype; real site will be modular.
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Theme toggle
$('#themeBtn').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  localStorage.setItem('mockup-theme', t);
});

// Split hero lines into letters (aria-label keeps the word readable)
$$('[data-split]').forEach((el) => {
  const word = el.textContent;
  el.setAttribute('aria-label', word);
  el.innerHTML = [...word].map((c, i) => `<span class="ch" aria-hidden="true" style="transition-delay:${i * 35}ms">${c}</span>`).join('');
});
requestAnimationFrame(() => $('.hero').classList.add('is-in'));

// Reveal on scroll
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } });
}, { threshold: 0.15 });
$$('.reveal').forEach((el) => io.observe(el));

// Count-up numbers
function countUp(el) {
  const end = parseFloat(el.dataset.count); const dec = +(el.dataset.dec || 0);
  if (reduce) { el.textContent = end.toFixed(dec); return; }
  const t0 = performance.now(); const dur = 1400;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur); const e = 1 - Math.pow(1 - k, 3);
    el.textContent = (end * e).toFixed(dec);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
$$('[data-count]').forEach(countUp);

// Telemetry traces: deterministic pseudo-random "lap" signals
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
function trace(seed, base, amp, n = 90) {
  const r = rng(seed); let v = base; const pts = [];
  for (let i = 0; i <= n; i++) {
    v += (r() - 0.5) * amp; v = Math.max(80, Math.min(820, v));
    if (r() > 0.93) v = base + (r() - 0.5) * amp * 6; // braking zone spike
    pts.push(`${(i / n * 1600).toFixed(1)},${v.toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}
const paths = [['#trSpd', 7, 330, 90], ['#trThr', 19, 560, 140], ['#trBrk', 31, 700, 60]];
paths.forEach(([id, s, b, a]) => {
  const p = $(id); p.setAttribute('d', trace(s, b, a));
  const len = p.getTotalLength(); p.style.strokeDasharray = id === '#trBrk' ? '4 6' : `${len}`;
  p.dataset.len = len;
});

// Scroll-driven effects in one rAF loop
const lap = $('#lap'); const track = $('#track'); const fill = $('#lapFill'); const sectorNo = $('#sectorNo');
const marquee = $('#marquee'); const lapNo = $('#lapNo'); const lapc = $('.lapc');
const sections = $$('[data-lap]');
let mqX = 0; let lastY = scrollY; let vel = 0;

function frame() {
  const y = scrollY; const vh = innerHeight;
  // Hero traces draw out with scroll (a full trace is visible at top, then "laps" away)
  const heroK = Math.min(1, y / vh);
  ['#trSpd', '#trThr'].forEach((id, i) => {
    const p = $(id); const len = +p.dataset.len;
    p.style.strokeDashoffset = reduce ? 0 : (len * (heroK * (i ? 0.7 : 1))).toFixed(0);
  });

  // Pinned horizontal track
  if (!reduce) {
    const r = lap.getBoundingClientRect();
    const total = lap.offsetHeight - vh;
    const k = Math.min(1, Math.max(0, -r.top / total));
    const max = track.scrollWidth - innerWidth;
    track.style.transform = `translate3d(${(-k * max).toFixed(1)}px,0,0)`;
    fill.style.width = `${k * 100}%`;
    sectorNo.textContent = Math.min(4, 1 + Math.floor(k * 4));
  }

  // Marquee speeds up with scroll velocity
  vel = vel * 0.9 + (y - lastY) * 0.1; lastY = y;
  if (!reduce) {
    mqX -= 0.6 + Math.abs(vel) * 0.25;
    const w = marquee.scrollWidth / 2; if (-mqX > w) mqX += w;
    marquee.style.transform = `translate3d(${mqX.toFixed(1)}px,0,0)`;
  }

  // Lap counter
  let cur = sections[0];
  for (const s of sections) if (s.getBoundingClientRect().top < vh * 0.5) cur = s;
  lapNo.textContent = cur.dataset.lap;
  lapc.classList.toggle('is-on', y > vh * 0.6);

  requestAnimationFrame(frame);
}
// Duplicate marquee content for seamless loop
marquee.insertAdjacentHTML('beforeend', `<span style="display:contents" aria-hidden="true">${marquee.innerHTML}</span>`);
requestAnimationFrame(frame);
