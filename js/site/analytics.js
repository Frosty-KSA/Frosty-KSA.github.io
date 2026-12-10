// Visitor statistics with GoatCounter (privacy-friendly, no cookies). Off until Settings → GoatCounter code is set.
// We do not load GoatCounter's script (no third-party code): one image request to https://<code>.goatcounter.com/count,
// the same endpoint their script uses. CSP of every page allows img-src https://*.goatcounter.com for this.
export const GC_CODE = /^[a-z0-9-]{2,63}$/;
export const SKIP_KEY = 'skipgc'; // set by the admin panel on this browser, so the owner's own visits are not counted

const PRIVATE_HOST = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$)|\.local$/;

/** Why a visit is not counted ('' = count it). Pure, for tests. */
export function skipReason({ code, preview, hostname, protocol, dnt, gpc, skip }) {
  if (!code) return 'no code set';
  if (!GC_CODE.test(code)) return 'invalid code';
  if (preview) return 'admin preview';
  if (protocol !== 'https:' && protocol !== 'http:') return 'not a web address';
  if (PRIVATE_HOST.test(hostname)) return 'local address';
  if (dnt || gpc) return 'visitor asked not to be tracked';
  if (skip) return 'site owner’s browser';
  return '';
}

/** The /count URL for this page view. Only the project id is kept from the query string. */
export function countUrl(code, { pathname, search, title, referrer, host, width, bot }) {
  const id = new URLSearchParams(search).get('id');
  const path = pathname.replace(/\/index\.html$/, '/') + (id && /^p_[a-z0-9]{8}$/.test(id) ? `?id=${id}` : '');
  let ref = '';
  try { if (referrer && new URL(referrer).host !== host) ref = referrer; } catch { /* bad referrer */ }
  const q = new URLSearchParams({ p: path, t: title || '', r: ref, s: String(width || 0), b: String(bot || 0), rnd: Math.random().toString(36).slice(2) });
  return `https://${code}.goatcounter.com/count?${q}`;
}

export function countVisit(doc, { preview = false } = {}) {
  const code = (doc?.settings?.analytics?.goatcounterCode || '').trim();
  let skip = false;
  try { skip = localStorage.getItem(SKIP_KEY) === '1'; } catch { /* storage blocked */ }
  const why = skipReason({ code, preview, hostname: location.hostname, protocol: location.protocol,
    dnt: navigator.doNotTrack === '1' || window.doNotTrack === '1', gpc: navigator.globalPrivacyControl === true, skip });
  if (why) { if (code) console.info(`Visit not counted: ${why}.`); return null; }
  const url = countUrl(code, { pathname: location.pathname, search: location.search, title: document.title, referrer: document.referrer,
    host: location.host, width: screen.width, bot: navigator.webdriver ? 153 : 0 }); // GoatCounter ignores hits with b ≠ 0
  const img = new Image(); img.referrerPolicy = 'no-referrer-when-downgrade'; img.src = url;
  return url;
}
