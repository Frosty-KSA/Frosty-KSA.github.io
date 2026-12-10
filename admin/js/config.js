// Which repository the admin panel edits. Defaults to the live site; can be changed in Admin → Connection
// (used for the test repository Frosty-KSA/portfolio-test and for the local mock API in tests).
const KEY = 'mh-admin-repo';

export function defaultConfig() {
  const host = location.hostname.toLowerCase();
  const m = host.match(/^([a-z0-9-]+)\.github\.io$/);
  // On <owner>.github.io the repo is that user site (GitHub names are case-insensitive);
  // on a custom domain or localhost fall back to the real repository.
  const owner = m && m[1] !== 'frosty-ksa' ? m[1] : 'Frosty-KSA';
  return { owner, repo: `${owner}.github.io`, branch: 'main', apiBase: 'https://api.github.com' };
}

export function getConfig() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved?.owner && saved?.repo) return { ...defaultConfig(), ...saved };
  } catch { /* ignore */ }
  return defaultConfig();
}

export function saveConfig(cfg) {
  const clean = {
    owner: String(cfg.owner || '').trim(), repo: String(cfg.repo || '').trim(),
    branch: String(cfg.branch || 'main').trim() || 'main', apiBase: String(cfg.apiBase || 'https://api.github.com').trim(),
  };
  localStorage.setItem(KEY, JSON.stringify(clean));
  return clean;
}

export function resetConfig() { localStorage.removeItem(KEY); }

/** Public URL of the site for links like "View live site" (relative, so it also works on a custom domain). */
export const siteUrl = (path = '') => new URL(`../${path}`, location.href).href;
