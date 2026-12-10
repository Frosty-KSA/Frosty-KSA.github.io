// 404 page: same header/footer as the site, text from content.json (falls back to the static HTML).
import { boot, setTitle } from './boot.js';
import { h } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';

// a share link (…/p/p_xxxxxxxx/) whose page is not there yet (e.g. while GitHub Pages builds): go to the project itself
const share = location.pathname.match(/^(.*\/)p\/(p_[a-z0-9]{8})\/?(?:index\.html)?$/);
if (share) location.replace(`${share[1]}project.html?id=${share[2]}`);
else boot((doc) => {
  setTitle(t('notFound.text'), loc(doc.settings.name));
  document.getElementById('main').replaceChildren(h('div.load-error',
    h('p.stack.stack--sm', t('notFound.heading').split('\n').map((l) => h('span', l))),
    h('p', t('notFound.text')),
    h('p', h('a.pill', { href: './index.html' }, t('notFound.home')))));
});
