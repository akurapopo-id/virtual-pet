#!/usr/bin/env node
/*
 * Render frame corgi detail ke PNG untuk dicek.
 *
 *   node tools/corgi-sheet.js <folder-output> [skala] [varian] [animasi,...] [maks-frame]
 *
 * Satu file per animasi: semua frame berjajar (atau dibatasi maks-frame,
 * diambil merata). Tanpa daftar animasi = semua.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('../art/corgi-hd.js');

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
const scale = Number(process.argv[3] || 3);
const variant = process.argv[4] || 'merah';
const list = process.argv[5] ? process.argv[5].split(',') : C.BASIC.concat(C.WEIRD);
const maxFrames = Number(process.argv[6] || 0);
fs.mkdirSync(outDir, { recursive: true });

// Mode perbandingan bentuk: baris = bentuk, kolom = berdiri / duduk / senang.
if (process.argv[5] === 'shapes') {
  const shapes = Object.keys(C.SHAPES), poses = ['stand', 'sit', 'happy'];
  const cell = 64 * scale + 6;
  const W = cell * poses.length, H = cell * shapes.length;
  const img = Buffer.alloc(W * H * 4, 255);
  shapes.forEach((sh, r) => poses.forEach((ps, c) => {
    const fr = C.composeShape(variant, sh, ps);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const col = fr.grid[y * 64 + x] ? rgb(fr.grid[y * 64 + x]) : ((x >> 3) + (y >> 3)) % 2 ? [226, 231, 240] : [242, 245, 250];
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
        const i = ((r * cell + y * scale + sy) * W + c * cell + x * scale + sx) * 4;
        img[i] = col[0]; img[i + 1] = col[1]; img[i + 2] = col[2]; img[i + 3] = 255;
      }
    }
  }));
  const file = path.join(outDir, `corgi-${variant}-bentuk.png`);
  fs.writeFileSync(file, png(W, H, img));
  console.log(file, '(baris: ' + shapes.join(', ') + ')');
  process.exit(0);
}

for (const id of list) {
  const anim = C.ANIMS[id];
  let frames = [...Array(anim.frames).keys()];
  if (maxFrames && frames.length > maxFrames) frames = [...Array(maxFrames).keys()].map((i) => Math.floor(i * anim.frames / maxFrames));
  const first = C.compose(variant, id, 0);
  const pad = 4;
  const cw = first.w * scale + pad, ch = first.h * scale;
  const W = cw * frames.length, H = ch;
  const img = Buffer.alloc(W * H * 4);
  frames.forEach((f, n) => {
    const fr = C.compose(variant, id, f);
    for (let y = 0; y < fr.h; y++) {
      for (let x = 0; x < fr.w; x++) {
        const c = fr.grid[y * fr.w + x];
        const ground = y === fr.oy + C.GROUND;
        const bg = ground ? [200, 205, 215] : ((x >> 3) + (y >> 3)) % 2 ? [226, 231, 240] : [242, 245, 250];
        const col = c ? rgb(c) : bg;
        for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) {
          const i = ((y * scale + sy) * W + n * cw + x * scale + sx) * 4;
          img[i] = col[0]; img[i + 1] = col[1]; img[i + 2] = col[2]; img[i + 3] = 255;
        }
      }
    }
  });
  const file = path.join(outDir, `corgi-${variant}-${id}.png`);
  fs.writeFileSync(file, png(W, H, img));
  console.log(file, `(${frames.length} frame)`);
}
