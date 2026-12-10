// Login: paste a fine-grained GitHub token once. Stored only in this browser (localStorage), never committed.
import { h } from '../../../js/shared/dom.js';
import { getConfig, saveConfig, resetConfig, defaultConfig } from '../config.js';
import { setToken, clearToken, makeApi, verifyAccess } from '../auth.js';
import { describeError, TOKEN_HELP_URL } from '../github-api.js';

export function renderLogin(root, { error = null, onSuccess }) {
  const cfg = getConfig();
  const token = h('input.input.input--mono', { type: 'password', id: 'token', autocomplete: 'off', spellcheck: false, placeholder: 'github_pat_…', required: true });
  const owner = h('input.input', { type: 'text', value: cfg.owner, id: 'cfg-owner' });
  const repo = h('input.input', { type: 'text', value: cfg.repo, id: 'cfg-repo' });
  const branch = h('input.input', { type: 'text', value: cfg.branch, id: 'cfg-branch' });
  const apiBase = h('input.input', { type: 'url', value: cfg.apiBase, id: 'cfg-api' });
  const msg = h('div.login__msg', { role: 'alert' });
  const submit = h('button.btn.btn--primary.btn--block', { type: 'submit' }, 'Log in');
  const showError = (e) => {
    msg.replaceChildren(h('p', describeError(e)),
      (e.kind === 'auth' || e.kind === 'permission' || e.kind === 'notFound') && h('p', h('a', { href: TOKEN_HELP_URL, target: '_blank', rel: 'noopener' }, 'How to create a token with the right permissions')));
    msg.hidden = false;
  };
  if (error) showError(error); else msg.hidden = true;

  const form = h('form.login', { novalidate: true },
    h('div.login__brand', h('span.side__dot'), h('span', 'Portfolio admin')),
    h('h1', 'Log in'),
    h('p.muted', 'Paste your fine-grained GitHub token. It is stored only in this browser and is never uploaded to the site. Use “Log out” to remove it.'),
    h('label.field__label', { for: 'token' }, 'GitHub token'), token,
    h('p.field__help', 'Needs access to this repository only, with Contents: Read and write, Metadata: Read and Pages: Read. ',
      h('a', { href: TOKEN_HELP_URL, target: '_blank', rel: 'noopener' }, 'Step-by-step guide')),
    msg,
    submit,
    h('details.login__adv',
      h('summary', 'Repository settings'),
      h('p.field__help', 'Only change these to work on a different repository (for example a test copy).'),
      h('label.field__label', { for: 'cfg-owner' }, 'Owner'), owner,
      h('label.field__label', { for: 'cfg-repo' }, 'Repository'), repo,
      h('label.field__label', { for: 'cfg-branch' }, 'Branch that GitHub Pages publishes'), branch,
      h('label.field__label', { for: 'cfg-api' }, 'API address'), apiBase,
      h('button.btn.btn--ghost.btn--sm', { type: 'button', onclick: () => { resetConfig(); const d = defaultConfig(); owner.value = d.owner; repo.value = d.repo; branch.value = d.branch; apiBase.value = d.apiBase; } }, 'Reset to this site')));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = token.value.trim();
    if (!t) { token.focus(); showError({ message: 'Paste your token first.' }); return; }
    submit.disabled = true; submit.textContent = 'Checking token…'; msg.hidden = true;
    const c = saveConfig({ owner: owner.value, repo: repo.value, branch: branch.value, apiBase: apiBase.value });
    try {
      await verifyAccess(makeApi(c, t), c.branch);
      setToken(t);
      token.value = '';
      onSuccess();
    } catch (err) {
      clearToken();
      showError(err);
      submit.disabled = false; submit.textContent = 'Log in';
    }
  });
  root.replaceChildren(h('div.login-wrap', form));
  root.removeAttribute('aria-busy');
  token.focus();
}
