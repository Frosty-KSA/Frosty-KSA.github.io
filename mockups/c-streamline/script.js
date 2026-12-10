// Mockup C — Streamline. Throwaway prototype; real site will be modular.
// Hero = real potential flow around a Joukowski airfoil (Kutta condition applied).
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let colors = {};
const readColors = () => {
  const cs = getComputedStyle(document.documentElement);
  colors = { bg: cs.getPropertyValue('--bg').trim(), panel: cs.getPropertyValue('--panel').trim(),
    accent: cs.getPropertyValue('--accent').trim(), flow: cs.getPropertyValue('--flow').trim(), dim: cs.getPropertyValue('--flow-dim').trim() };
};
readColors();

$('#themeBtn').addEventListener('click', () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t; localStorage.setItem('mockup-theme', t);
  readColors(); clearCanvas(); if (reduce) drawStatic();
});

// Wake-wipe reveals. A fully clipped element never "intersects" in Chrome,
// so we observe the unclipped parent and reveal its wipe children in sequence.
const io = new IntersectionObserver((es) => es.forEach((e) => {
  if (!e.isIntersecting) return;
  const groups = '.grid, .taps';
  $$('[data-wipe], .wipe', e.target).filter((el) => {
    const g = el.closest(groups); return !g || g === e.target; // groups reveal on their own
  }).forEach((el, i) => {
    el.style.transitionDelay = `${Math.min(i, 6) * 90}ms`; el.classList.add('is-in');
  });
  io.unobserve(e.target);
}), { threshold: 0.08 });
$$('main > section, .grid, .taps').forEach((el) => io.observe(el));

// Cursor "pressure glow" on cards
$$('.card').forEach((c) => c.addEventListener('pointermove', (e) => {
  const r = c.getBoundingClientRect();
  c.style.setProperty('--mx', `${e.clientX - r.left}px`); c.style.setProperty('--my', `${e.clientY - r.top}px`);
}));

// ---------- Flow field ----------
const cv = $('#flow'); const ctx = cv.getContext('2d');
const EPS = 0.09, DEL = 0.07; // camber/thickness of the Joukowski section
const cx = -EPS, cy = DEL; const R = Math.hypot(1 + EPS, DEL); const BETA = Math.atan2(DEL, 1 + EPS);
let U = 1, alpha = 4 * Math.PI / 180, W = 0, H = 0, S = 1, OX = 0, OY = 0, dpr = 1;

// complex helpers [re, im]
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };

function vel(x, y) { // velocity (u, v) in circle plane
  const z = [x - cx, y - cy];
  const ea = [Math.cos(alpha), Math.sin(alpha)], ean = [ea[0], -ea[1]];
  const G = 4 * Math.PI * U * R * Math.sin(alpha + BETA);
  const z2 = mul(z, z);
  const t1 = [U * ean[0], U * ean[1]];
  const t2 = div([U * R * R * ea[0], U * R * R * ea[1]], z2);
  const t3 = div([0, G / (2 * Math.PI)], z);
  const w = [t1[0] - t2[0] + t3[0], t1[1] - t2[1] + t3[1]];
  return [w[0], -w[1]];
}
const map = (x, y) => { const d = x * x + y * y; return [x + x / d, y - y / d]; }; // Joukowski z = ζ + 1/ζ
const toScreen = (p) => [OX + p[0] * S, OY - p[1] * S];

function resize() {
  dpr = Math.min(2, devicePixelRatio || 1);
  W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const wide = W > 900;
  S = (wide ? W * 0.42 : W * 0.85) / 4.2; OX = wide ? W * 0.7 : W * 0.5; OY = wide ? H * 0.8 : H * 0.72;
  clearCanvas();
}
function clearCanvas() { ctx.fillStyle = colors.bg; ctx.fillRect(0, 0, W, H); }

