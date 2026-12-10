// Watches the GitHub Pages build for a commit and reports: queued → building → built | errored | unknown.

/**
 * Poll until the Pages build for `commitSha` finishes (or timeout). Calls onUpdate({state, message, build}).
 * Returns the final state. States: 'waiting', 'building', 'built', 'errored', 'unavailable', 'timeout'.
 */
export async function watchDeploy(api, commitSha, { onUpdate = () => {}, interval = 5000, timeout = 10 * 60 * 1000, sleep = defaultSleep } = {}) {
  const start = Date.now();
  for (;;) {
    let build;
    try {
      build = await api.getLatestPagesBuild();
    } catch (e) {
      if (e.kind === 'permission' || e.kind === 'auth') {
        onUpdate({ state: 'unavailable', message: 'Deploy status needs the "Pages: Read" permission on your token. The publish itself worked.' });
        return 'unavailable';
      }
      build = undefined; // temporary error: keep polling
    }
    if (build === null) {
      onUpdate({ state: 'unavailable', message: 'GitHub Pages does not seem to be enabled for this repository.' });
      return 'unavailable';
    }
    if (build && build.commit === commitSha) {
      if (build.status === 'built') { onUpdate({ state: 'built', message: 'Live on the site.', build }); return 'built'; }
      if (build.status === 'errored') { onUpdate({ state: 'errored', message: build.error?.message || 'The GitHub Pages build failed.', build }); return 'errored'; }
      onUpdate({ state: 'building', message: 'GitHub Pages is building the site…', build });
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

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));
