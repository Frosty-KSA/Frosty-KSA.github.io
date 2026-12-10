// Small notifications (bottom of the screen). kind: info | success | error | warn
import { h } from '../../../js/shared/dom.js';

let host = null;
export function toast(message, { kind = 'info', timeout = 4500, action = null } = {}) {
  if (!host) { host = h('div.toasts', { role: 'status', 'aria-live': 'polite' }); document.body.append(host); }
  const el = h(`div.toast.toast--${kind}`,
    h('span', message),
    action && h('button.btn.btn--sm', { type: 'button', onclick: () => { action.run(); el.remove(); } }, action.label),
    h('button.toast__x', { type: 'button', 'aria-label': 'Dismiss', onclick: () => el.remove() }, '×'));
  host.append(el);
  if (timeout) setTimeout(() => el.remove(), timeout);
  return el;
}
