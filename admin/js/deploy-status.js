// Watches the GitHub Pages build after a publish and reports: waiting → building → built | errored | …
//
// Real GitHub behaviour this has to cope with (seen on the test repo):
//  - a build can be labelled with the PREVIOUS commit even though it deploys the new one;
//  - builds for commits pushed seconds apart are cancelled and reported as "errored".
// So a build counts as ours when it has our commit OR was created after we published, and the strongest signal
// of all is the live site itself serving our publishId (checkLive), when the admin can read it.

/**
 * @param {object} api
 * @param {string} commitSha
 * @param {object} [o]
 * @param {string|number} [o.since]   when the publish happened (ISO or ms); builds created after it are ours
 * @param {() => Promise<boolean>} [o.checkLive]  resolves true once the live site serves this publish
 * @returns {Promise<'built'|'errored'|'unavailable'|'timeout'>}
 */
export async function watchDeploy(api, commitSha, { onUpdate = () => {}, interval = 5000, timeout = 10 * 60 * 1000, sleep = defaultSleep, since = null, checkLive = null } = {}) {
  const start = Date.now();
  const sinceMs = since == null ? null : (typeof since === 'number' ? since : Date.parse(since)) - 10_000; // clock-skew margin
  const isOurs = (b) => b && (b.commit === commitSha || (sinceMs != null && Date.parse(b.created_at || 0) >= sinceMs));
  let pagesReadable = true;
  for (;;) {
    if (checkLive && await checkLive().catch(() => false)) {
      onUpdate({ state: 'built', message: 'Live on the site.' });
      return 'built';
    }
    let build;
    if (pagesReadable) {
      try {
        build = await api.getLatestPagesBuild();
      } catch (e) {
        if (e.kind === 'permission' || e.kind === 'auth') {
          pagesReadable = false;
          if (!checkLive) {
            onUpdate({ state: 'unavailable', message: 'Deploy status needs the "Pages: Read" permission on your token. The publish itself worked.' });
            return 'unavailable';
          }
        }
        // other errors are temporary: keep polling
      }
      if (build === null) {
        onUpdate({ state: 'unavailable', message: 'GitHub Pages does not seem to be enabled for this repository.' });
        return 'unavailable';
      }
    }
    if (isOurs(build)) {
      if (build.status === 'built') {
        // A build labelled with another commit may be a cancelled/older one; confirm with the live site when we can.
        if (build.commit === commitSha || !checkLive) { onUpdate({ state: 'built', message: 'Live on the site.', build }); return 'built'; }
        onUpdate({ state: 'building', message: 'GitHub Pages finished a build; checking the live site…', build });
      } else if (build.status === 'errored') {
        onUpdate({ state: 'errored', message: build.error?.message || 'The GitHub Pages build failed.', build }); return 'errored';
      } else {
        onUpdate({ state: 'building', message: 'GitHub Pages is building the site…', build });
      }
    } else {
      onUpdate({ state: 'waiting', message: 'Waiting for GitHub Pages to start the build…', build });
    }
    if (Date.now() - start > timeout) {
      onUpdate({ state: 'timeout', message: 'The build is taking longer than usual. Check the Actions tab on GitHub.' });
      return 'timeout';
    }
    await sleep(interval);
  }
}

/**
 * Live-site check for the admin: only when the admin is served by the very site it edits (same origin),
 * read data/version.json and compare publishIds. Returns null when it cannot apply.
 */
export function liveChecker(publishId, { sameSite }) {
  if (!sameSite || !publishId) return null;
  const url = new URL('../data/version.json', location.href);
  return async () => {
    url.searchParams.set('t', Date.now());
    const r = await fetch(url, { cache: 'no-store' });
    return r.ok && (await r.json()).publishId === publishId;
  };
}

/** True when this admin page is served by the site it publishes to (so it can read the live version.json). */
export function adminOnPublishedSite(cfg, doc) {
  const host = location.hostname.toLowerCase();
  if (cfg.repo.toLowerCase() === `${cfg.owner.toLowerCase()}.github.io` && host === `${cfg.owner.toLowerCase()}.github.io`) return true;
  try { return new URL(doc?.settings?.seo?.siteUrl).origin === location.origin && !/^(localhost|127\.|192\.168\.)/.test(host); } catch { return false; }
}

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));
