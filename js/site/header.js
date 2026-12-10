// Header (wordmark, contact pill, theme + menu buttons), full-screen menu and footer.
import { h, icon } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { pageUrl } from './data.js';

const page = () => document.body.dataset.page;

function sectionLink(doc, type) {
  const s = (doc.home?.sections || []).find((x) => x.type === type && x.visible !== false);
  if (!s) return null;
  return page() === 'home' ? `#${s.id}` : pageUrl(`./index.html`) + `#${s.id}`;
}

export function navItems(doc) {
  return [
    ['nav.home', pageUrl('./index.html'), page() === 'home'],
    ['nav.projects', pageUrl('./projects.html'), page() === 'projects' || page() === 'project'],
    ['nav.about', sectionLink(doc, 'about')],
    ['nav.experience', sectionLink(doc, 'timeline')],
    ['nav.contact', sectionLink(doc, 'contact')],
  ].filter(([, href]) => href);
}

export function renderHeader(doc) {
  const header = document.getElementById('site-header');
  const name = loc(doc.settings?.name) || '';
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : '';
  const contact = sectionLink(doc, 'contact');

  const themeBtn = h('button.sq.theme-btn', { type: 'button', 'aria-label': t('theme.toggle'), onclick: toggleTheme },
    icon('sun', 'icon icon--sun'), icon('moon', 'icon icon--moon'));
  const menuBtn = h('button.sq', { type: 'button', 'aria-label': t('nav.menu'), 'aria-expanded': 'false', 'aria-controls': 'site-menu' }, icon('menu'));

  header.replaceChildren(
    h('a.mark', { href: pageUrl('./index.html') },
      h('span.mark__a', words.join(' ')), last && ' ', last && h('span.mark__b', last), h('span.sr-only', ` — ${t('nav.home')}`)),
    h('div.top__actions',
      contact && h('a.pill', { href: contact }, t('header.cta')),
      themeBtn, menuBtn),
  );
  buildMenu(doc, menuBtn);
}

function toggleTheme() {
  const root = document.documentElement;
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* ignore */ }
  document.dispatchEvent(new CustomEvent('themechange', { detail: next }));
}

function buildMenu(doc, openBtn) {
  document.getElementById('site-menu')?.remove();
  const s = doc.settings || {};
  const closeBtn = h('button.sq', { type: 'button', 'aria-label': t('nav.close') }, icon('close'));
  const links = navItems(doc).map(([key, href, current], i) =>
    h('a', { href, 'aria-current': current ? 'page' : null, style: { transitionDelay: `${60 + i * 50}ms` } },
      h('span.mono', String(i + 1).padStart(2, '0')), t(key)));
  const menu = h('div.menu#site-menu', { role: 'dialog', 'aria-modal': 'true', 'aria-label': t('nav.menu') },
    h('div.menu__bar', closeBtn),
    h('nav.menu__nav', links),
    h('div.menu__foot.mono',
      s.email && h('a', { href: `mailto:${s.email}` }, s.email),
      (s.links || []).filter((l) => l.url).map((l) => h('a', { href: l.url, rel: 'me noopener', target: '_blank' }, loc(l.label)))),
  );
  document.body.append(menu);

  const open = () => {
    menu.classList.add('is-open'); openBtn.setAttribute('aria-expanded', 'true');
    document.documentElement.style.overflow = 'hidden';
    closeBtn.focus();
  };
  const close = () => {
    menu.classList.remove('is-open'); openBtn.setAttribute('aria-expanded', 'false');
    document.documentElement.style.overflow = '';
    openBtn.focus();
  };
  openBtn.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { // keep focus inside the menu
      const f = [...menu.querySelectorAll('a, button')];
      const first = f[0]; const lastEl = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });
}

export function renderFooter(doc) {
  const foot = document.getElementById('site-footer');
  if (!foot) return;
  foot.classList.add('mono');
  foot.replaceChildren(
    h('span', t('footer.copy', { year: new Date().getFullYear(), name: loc(doc.settings?.name) })),
    h('a', { href: '#main' }, t('footer.top')),
  );
}
