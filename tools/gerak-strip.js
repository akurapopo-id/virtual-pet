#!/usr/bin/env node
/*
 * Ekspor strip animasi gerak (jalan, lari, manjat) varian pertama tiap hewan, untuk preview
 * sebelum/sesudah di preview/jalan.html.
 *
 *   node tools/gerak-strip.js <folder-output>
 *
 * Isi folder: <hewan>-<animasi>.png (frame berjajar horizontal) + meta.json (ukuran, fps, garis tanah).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('../art/corgi-hd.js');
require('../art/hewan-hd.js');

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const outDir = path.resolve(process.argv[2] || '.');
fs.mkdirSync(outDir, { recursive: true });
const meta = {};
for (const [spId, sp] of Object.entries(C.SPECIES)) {
  const variant = Object.keys(sp.variants)[0];
  meta[spId] = { variant, anims: {} };
  for (const id of ['walk', 'run', 'climb']) {
    const a = (sp.anims && sp.anims[id]) || C.ANIMS[id];
    if (!a) continue;
    const frames = [...Array(a.frames).keys()].map((f) => C.compose(variant, id, f, sp.shape));
    const w = frames[0].w, h = frames[0].h;
    const img = Buffer.alloc(w * a.frames * h * 4);
    frames.forEach((fr, n) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = fr.grid[y * w + x];
        if (!c) continue;
        const v = parseInt(c.slice(1), 16), i = (y * w * a.frames + n * w + x) * 4;
        img[i] = (v >> 16) & 255; img[i + 1] = (v >> 8) & 255; img[i + 2] = v & 255; img[i + 3] = 255;
      }
    });
    fs.writeFileSync(path.join(outDir, `${spId}-${id}.png`), png(w * a.frames, h, img));
    meta[spId].anims[id] = { w, h, frames: a.frames, fps: a.fps, ground: frames[0].oy + C.GROUND, ox: frames[0].ox };
  }
}
fs.writeFileSync(path.join(outDir, 'meta.json'), JSON.stringify(meta, null, 1));
console.log('→', outDir);
