// Generic editable list: add, delete (with confirmation), drag to reorder (touch friendly), move up/down buttons.
import { h, icon } from '../../../js/shared/dom.js';
import Sortable from '../../../lib/sortablejs-1.15.6/sortable.esm.js';
import { touch } from '../state.js';
import { confirmDialog } from './dialog.js';

/**
 * @param {object} o
 * @param {any[]} o.items                the array inside state.doc (mutated in place)
 * @param {(item:any, index:number, rerender:Function)=>Node} o.render  body of one row
 * @param {()=>any|Promise<any>} [o.create]   new item factory (shows an Add button)
 * @param {string} [o.addLabel]
 * @param {(item:any)=>string} [o.name]       used in the delete confirmation
 * @param {(item:any)=>Promise<boolean>|boolean} [o.beforeDelete]  return false to cancel
 * @param {(item:any)=>void} [o.afterDelete]
 * @param {string} [o.empty]                 text when the list is empty
 * @param {boolean} [o.compact]
 */
export function listEditor(o) {
  const ul = h(`ul.rows${o.compact ? '.rows--compact' : ''}`, { role: 'list' });
  const wrap = h('div.list-editor', ul);
  const rerender = () => {
    ul.replaceChildren(...o.items.map((item, i) => {
      const del = h('button.icon-btn.icon-btn--danger', { type: 'button', 'aria-label': 'Delete', title: 'Delete' }, icon('trash'));
      del.onclick = async () => {
        const name = o.name?.(item) || 'this item';
        if (o.beforeDelete && (await o.beforeDelete(item)) === false) return;
        if (!o.beforeDelete && !(await confirmDialog('Delete?', `Delete ${name}? You can still undo this by not publishing, or by restoring an older version later.`, { confirmLabel: 'Delete', danger: true }))) return;
        const idx = o.items.indexOf(item);
        if (idx >= 0) o.items.splice(idx, 1);
        touch(); rerender(); o.afterDelete?.(item);
        import('./cleanup.js').then((m) => m.offerDelete([...m.assetsIn(item)]));
      };
      const up = h('button.icon-btn', { type: 'button', 'aria-label': 'Move up', title: 'Move up', disabled: i === 0, onclick: () => move(i, i - 1) }, '↑');
      const down = h('button.icon-btn', { type: 'button', 'aria-label': 'Move down', title: 'Move down', disabled: i === o.items.length - 1, onclick: () => move(i, i + 1) }, '↓');
      return h('li.row-item', { dataset: { index: i } },
        h('span.drag', { title: 'Drag to reorder', 'aria-hidden': 'true' }, icon('drag')),
        h('div.row-item__body', o.render(item, i, rerender)),
        h('div.row-item__actions', up, down, del));
    }));
    if (!o.items.length && o.empty) ul.append(h('li.rows__empty', o.empty));
  };
  const move = (from, to) => {
    if (to < 0 || to >= o.items.length) return;
    const [x] = o.items.splice(from, 1); o.items.splice(to, 0, x);
    touch(); rerender();
    ul.querySelectorAll('.row-item')[to]?.querySelector(to < from ? '[aria-label="Move up"]' : '[aria-label="Move down"]')?.focus();
  };
  Sortable.create(ul, {
    handle: '.drag', animation: 160, ghostClass: 'is-ghost', delay: 120, delayOnTouchOnly: true, filter: '.rows__empty',
    onEnd: (e) => { if (e.oldIndex !== e.newIndex && e.oldIndex < o.items.length) { const [x] = o.items.splice(e.oldIndex, 1); o.items.splice(e.newIndex, 0, x); touch(); rerender(); } },
  });
  if (o.create) {
    wrap.append(h('button.btn.btn--ghost.btn--add', { type: 'button', onclick: async () => {
      const item = await o.create();
      if (!item) return;
      o.items.push(item); touch(); rerender();
      ul.lastElementChild?.querySelector('input, textarea, select, button')?.focus();
    } }, `+ ${o.addLabel || 'Add'}`));
  }
  rerender();
  wrap.rerender = rerender;
  return wrap;
}
