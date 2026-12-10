import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripImageMetadata, detectImageType } from '../../admin/js/media-tools.js';
import { parseStl, stlToBinary, isBinaryStl } from '../../js/shared/stl.js';
import { makePng, makeWingStlAscii } from '../fixtures.mjs';

const seg = (marker, payload) => Uint8Array.from([0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload]);
const str = (s) => [...Buffer.from(s, 'latin1')];

function fakeJpeg({ orientation = 6 } = {}) {
  // TIFF (little-endian) IFD0 with Orientation + GPS pointer + Make
  const tiff = [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 3, 0,
    0x12, 0x01, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0,
    0x25, 0x88, 4, 0, 1, 0, 0, 0, 99, 0, 0, 0,
    0x0f, 0x01, 2, 0, 4, 0, 0, 0, ...str('Cam\0'), 0, 0, 0, 0];
  const sof = seg(0xc0, [8, 0x01, 0x2c, 0x01, 0x90, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]); // 300 tall × 400 wide
  const scan = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0, 0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd9];
  return Uint8Array.from([0xff, 0xd8,
    ...seg(0xe0, [...str('JFIF\0'), 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    ...seg(0xe1, [...str('Exif\0\0'), ...tiff]),
    ...seg(0xe2, [...str('ICC_PROFILE\0'), 1, 1, 9, 9]),
    ...seg(0xed, str('Photoshop 3.0\0GPS')),
    ...seg(0xfe, str('secret comment')),
    ...seg(0xdb, Array(65).fill(1)), ...sof, ...scan]);
}

test('JPEG: EXIF/GPS, IPTC and comments removed; ICC kept; scan data identical; rotation kept', () => {
  const src = fakeJpeg();
  const r = stripImageMetadata(src);
  assert.equal(r.type, 'jpeg'); assert.equal(r.width, 400); assert.equal(r.height, 300); assert.equal(r.orientation, 6);
  const out = Buffer.from(r.bytes);
  assert.equal(out.indexOf('Cam'), -1, 'camera make gone');
  assert.equal(out.indexOf('Photoshop'), -1, 'IPTC gone');
  assert.equal(out.indexOf('secret comment'), -1, 'comment gone');
  assert.ok(out.indexOf('ICC_PROFILE') > 0, 'colour profile kept');
  const scanAt = (b) => Buffer.from(b).indexOf(Buffer.from([0xff, 0xda]));
  assert.ok(Buffer.from(src).subarray(scanAt(src)).equals(out.subarray(scanAt(out))), 'compressed image data untouched');
  // clean EXIF holds only the orientation
  const exif = out.indexOf('Exif');
  assert.ok(exif > 0 && out.length - out.indexOf('Exif') > 0);
  assert.equal(stripImageMetadata(r.bytes).orientation, 6, 'output still rotates correctly');
  assert.equal(Buffer.from(stripImageMetadata(fakeJpeg({ orientation: 1 })).bytes).indexOf('Exif'), -1, 'no EXIF at all when upright');
});

test('PNG: text metadata removed, pixel data chunks byte-identical, stays PNG', () => {
  const src = makePng(64, 48, { text: 'GPS 21.5N 39.2E' });
  const r = stripImageMetadata(src);
  assert.equal(r.type, 'png'); assert.equal(r.width, 64); assert.equal(r.height, 48);
  assert.equal(Buffer.from(r.bytes).indexOf('GPS'), -1);
  assert.ok(Buffer.from(r.bytes).equals(makePng(64, 48)), 'identical to the same PNG without the text chunk');
  assert.equal(detectImageType(r.bytes), 'png');
});

test('WebP: EXIF and XMP chunks removed, flags cleared, RIFF size fixed', () => {
  const chunk = (id, data) => { const d = Buffer.from(data); const pad = d.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0); const h = Buffer.alloc(8); h.write(id, 0, 'latin1'); h.writeUInt32LE(d.length, 4); return Buffer.concat([h, d, pad]); };
  const vp8x = Buffer.alloc(10); vp8x[0] = 0x08 | 0x04; vp8x.writeUIntLE(639, 4, 3); vp8x.writeUIntLE(479, 7, 3);
  const body = Buffer.concat([chunk('VP8X', vp8x), chunk('VP8L', Buffer.from([0x2f, 0, 0, 0, 0])), chunk('EXIF', 'GPS data'), chunk('XMP ', '<x/>')]);
  const head = Buffer.alloc(12); head.write('RIFF', 0); head.writeUInt32LE(body.length + 4, 4); head.write('WEBP', 8);
  const r = stripImageMetadata(Buffer.concat([head, body]));
  const out = Buffer.from(r.bytes);
  assert.equal(r.width, 640); assert.equal(r.height, 480);
  assert.equal(out.indexOf('GPS'), -1); assert.equal(out.indexOf('XMP'), -1);
  assert.equal(out.readUInt32LE(4), out.length - 8, 'RIFF size matches');
  assert.equal(out[20] & 0x0c, 0, 'EXIF/XMP flags cleared');
});

test('STL: ASCII → binary is lossless for the geometry and much smaller; binary left alone', () => {
  const ascii = Buffer.from(makeWingStlAscii());
  const asciiBuf = ascii.buffer.slice(ascii.byteOffset, ascii.byteOffset + ascii.length);
  assert.equal(isBinaryStl(asciiBuf), false);
  const bin = stlToBinary(asciiBuf);
  assert.equal(isBinaryStl(bin), true);
  assert.ok(bin.byteLength < ascii.length / 3, `binary ${bin.byteLength} vs ascii ${ascii.length}`);
  const a = parseStl(asciiBuf); const b = parseStl(bin);
  assert.equal(a.triangles, b.triangles);
  assert.deepEqual(b.positions, a.positions, 'every vertex identical (float32)');
  assert.deepEqual(b.normals, a.normals);
  assert.equal(stlToBinary(bin), bin, 'binary input returned unchanged');
});

test('STL: binary file whose header starts with "solid" is still treated as binary', () => {
  const bin = new Uint8Array(stlToBinary(Buffer.from(makeWingStlAscii()).buffer));
  bin.set(Buffer.from('solid but actually binary'), 0);
  assert.equal(isBinaryStl(bin.buffer), true);
  assert.equal(parseStl(bin.buffer).triangles > 0, true);
});
