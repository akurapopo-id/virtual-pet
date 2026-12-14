#!/usr/bin/env node
/*
 * Contact sheet satu hewan: baris = animasi, kolom = frame (diambil merata).
 *
 *   node tools/hewan-sheet.js <folder-output> <hewan> [varian] [skala] [maks-frame] [animasi,...]
 *
 * hewan: corgi | kucing | capybara | dino (lihat SPECIES di art/corgi-hd.js).
 * Tanpa daftar animasi = semua animasi dasar + aneh milik hewan itu.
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
const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

const outDir = process.argv[2] || '.';
const spId = process.argv[3] || 'corgi';
const sp = C.SPECIES[spId];
if (!sp) { console.error('Hewan tidak dikenal: ' + spId + ' (ada: ' + Object.keys(C.SPECIES).join(', ') + ')'); process.exit(1); }
const variant = process.argv[4] || Object.keys(sp.variants)[0];
const scale = Number(process.argv[5] || 2);
const maxFrames = Number(process.argv[6] || 8);
const list = process.argv[7] ? process.argv[7].split(',') : sp.basic.concat(sp.weird);
fs.mkdirSync(outDir, { recursive: true });

const animOf = (id) => (sp.anims && sp.anims[id]) || C.ANIMS[id];
const rows = list.map((id) => {
  const a = animOf(id);
  let frames = [...Array(a.frames).keys()];
  if (frames.length > maxFrames) frames = [...Array(maxFrames).keys()].map((i) => Math.floor(i * a.frames / maxFrames));
  return { id, a, frames: frames.map((f) => C.compose(variant, id, f, sp.shape)) };
});
const pad = 3;
const cellW = Math.max(...rows.map((r) => r.frames[0].w)) * scale + pad;
const rowH = rows.map((r) => r.frames[0].h * scale + pad);
const W = cellW * maxFrames, H = rowH.reduce((a, b) => a + b, 0);
const img = Buffer.alloc(W * H * 4, 255);
let y0 = 0;
rows.forEach((r, ri) => {
  r.frames.forEach((fr, n) => {
    for (let y = 0; y < fr.h; y++) {
      for (let x = 0; x < fr.w; x++) {
        const c = fr.grid[y * fr.w + x];
        const ground = y === fr.oy + C.GROUND;
        const tint = ri % 2 ? [236, 240, 247] : [247, 244, 238];
        const bg = ground ? [200, 205, 215] : ((x >> 3) + (y >> 3)) % 2 ? tint : tint.map((v) => v - 8);
        const col = c ? rgb(c) : bg;
        for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
          const i = ((y0 + y * scale + sy) * W + n * cellW + x * scale + sx) * 4;
          img[i] = col[0]; img[i + 1] = col[1]; img[i + 2] = col[2]; img[i + 3] = 255;
        }
      }
    }
  });
  y0 += rowH[ri];
});
const file = path.join(outDir, `${spId}-${variant}${process.argv[7] ? '-' + list.join('_') : ''}.png`);
fs.writeFileSync(file, png(W, H, img));
console.log(file, '(baris: ' + list.join(', ') + ')');
