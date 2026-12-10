// Generates test-only files in memory (never committed): PNG images, an STL wing, a PDF.
import { deflateSync } from 'node:zlib';

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** RGB PNG with a gradient + stripes; `text` adds a tEXt chunk (for metadata-stripping tests). */
export function makePng(w = 320, h = 200, { seed = 1, text = null } = {}) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3;
      const stripe = ((x + y * seed) >> 4) & 1;
      raw[o] = (x * 255 / w) | 0; raw[o + 1] = stripe ? 45 : (y * 255 / h) | 0; raw[o + 2] = (120 + seed * 40) & 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const parts = [Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr)];
  if (text) parts.push(chunk('tEXt', Buffer.from(`Comment\0${text}`, 'latin1')));
  parts.push(chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

/** ASCII STL of a NACA 0012 wing segment (closed surface). */
export function makeWingStlAscii({ chord = 100, span = 160, n = 40 } = {}) {
  const t = 0.12; const pts = [];
  for (let i = 0; i <= n; i++) {
    const x = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const yt = 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x ** 2 + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    pts.push([x * chord, yt * chord]);
  }
  const upper = pts; const lower = pts.map(([x, y]) => [x, -y]);
  const loop = [...upper, ...lower.slice(1, -1).reverse()]; // closed section outline
  const tris = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i]; const b = loop[(i + 1) % loop.length];
    const A0 = [a[0], a[1], 0], B0 = [b[0], b[1], 0], A1 = [a[0], a[1], span], B1 = [b[0], b[1], span];
    tris.push([A0, B0, B1], [A0, B1, A1]);
  }
  for (let i = 1; i < loop.length - 1; i++) { // end caps (fan)
    const p = (k, z) => [loop[k][0], loop[k][1], z];
    tris.push([p(0, 0), p(i + 1, 0), p(i, 0)], [p(0, span), p(i, span), p(i + 1, span)]);
  }
  const f = (v) => v.toExponential(6);
  const lines = ['solid naca0012_test'];
  for (const [a, b, c] of tris) {
    const u = b.map((v, k) => v - a[k]); const w = c.map((v, k) => v - a[k]);
    const nrm = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const len = Math.hypot(...nrm) || 1;
    lines.push(`  facet normal ${nrm.map((v) => f(v / len)).join(' ')}`, '    outer loop',
      ...[a, b, c].map((v) => `      vertex ${v.map(f).join(' ')}`), '    endloop', '  endfacet');
  }
  lines.push('endsolid naca0012_test');
  return lines.join('\n') + '\n';
}

/** Minimal valid one-page PDF with selectable text. */
export function makePdf(text = 'Test document') {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const stream = `BT /F1 24 Tf 72 760 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