const N = () => Math.round(Math.min(1400, (W * H) / 900));
let parts = [];
const xMin = () => (-OX / S) - 0.5, xMax = () => ((W - OX) / S) + 0.5;
function spawn(p, anywhere) {
  p.x = anywhere ? xMin() + Math.random() * (xMax() - xMin()) : xMin() - Math.random() * 0.5;
  p.y = (Math.random() - 0.5) * (H / S) * 1.15 + (OY - H / 2) / S * 1;
  p.age = 0; p.max = 200 + Math.random() * 300;
  const dx = p.x - cx, dy = p.y - cy; if (Math.hypot(dx, dy) < R * 1.02) spawn(p, anywhere);
}
function initParts() { parts = Array.from({ length: N() }, () => { const p = {}; spawn(p, true); return p; }); }

function drawBody() {
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) {
    const th = (i / 120) * Math.PI * 2; const s = toScreen(map(cx + R * Math.cos(th), cy + R * Math.sin(th)));
    i ? ctx.lineTo(s[0], s[1]) : ctx.moveTo(s[0], s[1]);
  }
  ctx.closePath(); ctx.fillStyle = colors.panel; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = colors.accent; ctx.stroke();
}

function step(dt) {
  ctx.fillStyle = colors.bg; ctx.globalAlpha = 0.05; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  for (const p of parts) {
    const a = toScreen(map(p.x, p.y));
    const v = vel(p.x, p.y); const sp = Math.hypot(v[0], v[1]);
    p.x += v[0] * dt; p.y += v[1] * dt; p.age++;
    const dx = p.x - cx, dy = p.y - cy, r = Math.hypot(dx, dy);
    if (r < R * 1.002) { p.x = cx + dx / r * R * 1.002; p.y = cy + dy / r * R * 1.002; }
    const b = toScreen(map(p.x, p.y));
    ctx.strokeStyle = sp > 1.25 * U ? colors.accent : sp > 0.95 * U ? colors.flow : colors.dim;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    if (p.x > xMax() || p.age > p.max) spawn(p, false);
  }
  drawBody();
}

function drawStatic() { // reduced motion: a still image of streamlines
  clearCanvas(); ctx.lineWidth = 1;
  const rows = 46, span = (H / S) * 1.1;
  for (let i = 0; i < rows; i++) {
    let x = xMin(), y = -span / 2 + (i / (rows - 1)) * span + (OY - H / 2) / S;
    ctx.beginPath(); let s = toScreen(map(x, y)); ctx.moveTo(s[0], s[1]);
    for (let k = 0; k < 1600 && x < xMax(); k++) {
      const v = vel(x, y); x += v[0] * 0.01; y += v[1] * 0.01;
      const r = Math.hypot(x - cx, y - cy); if (r < R) break;
      s = toScreen(map(x, y)); ctx.lineTo(s[0], s[1]);
    }
    ctx.strokeStyle = i % 4 ? colors.dim : colors.flow; ctx.stroke();
  }
  drawBody();
}

// Scroll sets angle of attack (4° → 12°) and HUD
const hudA = $('#hudA'), hudU = $('#hudU');
function updateFromScroll() {
  const k = Math.min(1, scrollY / innerHeight);
  alpha = (4 + 8 * k) * Math.PI / 180; U = 1 + 0.4 * k;
  hudA.textContent = (alpha * 180 / Math.PI).toFixed(1); hudU.textContent = U.toFixed(2);
}

let running = false, last = 0;
function loop(t) {
  if (!running) return;
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
  updateFromScroll(); step(dt * 1.4);
  requestAnimationFrame(loop);
}
resize(); initParts();
addEventListener('resize', () => { resize(); initParts(); if (reduce) drawStatic(); });
if (reduce) { drawStatic(); }
else {
  new IntersectionObserver(([e]) => {
    const was = running; running = e.isIntersecting;
    if (running && !was) { last = performance.now(); requestAnimationFrame(loop); }
  }).observe(cv);
}
