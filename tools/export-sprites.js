#!/usr/bin/env node
/*
 * Ekspor semua animasi hewan dari engine JS (art/corgi-hd.js + art/hewan-hd.js)
 * jadi sprite strip PNG + manifest.json untuk aplikasi Swift.
 *
 *   node tools/export-sprites.js [folder-output]
 *
 * Default output: app/Resources/Sprites
 *   manifest.json
 *   <hewan>/<varian>/<animasi>.png   (frame berjajar horizontal, w×frames lebar, h tinggi)
 *   poop.png                         (16×16)
 *
 * Sejak 10 Desember 2026: satu hewan = satu karakter (hanya varian PERTAMA di art/*.js yang diekspor),
 * dan animasi "duo" (tarung corgi, butuh dua hewan sejenis) tidak diekspor lagi.
 *
 * Animasi di C.DRAFT (menunggu persetujuan) tidak diekspor, kecuali VP_EXPORT_DRAFT=1 (buat tes).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('../art/corgi-hd.js');
require('../art/hewan-hd.js');

const outDir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'app', 'Resources', 'Sprites'));

// --- PNG writer (RGBA, tanpa dependensi)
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
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
function paint(buf, bufW, grid, w, h, dx) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = grid[y * w + x];
    if (!c) continue;
    const n = parseInt(c.slice(1), 16);
    const i = (y * bufW + dx + x) * 4;
    buf[i] = (n >> 16) & 255; buf[i + 1] = (n >> 8) & 255; buf[i + 2] = n & 255; buf[i + 3] = 255;
  }
}

// --- Nama dalam bahasa Inggris (dipakai di menu aplikasi)
const SPECIES_EN = { corgi: 'Corgi', kucing: 'Cat', capybara: 'Capybara', dino: 'Dinosaur', panda: 'Panda', rakun: 'Raccoon' };
const ANIM_EN = {
  koran: 'Newspaper break', backflip: 'Backflip', tarung: 'Pick a fight', kentut: 'Toot & panic', gitar: 'Play guitar', selfie: 'Take a selfie', joget: 'Dance',
  gelas: 'Knock over a glass', laser: 'Chase the laser', kardus: 'Get in the box', roti: 'Become bread', zoomies: '3 AM zoomies',
  onsen: 'Soak in the onsen', burung: 'Meditate with birds', tumpuk: 'Orange stacking', buaya: 'Ride a crocodile',
  raung: 'Mighty roar', tangan: 'Tiny arms', api: 'Breathe fire', meteor: 'Run from a meteor', telur: 'Back into the egg',
  bambu: 'Munch bamboo', guling: 'Roly-poly', bersin: 'Big sneeze',
  sampah: 'Dig through the trash', cuci: 'Wash cotton candy', ngendap: 'Sneak a cookie',
  feast: 'Eat favorite food', play: 'Head the ball',
};
// Kalimat balon chat corgi (hewan lain menyimpannya di SPECIES[..].say)
const CORGI_SAY = {
  koran: 'Shh, reading the news', backflip: 'Watch this!', tarung: 'Come at me!', kentut: "Wasn't me!",
  gitar: 'Strum strum~', selfie: 'Say cheese!', joget: "Let's dance!",
};

const ORDER = ['corgi', 'kucing', 'capybara', 'dino', 'panda', 'rakun'];
const manifest = { size: C.SIZE, ground: C.GROUND, species: [] };
let files = 0, bytes = 0;
fs.mkdirSync(outDir, { recursive: true });

for (const spId of ORDER) {
  const sp = C.SPECIES[spId];
  const animOf = (id) => (sp.anims && sp.anims[id]) || C.ANIMS[id];
  const weird = sp.weird.filter((id) => !animOf(id).duo);   // animasi duo (tarung) dibuang
  const v0 = Object.keys(sp.variants)[0];                      // satu karakter per hewan
  // VP_EXPORT_DRAFT=1 (khusus tes): ikut ekspor animasi dasar yang masih draf (C.DRAFT).
  const basic = process.env.VP_EXPORT_DRAFT === '1' ? sp.basic.concat(C.DRAFT || []) : sp.basic;
  const ids = basic.concat(weird);
  const say = Object.assign({}, spId === 'corgi' ? CORGI_SAY : {}, sp.say || {});
  const entry = {
    id: spId, name: SPECIES_EN[spId] || sp.label,
    food: C.FOOD_OF[sp.shape] || null,
    variants: [{ id: v0, name: sp.variants[v0].name }],
    basic, weird,
    anims: {},
  };
  for (const id of ids) {
    const a = animOf(id);
    const f0 = C.compose(v0, id, 0, sp.shape);
    entry.anims[id] = {
      frames: a.frames, fps: a.fps, w: f0.w, h: f0.h, ox: f0.ox, oy: f0.oy,
      name: ANIM_EN[id] || id, say: say[id] || null,
    };
  }
  // Folder lama (varian lain, pasangan tarung) dihapus dulu supaya tidak ikut terbawa ke app.
  fs.rmSync(path.join(outDir, spId), { recursive: true, force: true });
  const jobs = ids.map((id) => [v0, id]);
  for (const [v, id] of jobs) {
    {
      const dir = path.join(outDir, spId, v);
      fs.mkdirSync(dir, { recursive: true });
      const a = entry.anims[id];
      const W = a.w * a.frames;
      const buf = Buffer.alloc(W * a.h * 4, 0);
      for (let f = 0; f < a.frames; f++) {
        const fr = C.compose(v, id, f, sp.shape);
        if (fr.w !== a.w || fr.h !== a.h || fr.ox !== a.ox || fr.oy !== a.oy) throw new Error(`Ukuran frame berubah: ${spId}/${v}/${id}#${f}`);
        paint(buf, W, fr.grid, fr.w, fr.h, f * a.w);
      }
      const data = png(W, a.h, buf);
      fs.writeFileSync(path.join(dir, id + '.png'), data);
      files++; bytes += data.length;
    }
  }
  manifest.species.push(entry);
}

const pp = C.composePoop();
const pbuf = Buffer.alloc(pp.w * pp.h * 4, 0);
paint(pbuf, pp.w, pp.grid, pp.w, pp.h, 0);
fs.writeFileSync(path.join(outDir, 'poop.png'), png(pp.w, pp.h, pbuf));
// Tahap 3: item lepas (makanan favorit, sisanya, bola) 24×16, alas di baris 15.
const FOOD_EN = { tulang: 'Bone biscuit', ikan: 'Fish', semangka: 'Watermelon', daging: 'Drumstick', apel: 'Apple', anggur: 'Grapes' };
fs.mkdirSync(path.join(outDir, 'items'), { recursive: true });
manifest.items = [];
for (const id of [...new Set(Object.values(C.FOOD_OF))].flatMap((f) => [f, f + '-sisa']).concat(['bola'])) {
  const it = C.composeItem(id);
  const b = Buffer.alloc(it.w * it.h * 4, 0);
  paint(b, it.w, it.grid, it.w, it.h, 0);
  fs.writeFileSync(path.join(outDir, 'items', id + '.png'), png(it.w, it.h, b));
  manifest.items.push({ id, name: FOOD_EN[id] || (id === 'bola' ? 'Ball' : id), w: it.w, h: it.h });
  files++;
}
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`${files} sprite strip + poop.png + manifest.json → ${outDir} (${(bytes / 1024).toFixed(0)} KB)`);
