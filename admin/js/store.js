// Autosave of unpublished work in IndexedDB (database "mh-admin"). The public site's preview mode reads the same
// stores (see js/site/data.js), so keep the names in sync: kv['working'] = { doc, baseSha, deletions, savedAt },
// files = { path, blob, type, size, addedAt }.
const DB = 'mh-admin';
let dbp = null;

function open() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('files')) db.createObjectStore('files', { keyPath: 'path' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}

const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function tx(stores, mode, fn) {
  const db = await open();
  const t = db.transaction(stores, mode);
  const out = await fn(...(Array.isArray(stores) ? stores : [stores]).map((s) => t.objectStore(s)));
  await new Promise((res, rej) => { t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return out;
}

export const getWorking = () => tx('kv', 'readonly', (kv) => req(kv.get('working')));
export const saveWorking = (value) => tx('kv', 'readwrite', (kv) => req(kv.put({ ...value, savedAt: new Date().toISOString() }, 'working')));
export const getFiles = () => tx('files', 'readonly', (f) => req(f.getAll()));
export const putFile = (file) => tx('files', 'readwrite', (f) => req(f.put(file)));
export const deleteFile = (path) => tx('files', 'readwrite', (f) => req(f.delete(path)));
export const clearAll = () => tx(['kv', 'files'], 'readwrite', (kv, f) => Promise.all([req(kv.delete('working')), req(f.clear())]));
