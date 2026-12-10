// Modal dialogs built on <dialog>: confirm, prompt, and a general-purpose dialog with custom content.
import { h } from '../../../js/shared/dom.js';

/**
 * Open a dialog. buttons: [{ label, value, kind: 'primary'|'danger'|'ghost', autofocus }]
 * Resolves with the clicked button's value (or null when closed with Esc / ×).
 * `content` may be a node, string or a function (close) => node for interactive dialogs.
 */
export function openDialog({ title, content, buttons = [{ label: 'OK', value: true, kind: 'primary' }], wide = false, dismissable = true }) {
  return new Promise((resolve) => {
    let result = null;
    const close = (v) => { result = v; dlg.close(); };
    const body = typeof content === 'function' ? content(close) : content;
    const dlg = h(`dialog.dlg${wide ? '.dlg--wide' : ''}`, { 'aria-labelledby': 'dlg-title' },
      h('div.dlg__head', h('h2#dlg-title', title), dismissable && h('button.icon-btn', { type: 'button', 'aria-label': 'Close', onclick: () => close(null) }, '×')),
      h('div.dlg__body', typeof body === 'string' ? h('p', body) : body),
      buttons.length ? h('div.dlg__foot', buttons.map((b) => h(`button.btn.btn--${b.kind || 'ghost'}`, {
        type: 'button', autofocus: !!b.autofocus, onclick: () => { if (b.onClick?.() === false) return; close(b.value); },
      }, b.label))) : null);
    dlg.addEventListener('cancel', (e) => { if (!dismissable) e.preventDefault(); });
    dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export async function confirmDialog(title, message, { confirmLabel = 'Confirm', danger = false, cancelLabel = 'Cancel' } = {}) {
  return (await openDialog({
    title, content: message,
    buttons: [{ label: cancelLabel, value: false }, { label: confirmLabel, value: true, kind: danger ? 'danger' : 'primary', autofocus: !danger }],
  })) === true;
}

/** Ask for text. Returns the string or null. `required` keeps the dialog open until something is typed. */
export async function promptDialog(title, { label = '', value = '', help = '', required = false, multiline = false, confirmLabel = 'Save' } = {}) {
  const input = multiline ? h('textarea.input', { rows: 3 }, value) : h('input.input', { type: 'text', value });
  const err = h('p.field__error', { hidden: true }, 'This is required.');
  const res = await openDialog({
    title,
    content: h('label.field', h('span.field__label', label), input, help && h('span.field__help', help), err),
    buttons: [{ label: 'Cancel', value: null }, {
      label: confirmLabel, value: 'ok', kind: 'primary',
      onClick: () => { if (required && !input.value.trim()) { err.hidden = false; input.focus(); return false; } return true; },
    }],
  });
  return res === 'ok' ? input.value.trim() : null;
}
