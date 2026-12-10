// STL helpers (no dependencies): detect format, parse to flat arrays, convert ASCII → binary losslessly.
// Used by the site's 3D viewer worker and by the admin upload worker.

const dec = new TextDecoder();

/** True if the buffer is a binary STL (size matches the triangle count in the header). */
export function isBinaryStl(buffer) {
  if (buffer.byteLength < 84) return false;
  const n = new DataView(buffer).getUint32(80, true);
  if (84 + n * 50 === buffer.byteLength) return true;
  const head = dec.decode(new Uint8Array(buffer, 0, Math.min(1024, buffer.byteLength))).trimStart();
  return !(head.startsWith('solid') && /facet|endsolid/.test(dec.decode(new Uint8Array(buffer, 0, Math.min(4096, buffer.byteLength)))));
}

/** Parse STL (binary or ASCII). Returns { positions: Float32Array, normals: Float32Array, triangles }. */
export function parseStl(buffer) {
  return isBinaryStl(buffer) ? parseBinary(buffer) : parseAscii(dec.decode(new Uint8Array(buffer)));
}

function parseBinary(buffer) {
  const dv = new DataView(buffer);
  const n = dv.getUint32(80, true);
  if (84 + n * 50 > buffer.byteLength) throw new Error('STL file is truncated.');
  const positions = new Float32Array(n * 9);
  const normals = new Float32Array(n * 9);
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50;
    const nx = dv.getFloat32(o, true); const ny = dv.getFloat32(o + 4, true); const nz = dv.getFloat32(o + 8, true);
    for (let v = 0; v < 3; v++) {
      const vo = o + 12 + v * 12; const k = i * 9 + v * 3;
      positions[k] = dv.getFloat32(vo, true); positions[k + 1] = dv.getFloat32(vo + 4, true); positions[k + 2] = dv.getFloat32(vo + 8, true);
      normals[k] = nx; normals[k + 1] = ny; normals[k + 2] = nz;
    }
  }
  return { positions, normals, triangles: n };
}

const NUM = '([-+]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?)';
const FACET = new RegExp(`facet\\s+normal\\s+${NUM}\\s+${NUM}\\s+${NUM}\\s+outer\\s+loop\\s+vertex\\s+${NUM}\\s+${NUM}\\s+${NUM}\\s+vertex\\s+${NUM}\\s+${NUM}\\s+${NUM}\\s+vertex\\s+${NUM}\\s+${NUM}\\s+${NUM}\\s+endloop\\s+endfacet`, 'g');

function parseAscii(text) {
  const pos = []; const nor = [];
  FACET.lastIndex = 0;
  let m;
  while ((m = FACET.exec(text))) {
    const n = [+m[1], +m[2], +m[3]];
    for (let v = 0; v < 3; v++) { pos.push(+m[4 + v * 3], +m[5 + v * 3], +m[6 + v * 3]); nor.push(...n); }
  }
  if (!pos.length) throw new Error('No triangles found in the STL file.');
  return { positions: Float32Array.from(pos), normals: Float32Array.from(nor), triangles: pos.length / 9 };
}

/**
 * Convert an ASCII STL to binary STL. Lossless for the geometry: the ASCII values are parsed and written as
 * the same 32-bit floats a binary STL stores. Returns an ArrayBuffer. Binary input is returned unchanged.
 */
export function stlToBinary(buffer) {
  if (isBinaryStl(buffer)) return buffer;
  const { normals, positions, triangles } = parseAscii(dec.decode(new Uint8Array(buffer)));
  const out = new ArrayBuffer(84 + triangles * 50);
  const dv = new DataView(out);
  const header = new TextEncoder().encode('Binary STL converted from ASCII in the browser');
  new Uint8Array(out, 0, 80).set(header.subarray(0, 80));
  dv.setUint32(80, triangles, true);
  for (let i = 0; i < triangles; i++) {
    const o = 84 + i * 50; const k = i * 9;
    dv.setFloat32(o, normals[k], true); dv.setFloat32(o + 4, normals[k + 1], true); dv.setFloat32(o + 8, normals[k + 2], true);
    for (let j = 0; j < 9; j++) dv.setFloat32(o + 12 + j * 4, positions[k + j], true);
    dv.setUint16(o + 48, 0, true);
  }
  return out;
}
