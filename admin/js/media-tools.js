// Pure file tools used by the upload worker (and unit-tested in Node):
// lossless metadata stripping for JPEG / PNG / WebP (removes GPS location, camera data, comments) and image size.
// Pixels are never touched. For JPEG photos the rotation flag is kept in a tiny clean EXIF block, so phone
// photos are not shown sideways.

const u16be = (b, i) => (b[i] << 8) | b[i + 1];
const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const ascii = (b, i, n) => String.fromCharCode(...b.subarray(i, i + n));

export function detectImageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg';
  if (b[0] === 0x89 && ascii(b, 1, 3) === 'PNG') return 'png';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 0, 3) === 'GIF') return 'gif';
  return null;
}

/** Returns { bytes, type, width, height, removed: string[], orientation } */
export function stripImageMetadata(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  const type = detectImageType(b);
  if (type === 'jpeg') return { type, ...stripJpeg(b) };
  if (type === 'png') return { type, ...stripPng(b) };
  if (type === 'webp') return { type, ...stripWebp(b) };
  if (type === 'gif') return { type, bytes: b, width: b[6] | (b[7] << 8), height: b[8] | (b[9] << 8), removed: [], orientation: 1 };
  throw new Error('Unsupported image format. Use PNG, JPEG, WebP or GIF.');
}

// ---------- JPEG ----------
const KEEP_APP = new Set([0xe0, 0xe2, 0xee]); // JFIF, ICC colour profile, Adobe (colour transform)

function stripJpeg(b) {
  const parts = [b.subarray(0, 2)]; const removed = [];
  let i = 2; let width = 0; let height = 0; let orientation = 1; let insertAt = 1;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new Error('Corrupt JPEG (bad marker).');
    let m = b[i + 1];
    while (m === 0xff) { i++; m = b[i + 1]; } // fill bytes
    if (m === 0xda) { parts.push(b.subarray(i)); break; } // start of scan: copy the rest untouched
    if ((m >= 0xd0 && m <= 0xd7) || m === 0x01) { parts.push(b.subarray(i, i + 2)); i += 2; continue; }
    const len = u16be(b, i + 2);
    const seg = b.subarray(i, i + 2 + len);
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { height = u16be(b, i + 5); width = u16be(b, i + 7); }
    const isApp = m >= 0xe0 && m <= 0xef;
    if (m === 0xe1 && ascii(seg, 4, 6) === 'Exif\0\0') { orientation = readExifOrientation(seg.subarray(10)) || 1; removed.push('EXIF (camera, date, GPS)'); }
    else if (m === 0xe1) removed.push('XMP metadata');
    else if (m === 0xed) removed.push('IPTC / Photoshop metadata');
    else if (m === 0xfe) removed.push('comment');
    else if (isApp && !KEEP_APP.has(m)) removed.push(`APP${m - 0xe0} metadata`);
    if ((isApp && !KEEP_APP.has(m)) || m === 0xfe) { i += 2 + len; continue; }
    parts.push(seg);
    if (m === 0xe0) insertAt = parts.length; // clean EXIF goes right after JFIF
    i += 2 + len;
  }
  if (orientation > 1 && orientation <= 8) parts.splice(insertAt, 0, minimalExif(orientation));
  return { bytes: concat(parts), width, height, removed, orientation };
}

function readExifOrientation(t) {
  const le = t[0] === 0x49; // "II"
  const r16 = (o) => (le ? t[o] | (t[o + 1] << 8) : (t[o] << 8) | t[o + 1]);
  const r32 = (o) => (le ? u32le(t, o) : ((t[o] << 24) | (t[o + 1] << 16) | (t[o + 2] << 8) | t[o + 3]) >>> 0);
  const ifd = r32(4); if (ifd + 2 > t.length) return 1;
  const n = r16(ifd);
  for (let k = 0; k < n; k++) {
    const e = ifd + 2 + k * 12;
    if (e + 12 > t.length) break;
    if (r16(e) === 0x0112) return r16(e + 8);
  }
  return 1;
}

/** APP1 with only the Orientation tag (big-endian TIFF). */
function minimalExif(orientation) {
  const payload = [0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0];
  const len = payload.length + 2;
  return Uint8Array.from([0xff, 0xe1, len >> 8, len & 255, ...payload]);
}

// ---------- PNG ----------
const DROP_PNG = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
function stripPng(b) {
  const parts = [b.subarray(0, 8)]; const removed = [];
  let i = 8; let width = 0; let height = 0;
  while (i < b.length) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (end > b.length) throw new Error('Corrupt PNG (truncated chunk).');
    if (type === 'IHDR') { width = ((b[i + 8] << 24) | (b[i + 9] << 16) | (b[i + 10] << 8) | b[i + 11]) >>> 0; height = ((b[i + 12] << 24) | (b[i + 13] << 16) | (b[i + 14] << 8) | b[i + 15]) >>> 0; }
    if (DROP_PNG.has(type)) removed.push(`${type} chunk`); else parts.push(b.subarray(i, end));
    i = end;
    if (type === 'IEND') break;
  }
  return { bytes: concat(parts), width, height, removed, orientation: 1 };
}

// ---------- WebP ----------
function stripWebp(b) {
  const chunks = []; const removed = [];
  let i = 12; let width = 0; let height = 0; let vp8x = null;
  while (i + 8 <= b.length) {
    const id = ascii(b, i, 4); const size = u32le(b, i + 4);
    const end = i + 8 + size + (size & 1);
    const chunk = b.slice(i, Math.min(end, b.length));
    if (id === 'EXIF' || id === 'XMP ') removed.push(id.trim()); else chunks.push(chunk);
    if (id === 'VP8X') { vp8x = chunk; width = 1 + (chunk[12] | (chunk[13] << 8) | (chunk[14] << 16)); height = 1 + (chunk[15] | (chunk[16] << 8) | (chunk[17] << 16)); }
    else if (id === 'VP8 ' && !width) { width = (chunk[14] | (chunk[15] << 8)) & 0x3fff; height = (chunk[16] | (chunk[17] << 8)) & 0x3fff; }
    else if (id === 'VP8L' && !width) { const v = u32le(chunk, 9); width = (v & 0x3fff) + 1; height = ((v >> 14) & 0x3fff) + 1; }
    i = end;
  }
  if (vp8x) vp8x[8] &= ~(0x08 | 0x04); // clear EXIF + XMP flags
  const body = concat(chunks);
  const head = new Uint8Array(12); head.set(b.subarray(0, 12));
  const size = body.length + 4;
  head[4] = size & 255; head[5] = (size >> 8) & 255; head[6] = (size >> 16) & 255; head[7] = (size >>> 24) & 255;
  return { bytes: concat([head, body]), width, height, removed, orientation: 1 };
}

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
