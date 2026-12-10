// Generated share pages, sitemap, robots Sitemap line and Open Graph blocks (js/shared/share.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteBase, shareStubHtml, sitemapXml, robotsTxt, withOgBlock, generatedFiles, isSharePath, OG_START, OG_END } from '../../js/shared/share.js';

const seed = JSON.parse(readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8'));
const doc = () => structuredClone(seed);

test('siteBase: Settings → Site address wins; otherwise the GitHub Pages address (user site vs project site)', () => {
  const d = doc(); d.settings.seo.siteUrl = 'https://example.com';
  assert.equal(siteBase(d), 'https://example.com/');
  d.settings.seo.siteUrl = '';
  assert.equal(siteBase(d, { owner: 'Frosty-KSA', repo: 'Frosty-KSA.github.io' }), 'https://frosty-ksa.github.io/');
  assert.equal(siteBase(d, { owner: 'Frosty-KSA', repo: 'portfolio-test' }), 'https://frosty-ksa.github.io/portfolio-test/');
  d.settings.seo.siteUrl = 'not a url';
  assert.equal(siteBase(d), '');
});

test('share page: escaped tags, absolute image + URL, forwards to the real project page, no placeholders', () => {
  const d = doc(); const p = d.projects.find((x) => x.status === 'published');
  p.title = { en: 'Car "A" <wing> & co' }; p.cardText = { en: 'Line one\n[PLACEHOLDER: fill me] **bold** text' };
  p.hero = { asset: 'assets/img/car.jpg', alt: { en: 'The car' } }; d.assets['assets/img/car.jpg'] = { alt: { en: 'The car' }, width: 1600, height: 900 };
  const html = shareStubHtml(d, p, 'https://example.com/');
  assert.match(html, /<title>Car &quot;A&quot; &lt;wing&gt; &amp; co — /);
  assert.doesNotMatch(html, /<wing>/, 'no raw HTML from content');
  assert.match(html, /og:description" content="Line one bold text"/);
  assert.match(html, /og:image" content="https:\/\/example\.com\/assets\/img\/car\.jpg"/);
  assert.match(html, /og:image:width" content="1600"/);
  assert.match(html, new RegExp(`og:url" content="https://example\\.com/p/${p.id}/"`));
  assert.match(html, new RegExp(`rel="canonical" href="https://example\\.com/project\\.html\\?id=${p.id}"`));
  assert.match(html, new RegExp(`http-equiv="refresh" content="0; url=\\.\\./\\.\\./project\\.html\\?id=${p.id}"`));
  assert.match(html, /name="robots" content="noindex, follow"/);
  assert.doesNotMatch(html, /<script/i, 'no scripts (CSP-safe)');
});

test('sitemap lists home, projects and only PUBLISHED projects; robots keeps its rules + exactly one Sitemap line', () => {
  const d = doc(); d.projects[1].status = 'draft';
  const xml = sitemapXml(d, 'https://example.com/');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs[0], 'https://example.com/'); assert.equal(locs[1], 'https://example.com/projects.html');
  assert.ok(!locs.some((u) => u.includes(d.projects[1].id)), 'draft left out');
  assert.equal(locs.length, 2 + d.projects.filter((p) => p.status === 'published').length);
  assert.equal(sitemapXml(d, ''), null, 'no address → no sitemap');
  const r = robotsTxt('User-agent: *\r\nDisallow: /admin/\r\nSitemap: https://old/sitemap.xml\r\n', 'https://example.com/');
  assert.equal(r, 'User-agent: *\nDisallow: /admin/\n\nSitemap: https://example.com/sitemap.xml\n');
  assert.equal(robotsTxt(r, 'https://example.com/'), r, 'stable: running twice changes nothing');
});

test('OG block of index.html is replaced between the markers only; pages without markers untouched', () => {
  const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(page.includes(OG_START) && page.includes(OG_END), 'index.html has the markers');
  const d = doc(); d.settings.seo.siteUrl = 'https://example.com/'; d.settings.seo.ogImage = 'assets/img/og.png'; d.assets['assets/img/og.png'] = { alt: { en: 'Preview' } };
  const out = withOgBlock(page, d, 'https://example.com/', 'home');
  assert.match(out, /<link rel="canonical" href="https:\/\/example\.com\/">/);
  assert.match(out, /og:image" content="https:\/\/example\.com\/assets\/img\/og\.png"/);
  assert.equal(out.slice(0, out.indexOf(OG_START)), page.slice(0, page.indexOf(OG_START)), 'before the block unchanged');
  assert.equal(out.slice(out.indexOf(OG_END)), page.slice(page.indexOf(OG_END)), 'after the block unchanged');
  assert.equal(withOgBlock(out, d, 'https://example.com/', 'home'), out, 'stable');
  assert.equal(withOgBlock('<html>no markers</html>', d, 'https://example.com/', 'home'), '<html>no markers</html>');
});

test('generatedFiles: share page per published project, removes stale ones, never touches other paths', async () => {
  const d = doc(); d.settings.seo.siteUrl = 'https://example.com/';
  const existing = new Map([['p/p_zzzzzzzz/index.html', 'x'], ['p/notes.txt', 'y'], ['CNAME', 'z']]);
  const g = await generatedFiles(d, 'https://example.com/', existing, async () => null);
  const pub = d.projects.filter((p) => p.status === 'published');
  assert.equal(g.write.filter((f) => isSharePath(f.path)).length, pub.length);
  assert.deepEqual(g.remove, ['p/p_zzzzzzzz/index.html'], 'only stale share pages removed');
  assert.ok(g.write.some((f) => f.path === 'sitemap.xml') && g.write.some((f) => f.path === 'robots.txt'));
});
