// Heavy upload work off the main thread: metadata stripping, STL ASCII→binary, hashing. Reports progress.
import { stripImageMetadata } from '../media-tools.js';
import { stlToBinary, isBinaryStl } from '../../../js/shared/stl.js';

self.onmessage = async (e) => {
  const { id, kind, buffer } = e.data;
  const progress = (p, note) => self.postMessage({ id, progress: p, note });
  try {
    let bytes = new Uint8Array(buffer); const info = { notes: [] };
    if (kind === 'image') {
      progress(10, 'Removing location and camera data…');
      const r = stripImageMetadata(bytes);
      bytes = r.bytes; Object.assign(info, { width: r.width, height: r.height, imageType: r.type });
      if (r.removed.length) info.notes.push(`Removed: ${[...new Set(r.removed)].join(', ')}.`);
    } else if (kind === 'model') {
      if (!isBinaryStl(buffer)) {
        progress(10, 'Converting ASCII STL to binary (lossless)…');
        const before = bytes.length;
        bytes = new Uint8Array(stlToBinary(buffer));
        info.notes.push(`ASCII STL converted to binary: ${fmt(before)} → ${fmt(bytes.length)}.`);
        info.converted = true;
      }
    }
    progress(80, 'Checking file…');
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((x) => x.toString(16).padStart(2, '0')).join('');
    progress(100);
    self.postMessage({ id, done: true, bytes, hash, info }, [bytes.buffer]);
  } catch (err) {
    self.postMessage({ id, error: err.message });
  }
};

const fmt = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
