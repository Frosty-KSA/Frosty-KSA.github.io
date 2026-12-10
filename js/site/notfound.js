// 404 page: same header/footer as the site, text from content.json (falls back to the static HTML).
import { boot, setTitle } from './boot.js';
import { h } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';

boot((doc) => {
  setTitle(t('notFound.text'), loc(doc.settings.name));
  document.getElementById('main').replaceChildren(h('div.load-error',
    h('p.stack.stack--sm', t('notFound.heading').split('\n').map((l) => h('span', l))),
    h('p', t('notFound.text')),
    h('p', h('a.pill', { href: './index.html' }, t('notFound.home')))));
});
