#!/usr/bin/env node
/*
 * Tanam semua script lokal langsung ke HTML preview, biar halaman tetap jalan
 * walau dibuka sebagai file tunggal (misal panel file app yang memuatnya
 * sebagai data: URL, jadi path relatif ../art/*.js tidak bisa di-load).
 *
 * Penanda: <script data-src="../art/corgi-hd.js">…isi…</script>
 * Tag lama <script src="…"></script> otomatis diubah ke bentuk itu.
 * Aman dijalankan berulang: isi tiap tag diganti ulang dari file sumbernya.
 *
 * Pakai: node tools/bundle-preview.js            (semua preview/*.html)
 *        node tools/bundle-preview.js hewan.html  (halaman tertentu)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'preview');
const pages = process.argv.slice(2).length
  ? process.argv.slice(2)
  : fs.readdirSync(dir).filter((f) => f.endsWith('.html'));

const TAG = /<script\s+(?:src|data-src)="([^"]+)"\s*>[\s\S]*?<\/script>/g;

for (const page of pages) {
  const file = path.join(dir, page);
  const html = fs.readFileSync(file, 'utf8');
  let count = 0;
  const out = html.replace(TAG, (m, src) => {
    if (/^[a-z]+:\/\//i.test(src)) return m;
    const code = fs.readFileSync(path.join(dir, src), 'utf8').replace(/<\/script/gi, '<\\/script');
    count++;
    return `<script data-src="${src}">\n${code}\n</script>`;
  });
  fs.writeFileSync(file, out);
  console.log(`${page}: ${count} script ditanam (${(out.length / 1024).toFixed(0)} KB)`);
}
