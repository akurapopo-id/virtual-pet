#!/usr/bin/env node
/*
 * Render semua frame satu hewan ke PNG (baris = animasi, kolom = frame).
 * Dipakai untuk mengecek gambar; nanti jadi dasar ekspor sprite sheet.
 *
 *   node tools/contact-sheet.js <hewan|all> <folder-output> [skala]
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const PetArt = require('../art/pets.js');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function sheet(speciesId, scale) {
  const { W, H, ANIMS } = PetArt;
  const anims = Object.keys(ANIMS);
  const maxFrames = Math.max(...anims.map((a) => ANIMS[a].frames));
  const pad = 2 * scale;
  const cellW = W * scale + pad;
  const cellH = H * scale + pad;
  const w = cellW * maxFrames;
  const h = cellH * anims.length;
  const img = Buffer.alloc(w * h * 4, 255);

  anims.forEach((animId, row) => {
    for (let f = 0; f < ANIMS[animId].frames; f++) {
      const grid = PetArt.compose(speciesId, animId, f);
      const ox = f * cellW;
      const oy = row * cellH;
      for (let py = 0; py < H; py++) {
        for (let px = 0; px < W; px++) {
          const c = grid[py * W + px];
          const checker = ((px >> 2) + (py >> 2)) % 2 ? [232, 236, 242] : [246, 248, 251];
          const rgb = c ? hexToRgb(c) : checker;
          for (let sy = 0; sy < scale; sy++) {
            for (let sx = 0; sx < scale; sx++) {
              const i = ((oy + py * scale + sy) * w + ox + px * scale + sx) * 4;
              img[i] = rgb[0]; img[i + 1] = rgb[1]; img[i + 2] = rgb[2]; img[i + 3] = 255;
            }
          }
        }
      }
    }
  });
  return { png: encodePNG(w, h, img), anims };
}

// Satu baris: semua hewan berdampingan untuk satu animasi & frame.
function lineup(animId, frame, scale) {
  const { W, H } = PetArt;
  const ids = Object.keys(PetArt.SPECIES);
  const w = W * scale * ids.length;
  const h = H * scale;
  const img = Buffer.alloc(w * h * 4, 255);
  ids.forEach((id, n) => {
    const grid = PetArt.compose(id, animId, frame);
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const c = grid[py * W + px];
        const rgb = c ? hexToRgb(c) : (((px + py) % 2) ? [236, 240, 245] : [248, 249, 252]);
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const i = ((py * scale + sy) * w + n * W * scale + px * scale + sx) * 4;
            img[i] = rgb[0]; img[i + 1] = rgb[1]; img[i + 2] = rgb[2]; img[i + 3] = 255;
          }
        }
      }
    }
  });
  return encodePNG(w, h, img);
}

const target = process.argv[2] || 'all';
const outDir = process.argv[3] || '.';
const scale = Number(process.argv[4] || 4);
fs.mkdirSync(outDir, { recursive: true });
if (target === 'lineup') {
  const animId = process.argv[5] || 'idle';
  const frame = Number(process.argv[6] || 0);
  const file = path.join(outDir, `lineup-${animId}-${frame}.png`);
  fs.writeFileSync(file, lineup(animId, frame, scale));
  console.log(file);
  process.exit(0);
}
const ids = target === 'all' ? Object.keys(PetArt.SPECIES) : [target];
for (const id of ids) {
  const { png, anims } = sheet(id, scale);
  const file = path.join(outDir, `sheet-${id}.png`);
  fs.writeFileSync(file, png);
  console.log(`${file}  (baris: ${anims.join(', ')})`);
}
