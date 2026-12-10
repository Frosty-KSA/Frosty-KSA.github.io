// Heavy upload work off the main thread: metadata stripping, STL ASCII→binary, hashing. Reports progress.
import { stripImageMetadata } from '../media-tools.js';
import { stlToBinary, isBinaryStl } from '../../../js/shared/stl.js';

self.onmessage = async (e) => {
  const { id, kind, buffer, opts = {} } = e.data;
  const progress = (p, note) => self.postMessage({ id, progress: p, note });
  try {
    let bytes = new Uint8Array(buffer); const info = { notes: [] };
    if (kind === 'image') {
      progress(10, 'Removing location and camera data…');
      const r = stripImageMetadata(bytes);
      bytes = r.bytes; Object.assign(info, { width: r.width, height: r.height, imageType: r.type });
      if (r.removed.length) info.notes.push(`Removed: ${[...new Set(r.removed)].join(', ')}.`);
    } else if (kind === 'reencode') {
      bytes = await reencode(bytes, opts, progress, info);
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

/**
 * Re-encode a photo for the web: never wider than MAX_WIDTH (and never scaled below it), JPEG or WebP.
 * Returns the original bytes (with a note) when the result would not be smaller or the browser cannot encode.
 */
export const MAX_WIDTH = 2560;
async function reencode(bytes, { type, format = 'jpeg', quality = 0.85 }, progress, info) {
  if (typeof OffscreenCanvas !== 'function' || typeof createImageBitmap !== 'function') {
    info.notes.push('This browser cannot optimise images, so the original quality was kept.'); return bytes;
  }
  progress(30, 'Optimising for the web…');
  const bmp = await createImageBitmap(new Blob([bytes], { type }), { imageOrientation: 'from-image' });
  const scale = bmp.width > MAX_WIDTH ? MAX_WIDTH / bmp.width : 1;
  const w = Math.round(bmp.width * scale); const h = Math.round(bmp.height * scale);
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (format === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); } // JPEG has no transparency
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const mime = format === 'webp' ? 'image/webp' : 'image/jpeg';
  let blob = await canvas.convertToBlob({ type: mime, quality });
  if (blob.type !== mime) { // e.g. a browser that cannot write WebP falls back to PNG: use JPEG instead
    info.notes.push('WebP is not supported by this browser, so JPEG was used.');
    blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
  }
  progress(70, 'Optimising for the web…');
  const out = new Uint8Array(await blob.arrayBuffer());
  if (out.length >= bytes.length) {
    info.notes.push('Optimising would not make it smaller, so the original was kept.');
    return bytes;
  }
  info.optimised = { from: bytes.length, to: out.length, width: w, height: h, resized: scale < 1 };
  Object.assign(info, { width: w, height: h, ext: blob.type === 'image/webp' ? 'webp' : 'jpg', imageType: blob.type });
  info.notes.push(`Optimised: ${fmt(bytes.length)} → ${fmt(out.length)}${scale < 1 ? `, resized to ${w} px wide` : ''}.`);
  return out;
}

const fmt = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.ceil(n / 1024)} KB`);
