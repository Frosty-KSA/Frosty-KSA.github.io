// GoatCounter: off until a code is set, never counts previews/local/opted-out visits, CSP allows only the pixel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { skipReason, countUrl } from '../../js/site/analytics.js';

const live = { code: 'mohammed-hashem', preview: false, hostname: 'frosty-ksa.github.io', protocol: 'https:', dnt: false, gpc: false, skip: false };

test('counted only on the live site with a valid code', () => {
  assert.equal(skipReason(live), '');
  assert.equal(skipReason({ ...live, code: '' }), 'no code set', 'off until a code is set');
  assert.equal(skipReason({ ...live, code: 'https://x.goatcounter.com' }), 'invalid code');
  assert.equal(skipReason({ ...live, preview: true }), 'admin preview');
  for (const host of ['localhost', '127.0.0.1', '192.168.1.20', '10.0.0.5', '172.20.1.1', 'pc.local']) assert.equal(skipReason({ ...live, hostname: host }), 'local address', host);
  assert.equal(skipReason({ ...live, hostname: '172.32.0.1' }), '', 'public 172.32 is not private');
  assert.equal(skipReason({ ...live, protocol: 'file:' }), 'not a web address');
  assert.equal(skipReason({ ...live, dnt: true }), 'visitor asked not to be tracked');
  assert.equal(skipReason({ ...live, gpc: true }), 'visitor asked not to be tracked');
  assert.equal(skipReason({ ...live, skip: true }), 'site owner’s browser');
});

test('count URL: GoatCounter endpoint, project id kept, other query/referrer data dropped', () => {
  const u = new URL(countUrl('mohammed-hashem', { pathname: '/project.html', search: '?id=p_g4x8n1tb&utm_source=x', title: 'Team Gamma — M', referrer: 'https://www.linkedin.com/feed/', host: 'frosty-ksa.github.io', width: 390, bot: 0 }));
  assert.equal(u.origin + u.pathname, 'https://mohammed-hashem.goatcounter.com/count');
  assert.equal(u.searchParams.get('p'), '/project.html?id=p_g4x8n1tb');
  assert.equal(u.searchParams.get('t'), 'Team Gamma — M');
  assert.equal(u.searchParams.get('r'), 'https://www.linkedin.com/feed/');
  assert.equal(u.searchParams.get('s'), '390');
  assert.equal(u.searchParams.get('b'), '0');
  const home = new URL(countUrl('x1', { pathname: '/index.html', search: '?preview=0', title: '', referrer: 'https://frosty-ksa.github.io/projects.html', host: 'frosty-ksa.github.io', width: 1440 }));
  assert.equal(home.searchParams.get('p'), '/', 'index.html counted as /');
  assert.equal(home.searchParams.get('r'), '', 'own pages are not referrers');
  const sub = new URL(countUrl('x1', { pathname: '/portfolio-test/projects.html', search: '', title: '', referrer: '', host: 'frosty-ksa.github.io', width: 1 }));
  assert.equal(sub.searchParams.get('p'), '/portfolio-test/projects.html');
});

test('every public page: CSP allows the GoatCounter pixel only as an image; no third-party scripts', () => {
  for (const f of ['index.html', 'projects.html', 'project.html', 'print.html', '404.html']) {
    const html = readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
    const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
    const dir = Object.fromEntries(csp.split(';').map((x) => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
    assert.ok(dir['img-src'].includes('https://*.goatcounter.com'), `${f} img-src`);
    assert.deepEqual(dir['script-src'], ["'self'"], `${f} script-src`);
    assert.ok(!(dir['connect-src'] || []).some((v) => v.includes('goatcounter')), `${f} connect-src unchanged`);
  }
});
