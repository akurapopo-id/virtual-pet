/*
 * Virtual Pet — corgi pixel art detail (64×64).
 *
 * Gaya baru: tiap bagian badan punya 5 tingkat warna (terang → bayangan gelap)
 * dengan hue-shift, outline cokelat tua per bagian, dan wajah ekspresif.
 *
 * Cara kerja: corgi disusun dari bentuk (elips, poligon) yang diberi "bahan"
 * (bulu oranye, bulu putih, hidung, dst). Tiap bentuk di-raster ke grid 64×64,
 * lalu warnanya dipilih dari arah cahaya (kiri atas) dan dipatok ke 5 tingkat,
 * jadi hasilnya tetap pixel art yang tegas, bukan gradasi halus. Wajah (mata,
 * mulut, alis) dan efek (hati, zzz, bintang) digambar sebagai stempel piksel
 * buatan tangan. Animasi = pose yang digeser per frame, jadi gerakan seperti
 * back flip bisa diputar tanpa pikselnya jadi berantakan.
 *
 * Dipakai di browser (preview) dan Node (ekspor sprite sheet).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CorgiArt = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SIZE = 64;
  const PAW_Y = 57;       // pusat telapak kaki saat berdiri
  const GROUND = 60;      // baris pertama di bawah kaki (garis tanah)
  const B0 = [28, 44.5];  // pusat badan saat berdiri
  const TAU = Math.PI * 2;
  const { sin, cos, abs, max, min, round, floor, sqrt, hypot } = Math;

  // ---------------------------------------------------------------------------
  // Bahan & warna. Ramp: [sorot, terang, dasar, bayangan, bayangan gelap].
  // ---------------------------------------------------------------------------

  const BASE_MATS = {
    white: { ramp: ['#FFFFFF', '#FFF8EF', '#F7E8D9', '#E8CDB8', '#C9A591'], line: '#4E2B24' },
    inner: { ramp: ['#FFD6C6', '#FFB9A8', '#F29789', '#D07574', '#A2565C'], line: '#4E2420' },
    nose: { ramp: ['#A0756C', '#6E4842', '#4A2C28', '#35201D', '#261512'], line: '#1C0E0B' },
    paper: { ramp: ['#FFFFFF', '#FBF7EE', '#EEE7D7', '#D6CCB8', '#B2A58F'], line: '#4A3E34' },
    poop: { ramp: ['#C79058', '#A46B3B', '#83502A', '#62391D', '#452614'], line: '#2C170B' },
    wood: { ramp: ['#FFD08A', '#EDA75C', '#CE8139', '#A35E27', '#74401B'], line: '#3E200E' },
    neck: { ramp: ['#9A6A48', '#7C5236', '#633F29', '#4A2E1E', '#331F14'], line: '#24150C' },
    dark: { ramp: ['#6E6878', '#4C4756', '#36323F', '#25222C', '#18161D'], line: '#0F0D12' },
    screen: { ramp: ['#E2F8FF', '#AEE6FA', '#7CC8EA', '#5AA2CC', '#3E7CA6'], line: '#1C2C3C' },
    gas: { ramp: ['#EEF7C4', '#D6EA97', '#B8D26B', '#95B34B', '#728F35'], line: '#4A5E20' },
    dust: { ramp: ['#FFFFFF', '#F6F1EA', '#E6DDD2', '#CBBFB1', '#A6998A'], line: '#5A4E44' },
    bowl: { ramp: ['#A6DDFF', '#6FBDF3', '#4797D8', '#3374B1', '#245689'], line: '#152E4C' },
    food: { ramp: ['#E8AE70', '#C8864A', '#A6672F', '#814B1F', '#5E3414'], line: '#3A1E0C' },
    ball: { ramp: ['#FFC0B8', '#FF8A80', '#EE5A52', '#C2403C', '#902A2A'], line: '#4A1414' },
    ink: { ramp: ['#3C3431'], line: '#3C3431' },
    // Tahap 3: makanan favorit & mainan
    bone: { ramp: ['#FFFFFF', '#FFF9EC', '#F4E6CC', '#DCC6A2', '#B89E78'], line: '#5A4630' },
    fish: { ramp: ['#E4F2FF', '#B8DAF4', '#88B8E0', '#628EBE', '#44689A'], line: '#1C3050' },
    fishFin: { ramp: ['#FFD8A8', '#FFB874', '#F29446', '#CC7030', '#9A4E1E'], line: '#5A2A0C' },
    melon: { ramp: ['#FFB4B4', '#FF8080', '#F25A5A', '#CC3E44', '#9A2A34'], line: '#5A1420' },
    rind: { ramp: ['#D8F4A0', '#A8DC6A', '#78B848', '#548E34', '#386424'], line: '#1C3A10' },
    meat: { ramp: ['#F2B48A', '#DC8A5E', '#BE6640', '#94482C', '#6A301E'], line: '#3A160A' },
    apple: { ramp: ['#FFC4C0', '#FF7A72', '#E84A44', '#BC3030', '#8A2024'], line: '#4A0E10' },
    appleIn: { ramp: ['#FFFDF0', '#FFF6D8', '#F6E6B4', '#DCC88E', '#B8A26A'], line: '#6A5630' },
    stem: { ramp: ['#B08A60', '#8A6440', '#6A4A2C', '#4E341E', '#362214'], line: '#24160C' },
    grape: { ramp: ['#E8C8FF', '#C08AF0', '#9A5CD6', '#7440AE', '#522C84'], line: '#24103E' },
    leafF: { ramp: ['#C8F09A', '#9CD66A', '#70B444', '#508A30', '#366420'], line: '#1C3A10' },
    ballW: { ramp: ['#FFFFFF', '#FBF8F2', '#ECE6DA', '#D2C8B6', '#ADA08A'], line: '#4A1414' },
  };

  const VARIANTS = {
    merah: {
      name: 'Mochi',
      desc: 'Corgi merah-putih',
      fur: { ramp: ['#FFDDA2', '#FBBE6C', '#EC9543', '#C8692B', '#93441E'], line: '#4A2214' },
      cheek: null, // sama dengan bulu
    },
    tricolor: {
      name: 'Kopi',
      desc: 'Corgi tricolor (lawan tarung)',
      fur: { ramp: ['#7E6E7E', '#5C4F5E', '#403542', '#2D2530', '#1E1820'], line: '#140E14' },
      cheek: { ramp: ['#FFDBA8', '#F6BA78', '#DE8F4E', '#B66934', '#874822'], line: '#4A2214' },
    },
  };

  function matsFor(variantId) {
    const v = VARIANTS[variantId];
    return Object.assign({}, BASE_MATS, { fur: v.fur, cheek: v.cheek || v.fur });
  }

  // Arah cahaya: kiri-atas-depan.
  const LIGHT = (() => { const l = [-0.5, -0.78, 0.5]; const n = hypot(...l); return l.map((x) => x / n); })();

  function toneOf(nx, ny, nz, bias) {
    const l = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2] + (bias || 0);
    if (l > 0.9) return 0;
    if (l > 0.66) return 1;
    if (l > 0.28) return 2;
    if (l > -0.12) return 3;
    return 4;
  }

  // ---------------------------------------------------------------------------
  // Stempel piksel buatan tangan (wajah & efek).
  // ---------------------------------------------------------------------------

  const FACE = {
    e: '#2A1510', H: '#FFFFFF', h: '#9A6455', W: '#FFFFFF', M: '#7A2533',
    T: '#F47A92', t: '#C9506A', b: '#4A2418', p: '#FF8FA8', g: '#3A2622',
    D: '#1F1B24', L: '#6C6A80', s: '#8FD4FF',
  };

  // [peta, pusatX, pusatY]
  const EYES = {
    open: [['.eee.', 'eHHee', 'eHHee', 'eeeee', 'eeehe', '.eee.'], 2, 3],
    big: [['.eeee.', 'eHHeee', 'eHHeee', 'eeeeee', 'eeeehe', 'eeeeee', '.eeee.'], 3, 3],
    half: [['eeeee', '.eee.'], 2, 0],
    happy: [['.eee.', 'e...e'], 2, 0],
    closed: [['e...e', '.eee.'], 2, 0],
    blink: [['eeeee'], 2, 0],
    sqL: [['e....', '.ee..', '...ee', '.ee..', 'e....'], 2, 2],
    sqR: [['....e', '..ee.', 'ee...', '..ee.', '....e'], 2, 2],
    wide: [['.eeee.', 'eWWWWe', 'eWWeWe', 'eWeeWe', 'eWWWWe', '.eeee.'], 2, 3],
    dizzy: [['.eee.', 'e...e', 'e.e.e', 'e..e.', '.ee..'], 2, 2],
  };

  const BROWS = {
    angry: [['bb..', '..bb'], ['..bb', 'bb..']],
    worried: [['..bb', 'bb..'], ['bb..', '..bb']],
    up: [['.bb.', 'b..b'], ['.bb.', 'b..b']],
  };

  // [peta, pusatX]; baris 0 menempel di bawah hidung.
  const MOUTHS = {
    smile: [['...e...', 'e..e..e', '.ee.ee.'], 3],
    open: [['...e...', '.eeeee.', '.eMMMe.', '.eTTTe.', '..eee..'], 3],
    pant: [['...e...', 'e..e..e', '.eeeee.', '..eTTe.', '..eTte.', '...ee..'], 3],
    o: [['..e..', '.eee.', '.eMe.', '.eee.'], 2],
    flat: [['...e...', '.eeeee.'], 3],
    grr: [['...e...', 'eeeeeee', 'eWeWeWe', '.eeeee.'], 3],
    wavy: [['...e...', '.......', '.e.e.e.', 'e.e.e.e'], 3],
    chew: [['...e...', '..eee..', '.e...e.'], 3],
  };

  const GLASSES = {
    // Kacamata baca bulat: lensa 10 piksel terpisah (sama dengan jarak mata).
    read: [['.ggggg.....ggggg.', 'g.....ggggg.....g', 'g.....g...g.....g', 'g.....g...g.....g', 'g.....g...g.....g', '.ggggg.....ggggg.'], 3, 3],
    sun: [['ggggggg...ggggggg', 'gDDDDDgggggDDDDDg', 'gDLDDDg...gDLDDDg', 'gDDDDDg...gDDDDDg', '.gDDDg.....gDDDg.', '..ggg.......ggg..'], 3, 2],
  };

  // Efek: peta + palet + warna outline.
  const FX = {
    heart: { map: ['.rr.rr.', 'rHrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], pal: { r: '#FF5A7E', H: '#FFFFFF' }, line: '#7A1F35' },
    heartS: { map: ['r.r', 'rrr', '.r.'], pal: { r: '#FF7A96' }, line: '#7A1F35' },
    z: { map: ['zzzzzz', '....zz', '...zz.', '..zz..', '.zz...', 'zzzzzz'], pal: { z: '#6F86D6' }, line: null },
    zS: { map: ['zzzz', '..z.', '.z..', 'zzzz'], pal: { z: '#8FA2E2' }, line: null },
    sweat: { map: ['.s.', 'sss', 'sSs', '.s.'], pal: { s: '#8FD4FF', S: '#FFFFFF' }, line: '#2E5E8A' },
    star: { map: ['..y..', '.yyy.', 'yyyyy', '.yyy.', '.y.y.'], pal: { y: '#FFD84A' }, line: '#7A5A10' },
    sparkle: { map: ['..w..', '..w..', 'wwYww', '..w..', '..w..'], pal: { w: '#FFF3B0', Y: '#FFFFFF' }, line: '#B8862A' },
    sparkleS: { map: ['.w.', 'wYw', '.w.'], pal: { w: '#FFF3B0', Y: '#FFFFFF' }, line: '#B8862A' },
    note: { map: ['..nn.', '..n.n', '..n..', 'nnn..', 'nnn..'], pal: { n: '#7A5CFF' }, line: '#2A1A6A' },
    notes: { map: ['..nnnnn', '..n...n', '..n...n', 'nnn.nnn', 'nnn.nnn'], pal: { n: '#FF6FB0' }, line: '#6A1A44' },
    gong: { map: ['..s', '.s.', 's..', 's..', '.s.', '..s'], pal: { s: '#FFFFFF' }, line: '#1B1315' },
    gongB: { map: ['...s', '..s.', '.s..', 's...', 's...', '.s..', '..s.', '...s'], pal: { s: '#FFFFFF' }, line: '#1B1315' },
    bang: { map: ['rrr', 'rrr', 'rrr', '.r.', '...', '.r.'], pal: { r: '#FF4A4A' }, line: '#6A1212' },
    stink: { map: ['.g.', 'g..', 'g..', '.g.', '..g', '..g', '.g.', 'g..'], pal: { g: '#7FAF3E' }, line: null },
    hash: { map: ['.k.k.', 'kkkkk', '.k.k.', 'kkkkk', '.k.k.'], pal: { k: '#FF5A5A' }, line: '#5A1010' },
    at: { map: ['.kkk.', 'k.kkk', 'k.k.k', 'k.kkk', '.kk..'], pal: { k: '#5A8CFF' }, line: '#10205A' },
    bolt: { map: ['..yy', '.yy.', 'yyyy', '..yy', '.yy.', 'yy..'], pal: { y: '#FFE14A' }, line: '#7A5A10' },
    flash: {
      map: ['....w....', '.w..w..w.', '..w.w.w..', '...www...', 'wwwwYwwww', '...www...', '..w.w.w..', '.w..w..w.', '....w....'],
      pal: { w: '#FFFBD0', Y: '#FFFFFF' }, line: '#C9A030',
    },
    fly: { map: ['w.w', '.k.'], pal: { w: '#DDF2FF', k: '#2A2A2A' }, line: null },
    tuft: { map: ['.f', 'ff', 'f.'], pal: { f: '#EC9543' }, line: '#4A2214' },
    tuftD: { map: ['.f', 'ff', 'f.'], pal: { f: '#5C4F5E' }, line: '#140E14' },
    plaster: { map: ['bb..bb', '.bbbb.', '..bb..', '.bbbb.', 'bb..bb'], pal: { b: '#F7D9AE' }, line: '#8A6A40' },
    poof: { map: ['.ww..ww..', 'wwwwwwwww', 'wwwwwwwww', 'sssssssss'], pal: { w: '#F6F1EA', s: '#DCD2C6' }, line: '#9C8F82' },
    poofS: { map: ['.ww.', 'wwww', 'ssss'], pal: { w: '#F6F1EA', s: '#DCD2C6' }, line: '#9C8F82' },
    heart99: { map: ['.rr.rr.', 'rHrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], pal: { r: '#FF3E6C', H: '#FFFFFF' }, line: '#7A1F35' },
  };

  // ---------------------------------------------------------------------------
  // Matematika kecil
  // ---------------------------------------------------------------------------

  const rot2 = (x, y, a) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = (t) => max(0, min(1, t));
  const ease = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
  // Angka acak deterministik dari bilangan bulat (supaya frame selalu sama).
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

  // ---------------------------------------------------------------------------
  // Raster: tiap lapisan punya grid sementara (bahan + tingkat warna).
  // ---------------------------------------------------------------------------

  function makeTarget(w, h) {
    return { w, h, color: new Array(w * h).fill(null), owner: new Array(w * h).fill(null) };
  }

  function rasterEll(tmp, p) {
    const { w, h } = tmp;
    const pw = p.pw || 2;
    const R = max(p.rx, p.ry) + 1.5;
    const x0 = max(0, floor(p.cx - R)), x1 = min(w - 1, Math.ceil(p.cx + R));
    const y0 = max(0, floor(p.cy - R)), y1 = min(h - 1, Math.ceil(p.cy + R));
    const ca = cos(p.a || 0), sa = sin(p.a || 0);
    for (let y = y0; y <= y1; y++) {
      if (p.minY != null && y < p.minY) continue;
      if (p.maxY != null && y > p.maxY) continue;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - p.cx, dy = y + 0.5 - p.cy;
        const lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
        const u = lx / p.rx, v = ly / p.ry;
        const d = pw === 2 ? u * u + v * v : abs(u) ** pw + abs(v) ** pw;
        if (d > 1) continue;
        const i = y * w + x;
        if ((p.clip || p.shadeOnly) && !tmp.mat[i]) continue;
        if (p.shadeOnly) { tmp.tone[i] = max(tmp.tone[i], p.shadeOnly); tmp.fixed[i] = 1; continue; }
        let tone;
        if (p.tone != null) tone = p.tone;
        else {
          let gu = pw === 2 ? u : Math.sign(u) * abs(u) ** (pw - 1);
          let gv = pw === 2 ? v : Math.sign(v) * abs(v) ** (pw - 1);
          const gl = hypot(gu, gv) || 1;
          const s = min(1, sqrt(d));
          gu = gu / gl * s; gv = gv / gl * s;
          const nx = gu * ca - gv * sa, ny = gu * sa + gv * ca;
          const nz = sqrt(max(0, 1 - s * s));
          // fuzz: batas warna dibuat bergerigi seperti gumpalan bulu
          const fz = p.fuzz ? p.fuzz * (sin(u * 9 + v * 3.5) * 0.65 + sin(v * 8 - u * 2.5) * 0.35) : 0;
          tone = toneOf(nx * (tmp.lx || 1), ny, nz, fz);
        }
        tmp.mat[i] = typeof p.mat === 'function' ? p.mat(u, v) : p.mat;
        tmp.tone[i] = tone + (p.dark || 0);
        tmp.fixed[i] = p.tone != null ? 1 : 0;
      }
    }
  }

  function inPoly(pts, x, y) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function rasterPoly(tmp, p) {
    const { w, h } = tmp;
    const xs = p.pts.map((q) => q[0]), ys = p.pts.map((q) => q[1]);
    const cx = xs.reduce((a, b) => a + b) / xs.length, cy = ys.reduce((a, b) => a + b) / ys.length;
    const R = max(...p.pts.map((q) => hypot(q[0] - cx, q[1] - cy)));
    for (let y = max(0, floor(min(...ys))); y <= min(h - 1, Math.ceil(max(...ys))); y++) {
      for (let x = max(0, floor(min(...xs))); x <= min(w - 1, Math.ceil(max(...xs))); x++) {
        if (!inPoly(p.pts, x + 0.5, y + 0.5)) continue;
        const i = y * w + x;
        if (p.clip && !tmp.mat[i]) continue;
        const u = (x + 0.5 - cx) / R * 0.85, v = (y + 0.5 - cy) / R * 0.85;
        tmp.mat[i] = typeof p.mat === 'function' ? p.mat(u, v) : p.mat;
        tmp.tone[i] = (p.tone != null ? p.tone : toneOf(u * (tmp.lx || 1), v, sqrt(max(0, 1 - u * u - v * v)))) + (p.dark || 0);
        tmp.fixed[i] = p.tone != null ? 1 : 0;
      }
    }
  }

  // Rapikan piksel nyasar: piksel yang tingkat warnanya beda dari semua
  // tetangga sebahan ikut warna mayoritas tetangganya.
  function cleanup(tmp) {
    const { w, h, mat, tone } = tmp;
    const out = tone.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!mat[i]) continue;
        if (tmp.fixed && tmp.fixed[i]) continue;
        const nb = [i - 1, i + 1, i - w, i + w].filter((j) => mat[j] === mat[i]);
        if (nb.length < 3 || nb.some((j) => tone[j] === tone[i])) continue;
        const count = {};
        for (const j of nb) count[tone[j]] = (count[tone[j]] || 0) + 1;
        out[i] = +Object.keys(count).sort((a, b) => count[b] - count[a])[0];
      }
    }
    tmp.tone = out;
  }

  /**
   * Gaya "rata": 5 tingkat warna diringkas jadi dasar / bayangan / bayangan
   * gelap, lalu tepi atas & depan (kanan) diberi kilau 1 piksel. Ramp gaya
   * ini: [kilau, dasar, bayangan, bayangan gelap].
   */
  function flatten(tmp, soft, T, group) {
    // Tepi yang menempel ke bagian segrup (mis. telinga ke kepala) dianggap
    // menyatu: tidak diberi kilau, sama seperti tidak diberi outline.
    const joined = (j) => group && T && T.owner[j] === group;
    const { w, h, mat, tone, fixed } = tmp;
    for (let i = 0; i < w * h; i++) {
      if (!mat[i] || fixed[i]) continue;
      tone[i] = soft === 2 ? 1 : soft ? (tone[i] <= 3 ? 1 : 2) : tone[i] <= 2 ? 1 : tone[i] === 3 ? 2 : 3;
    }
    const out = tone.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!mat[i] || tone[i] !== 1 || fixed[i]) continue;
        const upEmpty = y === 0 || (!mat[i - w] && !joined(i - w));
        const rightEmpty = x === w - 1 || (!mat[i + 1] && !joined(i + 1));
        if (upEmpty || rightEmpty) out[i] = 0;
      }
    }
    tmp.tone = out;
  }

  /** Gambar satu lapisan (kumpulan bentuk) + outline ke target. */
  function drawLayer(T, layer, mats) {
    const { w, h } = T;
    const tmp = { w, h, mat: new Array(w * h).fill(null), tone: new Int8Array(w * h), fixed: new Uint8Array(w * h), lx: layer.lightFromRight ? -1 : 1 };
    for (const p of layer.prims) {
      if (!p) continue;
      if (p.kind === 'poly') rasterPoly(tmp, p); else rasterEll(tmp, p);
    }
    if (layer.cleanup !== false) cleanup(tmp);
    if (layer.style === 'flat') flatten(tmp, layer.soft, T, layer.group);
    const group = layer.group || null;
    if (layer.outline !== false) {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (tmp.mat[i]) continue;
          let m = null;
          if (x > 0 && tmp.mat[i - 1]) m = tmp.mat[i - 1];
          else if (x < w - 1 && tmp.mat[i + 1]) m = tmp.mat[i + 1];
          else if (y > 0 && tmp.mat[i - w]) m = tmp.mat[i - w];
          else if (y < h - 1 && tmp.mat[i + w]) m = tmp.mat[i + w];
          if (!m) continue;
          if (group && T.owner[i] === group) continue; // menyatu dengan bagian segrup
          // Garis di dalam badan (menimpa bagian lain) boleh lebih lembut dari siluet.
          T.color[i] = T.color[i] && mats[m].inner ? mats[m].inner : mats[m].line;
          T.owner[i] = group;
        }
      }
    }
    for (let i = 0; i < w * h; i++) {
      const m = tmp.mat[i];
      if (!m) continue;
      const ramp = mats[m].ramp;
      T.color[i] = ramp[max(0, min(ramp.length - 1, tmp.tone[i]))];
      T.owner[i] = group;
    }
  }

  /** Tempel stempel piksel; outline 4-arah opsional. */
  function drawStamp(T, map, pal, x0, y0, line) {
    x0 = round(x0); y0 = round(y0);
    const mh = map.length, mw = map[0].length;
    const ink = (x, y) => x >= 0 && y >= 0 && x < mw && y < mh && map[y][x] !== '.';
    if (line) {
      for (let y = -1; y <= mh; y++) {
        for (let x = -1; x <= mw; x++) {
          if (ink(x, y)) continue;
          if (!(ink(x - 1, y) || ink(x + 1, y) || ink(x, y - 1) || ink(x, y + 1))) continue;
          put(T, x0 + x, y0 + y, line);
        }
      }
    }
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (ink(x, y)) put(T, x0 + x, y0 + y, pal[map[y][x]]);
  }

  function put(T, x, y, c) {
    if (x < 0 || y < 0 || x >= T.w || y >= T.h) return;
    T.color[y * T.w + x] = c;
  }

  function fx(T, name, x, y, alt) {
    const f = FX[name];
    drawStamp(T, f.map, alt || f.pal, x - floor(f.map[0].length / 2), y - floor(f.map.length / 2), f.line);
  }

  // ---------------------------------------------------------------------------
  // Pose & penyusun corgi
  // ---------------------------------------------------------------------------

  const HIPS = { fn: [10.5, 4.5], ff: [13, 3], bn: [-10, 4.5], bf: [-7.5, 3] };

  // Bentuk badan. 'klasik' = bentuk yang dipakai animasi sekarang; sisanya
  // pilihan bentuk lain (baru gambar diam, belum dianimasikan).
  const SHAPES = {
    klasik: {
      label: 'A · Sekarang', desc: 'Bentuk yang ada di preview sebelumnya',
      body: { rx: 16.5, ry: 9.5, pw: 2.4, dx: 0 }, chest: { c: [13.5, -1], rx: 5.5, ry: 7.5 },
      head: { at: [17, -15], rx: 12.5, ry: 10.5, pw: 2.1 },
      earF: [[-12.5, -1], [-2, -9.5], [-8.5, -18.5], [-11, -18.5]],
      earN: [[5, -10], [14.5, -1], [14, -18.5], [11.5, -18.5]],
      muzzle: { c: [3, 5.3], rx: 6.3, ry: 4.4 }, nose: { c: [3, 2.4], rx: 2.5, ry: 1.7 },
      eyes: [[-2, -1.5], [8, -1.5]], mouthAt: [3, 4.2], blushAt: [[-6.5, 3], [12, 3]],
      hips: HIPS, leg: { rx: 3.3, paw: [3.8, 2.3] },
      tail: { kind: 'pom', base: [-14, -5], dist: 4, rx: 5.6, ry: 3.3 },
      thigh: { c: [-10.5, 2.5], r: [5.8, 5.8] },
    },
    bulat: {
      label: 'B · Bulat imut', desc: 'Kepala besar, badan pendek gemuk, mata lebih besar',
      body: { rx: 13.5, ry: 10.5, pw: 2.1, dx: 3 }, chest: { c: [10.5, -1], rx: 5, ry: 7 },
      head: { at: [12, -15], rx: 15, ry: 13, pw: 2.0 },
      earF: [[-14.5, -3], [-4, -11.5], [-10, -20.5], [-13.5, -19]],
      earN: [[5, -12], [16.5, -3], [16, -19], [12.5, -20.5]],
      muzzle: { c: [2.5, 6.8], rx: 6.6, ry: 4.6 }, nose: { c: [2.5, 3.9], rx: 2.6, ry: 1.8 },
      eyes: [[-4, 0], [9, 0]], eyeBig: true, mouthAt: [2.5, 5.7], blushAt: [[-9, 5], [14, 5]], blush: true,
      hips: { fn: [8, 5.5], ff: [10.5, 4], bn: [-7.5, 5.5], bf: [-5, 4] }, leg: { rx: 3.7, paw: [4, 2.5] },
      tail: { kind: 'pom', base: [-11, -5], dist: 3.2, rx: 4.8, ry: 4.4 },
      thigh: { c: [-8, 3], r: [5.6, 5.6] },
    },
    roti: {
      label: 'C · Roti tawar', desc: 'Badan panjang kotak, tanpa ekor, bokong putih "roti", telinga lebih tinggi',
      body: { rx: 18, ry: 10, pw: 3.0, dx: -1 }, chest: { c: [15, -0.5], rx: 5, ry: 7.5 },
      head: { at: [18, -14.5], rx: 12, ry: 10, pw: 2.6 },
      earF: [[-12, -1.5], [-1.5, -9], [-8, -21.5], [-10.5, -21.5]],
      earN: [[5, -9.5], [14, -1.5], [13.5, -21.5], [11, -21.5]],
      muzzle: { c: [3.5, 5.4], rx: 6.8, ry: 4.2 }, nose: { c: [4, 2.5], rx: 2.6, ry: 1.7 },
      eyes: [[-2, -1.5], [8, -1.5]], mouthAt: [4, 4.3], blushAt: [[-6.5, 3], [12, 3]],
      hips: { fn: [12, 5.5], ff: [14.5, 4], bn: [-11.5, 5.5], bf: [-9, 4] }, leg: { rx: 3.5, paw: [3.9, 2.3] },
      tail: { kind: 'butt', c: [-15.5, 0.5], rx: 4, ry: 6.5 },
      thigh: { c: [-11.5, 2.5], r: [6.5, 6.5] },
    },
    lebat: {
      label: 'D · Bulu lebat', desc: 'Bulu dada mengembang, pipi berbulu, ekor besar melengkung ke atas',
      body: { rx: 16, ry: 9.5, pw: 2.3, dx: 0 }, chest: null, ruff: { c: [12.5, -1.5], r: [7, 9] },
      head: { at: [17, -15], rx: 12.5, ry: 10.5, pw: 2.1 }, cheekTufts: true,
      earF: [[-12.5, -1], [-2, -9.5], [-8.5, -18.5], [-11, -18.5]],
      earN: [[5, -10], [14.5, -1], [14, -18.5], [11.5, -18.5]],
      muzzle: { c: [3, 5.3], rx: 6.3, ry: 4.4 }, nose: { c: [3, 2.4], rx: 2.5, ry: 1.7 },
      eyes: [[-2, -1.5], [8, -1.5]], mouthAt: [3, 4.2], blushAt: [[-6.5, 3], [12, 3]],
      hips: HIPS, leg: { rx: 3.3, paw: [3.8, 2.3] },
      tail: { kind: 'plume', base: [-13, -7], dist: 6.5, rx: 8.5, ry: 4.2 },
      thigh: { c: [-10.5, 2.5], r: [5.8, 5.8] },
    },
    depan: {
      label: 'E · Hadap depan', desc: 'Duduk menghadap kamu seperti maskot; badan di belakang kepala',
      front: true, sitOnly: true,
    },
    persisCorgi: {
      label: 'I · Corgi dari contoh', desc: 'Gambar H yang diubah jadi corgi: telinga besar tegak (menyatu dengan kepala), bulu oranye, kaki lebih pendek',
      sprite: 'corgi', sitOnly: true, onePose: true,
    },
    persis: {
      label: 'H · Persis contoh', desc: 'Disalin piksel per piksel dari gambar contohmu (42×56 piksel, menghadap kiri)',
      sprite: 'ref', sitOnly: true, onePose: true,
    },
    corgiref: {
      label: 'G · Corgi gaya contoh', desc: 'Gaya contohmu versi corgi: telinga besar tegak, wajah rubah, kalung putih, kaki pendek, bokong montok',
      corgiRef: true, sitOnly: true,
    },
    mancung: {
      label: 'F · Moncong mancung', desc: 'Sesuai contohmu: moncong panjang, kepala 3/4, telinga terlipat, warna rata dengan kilau tepi, outline hitam tebal',
      puppy: true, sitOnly: true,
    },
  };

  function pose(o) {
    const p = Object.assign({
      bx: 0, by: 0, tilt: 0, bodyRy: 9.5,
      rot: 0, pivot: null, gx: 0, gy: 0, sqx: 1, sqy: 1,
      hx: 0, hy: 0, ht: 0, earL: 0, earR: 0, tail: 0.9,
      eyes: 'open', eyesR: null, look: [0, 0], mouth: 'smile', brows: null, blush: false, glasses: null,
      mode: 'stand', pawsFront: false, layers: {}, fx: null, shape: null,
    }, o);
    const st = { a: 0, plant: true };
    p.legs = Object.assign({ fn: st, ff: st, bn: st, bf: st }, o.legs || {});
    return p;
  }

  const SIT = {
    mode: 'sit', tilt: -0.8, bx: -3, by: 0, hx: 10, hy: 2, tail: 0.6,
    legs: { fn: { a: 0, plant: true }, ff: { a: 0.02, plant: true }, bn: { a: -1.5, len: 6 }, bf: { a: -1.5, len: 6 } },
  };

  const LIE = {
    mode: 'lie', bx: -5, by: 5.5, bodyRy: 8, hx: 4, hy: 10, ht: 0.04, earL: -0.3, earR: 0.3, tail: -0.1, pawsFront: true,
    legs: { fn: { a: -1.48, len: 8 }, ff: { a: -1.42, len: 8 }, bn: { a: -1.35, len: 5 }, bf: { a: -1.3, len: 5 } },
  };

  function makeXf(o, off) {
    const c = cos(o.rot), s = sin(o.rot);
    const pv = o.pivot || [B0[0] + o.bx, B0[1] + o.by];
    return {
      pt(x, y) {
        x = 28 + (x - 28) * o.sqx;
        y = GROUND + (y - GROUND) * o.sqy;
        const dx = x - pv[0], dy = y - pv[1];
        return [pv[0] + dx * c - dy * s + o.gx + off[0], pv[1] + dx * s + dy * c + o.gy + off[1]];
      },
      ang: (a) => a + o.rot,
    };
  }

  /**
   * Susun corgi ke target T. off = posisi kotak 64×64 di dalam kanvas.
   * Kembalikan helper (posisi kepala dsb.) untuk efek di luar corgi.
   */
  function drawCorgi(T, o, variantId, off) {
    const SH = SHAPES[o.shape || 'klasik'];
    if (SH.draw) return SH.draw(T, o, variantId, off);
    if (SH.adjust) o = SH.adjust(o);
    if (SH.front) return drawFront(T, o, variantId, off);
    if (SH.puppy) return drawPuppy(T, o, variantId, off);
    if (SH.sprite) return drawRefSprite(T, SH.sprite === 'corgi' ? CORGI_SPRITE : REF_SPRITE, variantId, off);
    if (SH.corgiRef) return drawCorgiRef(T, o, variantId, off);
    const mats = SH.mats ? SH.mats(variantId) : matsFor(variantId);
    const X = makeXf(o, off);
    const B = [B0[0] + o.bx + SH.body.dx, B0[1] + o.by];
    const bw = (lx, ly) => { const r = rot2(lx, ly, o.tilt); return [B[0] + r[0], B[1] + r[1]]; };
    const H = (() => { const p = bw(SH.head.at[0], SH.head.at[1]); return [p[0] + o.hx, p[1] + o.hy]; })();
    const hw = (lx, ly) => { const r = rot2(lx, ly, o.ht); return [H[0] + r[0], H[1] + r[1]]; };
    const E = (c, rx, ry, a, mat, extra) => {
      const p = X.pt(c[0], c[1]);
      return Object.assign({ kind: 'ell', cx: p[0], cy: p[1], rx: rx * o.sqx, ry: ry * o.sqy, a: X.ang(a), mat }, extra);
    };
    const Pg = (pts, mat, extra) => Object.assign({ kind: 'poly', pts: pts.map((q) => X.pt(q[0], q[1])), mat }, extra);
    // help.H dipakai efek (zzz, hati, keringat) yang diukur dari kepala bentuk A;
    // kepala yang lebih besar menggeser titik itu ke atas supaya efek tidak menimpa kepala.
    const fxUp = SH.head ? SH.head.ry - 10.5 : 0;
    const help = { E, Pg, bw, hw, X, H: [H[0], H[1] - fxUp], Hc: H, B, o, SH, variant: variantId };
    const extra = (slot) => {
      const fn = o.layers[slot];
      if (!fn) return;
      const out = fn(help);
      for (const l of Array.isArray(out) ? out : [out]) if (l) drawLayer(T, Array.isArray(l) ? { prims: l, group: 'prop-' + slot } : l, mats);
    };

    // --- kaki
    const legPrims = (k, dark) => {
      const lg = o.legs[k];
      const hp = bw(SH.hips[k][0], SH.hips[k][1]);
      const arm = SH.arms && k[0] === 'f';
      // Lengan pendek (dino): tidak pernah menapak, sudutnya diredam.
      const a = arm ? SH.arms.a + (lg.plant ? 0.4 * (lg.a || 0) : 0.6 * (lg.a || 0)) : (lg.a || 0);
      let len = arm ? SH.arms.len : lg.len != null ? lg.len : 8;
      if (lg.plant && !arm) len = (PAW_Y - hp[1]) / max(0.35, cos(a));
      if (!arm) len -= lg.lift || 0;
      const d = [-sin(a), cos(a)], f = [cos(a), sin(a)];
      const sock = k[0] === 'f' ? -1.1 : 0.05;
      const mid = [hp[0] + d[0] * len * 0.5, hp[1] + d[1] * len * 0.5];
      const end = [hp[0] + d[0] * len + f[0] * 0.9, hp[1] + d[1] * len + f[1] * 0.9];
      const rx = arm ? SH.arms.rx : SH.leg.rx, paw = arm ? SH.arms.paw : SH.leg.paw;
      return {
        leg: E(mid, rx, len * 0.5 + 1.7, a, SH.legMat ? SH.legMat(k) : (u, v) => (v > sock ? 'white' : 'fur'), { dark }),
        paw: E(end, paw[0], paw[1], a * 0.5, SH.pawMat || 'white', { dark }),
      };
    };

    extra('back');

    // --- ekor
    const TL = SH.tail || {};
    if (SH.tailPrims) {
      const prims = o.tail != null ? SH.tailPrims(help) : null;
      if (prims) drawLayer(T, { group: 'tail', prims }, mats);
    } else if (o.tail != null && TL.kind !== 'butt') {
      const ta = o.tail + o.tilt + (TL.kind === 'plume' ? 0.55 : 0);
      const base = bw(TL.base[0], TL.base[1]);
      const dir = rot2(-1, 0, ta);
      const c = [base[0] + dir[0] * TL.dist, base[1] + dir[1] * TL.dist];
      const prims = [E(c, TL.rx, TL.ry, ta, (u) => (u < -0.6 ? 'white' : 'fur'), { fuzz: 0.12 })];
      if (TL.kind === 'plume') {
        // ujung ekor melengkung ke depan di atas punggung
        const tip = rot2(-1, 0, ta + 0.9);
        prims.push(E([c[0] + dir[0] * 5 + tip[0] * 3.5, c[1] + dir[1] * 5 + tip[1] * 3.5], 4.2, 3.4, ta + 1.3, (u) => (u < 0.1 ? 'white' : 'fur'), { fuzz: 0.12 }));
      }
      drawLayer(T, { group: 'tail', prims }, mats);
    }

    // --- kaki jauh (lebih gelap)
    if (SH.backExtra) drawLayer(T, { group: 'backExtra', prims: SH.backExtra(help) }, mats);
    const far = ['bf', 'ff'].map((k) => legPrims(k, 1));
    drawLayer(T, { group: 'far', prims: far.flatMap((l) => [l.leg, l.paw]) }, mats);

    // --- badan
    const bodyMat = SH.bodyMat || ((u, v) => (v > 0.4 - 1.25 * max(0, u - 0.3) + 0.07 * sin(u * 23) ? 'white' : 'fur'));
    const bodyRy = SH.body.ry + (o.bodyRy - 9.5);
    const bodyPrims = [E(B, SH.body.rx, bodyRy, o.tilt, bodyMat, { pw: SH.body.pw, fuzz: 0.1 })];
    if (SH.chest) bodyPrims.push(E(bw(SH.chest.c[0], SH.chest.c[1]), SH.chest.rx, SH.chest.ry, o.tilt, SH.chest.mat || 'white', { fuzz: 0.12 }));
    if (SH.bodyExtra) bodyPrims.push(...SH.bodyExtra(help));
    if (TL.kind === 'butt') bodyPrims.push(E(bw(TL.c[0], TL.c[1]), TL.rx, TL.ry, o.tilt, 'white', { fuzz: 0.12 }));
    drawLayer(T, { group: 'body', prims: bodyPrims }, mats);

    // --- kaki dekat + paha
    const near = ['bn', 'fn'].map((k) => legPrims(k, 0));
    drawLayer(T, { group: 'body', prims: near.flatMap((l) => (o.pawsFront && l === near[1] ? [l.leg] : [l.leg, l.paw])) }, mats);
    const thighC = o.mode === 'sit' ? bw(-9, 1) : o.mode === 'lie' ? bw(-10, 1.5) : bw(SH.thigh.c[0], SH.thigh.c[1]);
    const thighR = o.mode === 'sit' ? [7, 6] : SH.thigh.r;
    drawLayer(T, { group: o.mode === 'sit' ? 'thigh' : 'body', prims: [E(thighC, thighR[0], thighR[1], o.tilt, SH.thighMat || ((u, v) => (v > 0.5 + 0.1 * sin(u * 17) ? 'white' : 'fur')), { fuzz: 0.1 })] }, mats);

    if (SH.ruff) {
      // bulu dada mengembang: bintang bergerigi putih
      const c = bw(SH.ruff.c[0], SH.ruff.c[1]);
      const pts = [];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU + o.tilt;
        const r = i % 2 ? 0.86 : 1;
        pts.push([c[0] + cos(a) * SH.ruff.r[0] * r, c[1] + sin(a) * SH.ruff.r[1] * r]);
      }
      drawLayer(T, { group: 'ruff', prims: [Pg(pts, 'white')] }, mats);
    }

    extra('afterBody');

    // --- telinga
    const earPts = (pts, ang) => {
      const pv = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      return pts.map(([x, y]) => { const r = rot2(x - pv[0], y - pv[1], ang); return hw(pv[0] + r[0], pv[1] + r[1]); });
    };
    const innerOf = (pts) => {
      const n = pts.length;
      const c = [pts.reduce((a, q) => a + q[0], 0) / n, pts.reduce((a, q) => a + q[1], 0) / n];
      const base = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      return pts.map((q, i) => {
        const t = i >= 2 ? 0.32 : 0.45;
        return [lerp(q[0], c[0], t) + (base[0] - c[0]) * 0.25, lerp(q[1], c[1], t) + (base[1] - c[1]) * 0.25];
      });
    };
    if (SH.earsPrims) drawLayer(T, { group: 'ears', prims: SH.earsPrims(help) }, mats);
    else if (SH.earF) {
      const earF = earPts(SH.earF, o.earL);
      const earN = earPts(SH.earN, o.earR);
      drawLayer(T, {
        group: 'ears', prims: [
          Pg(earF, 'fur', { dark: 1 }), Pg(innerOf(earF), 'inner', { dark: 1, clip: true }),
          Pg(earN, 'fur'), Pg(innerOf(earN), 'inner', { clip: true }),
        ],
      }, mats);
    }

    // --- kepala
    const headMat = SH.headMat || ((u, v) => {
      const fu = u - 0.26;
      const wdt = 0.08 + 0.62 * max(0, v + 0.1);
      if (abs(fu) < wdt || v > 0.55 + 0.06 * sin(u * 19)) return 'white';
      return v > -0.05 ? 'cheek' : 'fur';
    });
    const headPrims = [E(H, SH.head.rx, SH.head.ry, o.ht, headMat, { pw: SH.head.pw, fuzz: 0.08 })];
    if (SH.cheekTufts) {
      // jambang berbulu mencuat di pipi belakang (sisi kiri gambar)
      const r = SH.head.rx;
      const pts = [[-r + 4, -1], [-r - 2.5, 1], [-r + 0.5, 2.8], [-r - 3, 5], [-r + 0.5, 6.2], [-r - 1.5, 8.5], [-r + 4.5, 8]];
      headPrims.push(Pg(pts.map((q) => hw(q[0], q[1])), 'cheek'));
    }
    if (SH.headExtra) headPrims.push(...SH.headExtra(help));
    if (SH.muzzle) headPrims.push(E(hw(SH.muzzle.c[0], SH.muzzle.c[1]), SH.muzzle.rx, SH.muzzle.ry, o.ht, SH.muzzle.mat || 'white', SH.muzzle.extra));
    if (SH.nose) headPrims.push(E(hw(SH.nose.c[0], SH.nose.c[1]), SH.nose.rx, SH.nose.ry, o.ht, SH.nose.mat || 'nose'));
    drawLayer(T, { group: 'head', prims: headPrims }, mats);

    // --- wajah
    const P = (q) => X.pt(q[0], q[1]);
    const eyeAt = SH.eyes.map((e) => P(hw(e[0], e[1])));
    if (o.blush || SH.blush) {
      for (const b of SH.blushAt) { const q = P(hw(b[0], b[1])); drawStamp(T, ['ppp'], FACE, q[0] - 1, q[1], null); }
    }
    eyeAt.forEach((q, i) => {
      let kind = i === 1 && o.eyesR ? o.eyesR : o.eyes;
      if (kind === 'sq') kind = i === 0 ? 'sqL' : 'sqR';
      if (kind === 'open' && SH.eyeOpen) kind = SH.eyeOpen;
      else if (kind === 'open' && SH.eyeBig) kind = 'big';
      // Hewan bermata di atas bercak gelap (panda) mengganti stempel mata dengan versi terang.
      if (SH.eyeSwap && SH.eyeSwap[kind]) kind = SH.eyeSwap[kind];
      const [map, cx, cy] = EYES[kind];
      drawStamp(T, map, FACE, q[0] - cx + o.look[0], q[1] - cy + o.look[1], null);
      if (o.brows) drawStamp(T, BROWS[o.brows][i], FACE, q[0] - 2, q[1] - 6, null);
    });
    if (o.glasses) {
      const [map, cx, cy] = GLASSES[o.glasses];
      drawStamp(T, map, FACE, eyeAt[0][0] - cx, eyeAt[0][1] - cy, null);
    }
    if (o.mouth) {
      const [map, cx] = MOUTHS[(SH.mouthSwap && SH.mouthSwap[o.mouth]) || o.mouth];
      const q = P(hw(SH.mouthAt[0], SH.mouthAt[1]));
      drawStamp(T, map, FACE, q[0] - cx, q[1], null);
    }
    help.eyeAt = eyeAt; help.P = P;
    if (SH.decor) SH.decor(T, help);

    if (o.pawsFront) drawLayer(T, { group: 'paws', prims: [near[1].paw] }, mats);

    extra('front');
    extra('top');

    if (o.fx) o.fx(T, help);
    return help;
  }

  /** Corgi duduk menghadap depan (maskot). Hanya gambar diam. */
  function drawFront(T, o, variantId, off) {
    const mats = matsFor(variantId);
    const X = makeXf(Object.assign({}, o, { rot: 0, pivot: [32, 44] }), off);
    const E = (c, rx, ry, a, mat, extra) => { const p = X.pt(c[0], c[1]); return Object.assign({ kind: 'ell', cx: p[0], cy: p[1], rx, ry, a, mat }, extra); };
    const Pg = (pts, mat, extra) => Object.assign({ kind: 'poly', pts: pts.map((q) => X.pt(q[0], q[1])), mat }, extra);
    const wag = o.tail != null ? o.tail - 0.9 : 0;

    drawLayer(T, { group: 'tail', prims: [E([48 + wag * 2, 41], 6.5, 4, -0.7 + wag * 0.3, (u) => (u > 0.55 ? 'white' : 'fur'), { fuzz: 0.12 })] }, mats);
    drawLayer(T, { group: 'haunch', prims: [
      E([19.5, 51.5], 8, 6.5, 0, 'fur', { fuzz: 0.1 }), E([44.5, 51.5], 8, 6.5, 0, 'fur', { fuzz: 0.1, dark: 1 }),
      E([16.5, 57.5], 4.2, 2.4, 0, 'white'), E([47.5, 57.5], 4.2, 2.4, 0, 'white', { dark: 1 }),
    ] }, mats);
    const bodyMat = (u, v) => (abs(u) < 0.5 + 0.35 * max(0, v) + 0.06 * sin(v * 20) ? 'white' : 'fur');
    drawLayer(T, { group: 'body', prims: [E([32, 46], 13, 12, 0, bodyMat, { pw: 2.2, fuzz: 0.1 }), E([32, 40], 9, 7, 0, 'white', { fuzz: 0.12 })] }, mats);
    drawLayer(T, { group: 'legL', prims: [E([27, 52], 3.5, 6.5, 0, 'white'), E([27, 57.8], 4, 2.4, 0, 'white')] }, mats);
    drawLayer(T, { group: 'legR', prims: [E([37, 52], 3.5, 6.5, 0, 'white'), E([37, 57.8], 4, 2.4, 0, 'white')] }, mats);

    const earL = [[17, 22], [27, 12.5], [16.5, 1.5], [13.5, 3]];
    const earR = earL.map(([x, y]) => [64 - x, y]);
    const innerOf = (pts) => {
      const c = [pts.reduce((a, q) => a + q[0], 0) / 4, pts.reduce((a, q) => a + q[1], 0) / 4];
      const base = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2];
      return pts.map((q, i) => { const t = i >= 2 ? 0.32 : 0.45; return [lerp(q[0], c[0], t) + (base[0] - c[0]) * 0.25, lerp(q[1], c[1], t) + (base[1] - c[1]) * 0.25]; });
    };
    drawLayer(T, { group: 'ears', prims: [Pg(earL, 'fur'), Pg(innerOf(earL), 'inner', { clip: true }), Pg(earR, 'fur', { dark: 1 }), Pg(innerOf(earR), 'inner', { clip: true, dark: 1 })] }, mats);

    const headMat = (u, v) => {
      const wdt = 0.07 + 0.6 * max(0, v + 0.1);
      if (abs(u) < wdt || v > 0.55 + 0.06 * sin(u * 19)) return 'white';
      return v > -0.05 ? 'cheek' : 'fur';
    };
    drawLayer(T, { group: 'head', prims: [
      E([32, 25], 15, 12, 0, headMat, { pw: 2.1, fuzz: 0.08 }),
      E([32, 31.5], 7.2, 4.8, 0, 'white'),
      E([32, 28.3], 2.9, 1.9, 0, 'nose'),
    ] }, mats);

    const P = (x, y) => X.pt(x, y);
    if (o.blush !== false) for (const [x, y] of [[21, 29], [43, 29]]) { const q = P(x, y); drawStamp(T, ['ppp'], FACE, q[0] - 1, q[1], null); }
    for (const [x, y] of [[25, 24], [39, 24]]) {
      const kind = o.eyes === 'open' ? 'big' : o.eyes;
      const [map, cx, cy] = EYES[kind];
      const q = P(x, y);
      drawStamp(T, map, FACE, q[0] - cx, q[1] - cy, null);
    }
    if (o.mouth) { const [map, cx] = MOUTHS[o.mouth]; const q = P(32, 30); drawStamp(T, map, FACE, q[0] - cx, q[1], null); }
    return {};
  }

  // Palet gaya rata: [kilau, dasar, bayangan, bayangan gelap]; outline hitam.
  const INK = '#1B1315';
  const INNER = '#6B4230'; // garis di dalam badan: cokelat tua, bukan hitam
  const PUPPY = {
    merah: {
      fur: ['#E9C77C', '#C98B52', '#94603A', '#61402B'],
      cheek: ['#E9C77C', '#C98B52', '#94603A', '#61402B'],
      ear: ['#E9C77C', '#A65A46', '#7C4033', '#552B22'],
    },
    tricolor: {
      fur: ['#8A7884', '#4A3E46', '#30282E', '#1F191E'],
      cheek: ['#E9C77C', '#C98B52', '#94603A', '#61402B'],
      ear: ['#C98B52', '#4A3E46', '#30282E', '#1F191E'],
    },
  };
  function puppyMats(variantId) {
    const v = PUPPY[variantId];
    return {
      fur: { ramp: v.fur, line: INK, inner: INNER },
      cheek: { ramp: v.cheek, line: INK, inner: INNER },
      cream: { ramp: ['#F4EBDD', '#EADCC8', '#B3A697', '#857A71'], line: INK, inner: INNER },
      ear: { ramp: v.ear, line: INK, inner: INNER },
      nose: { ramp: ['#8A6A60', '#4C2F29', '#3A231F', '#2A1815'], line: INK },
      tongue: { ramp: ['#FF9FB0', '#EC6F86', '#C24F66', '#8E3448'], line: INK },
    };
  }

  /**
   * Anak anjing bermoncong mancung (gaya rata, outline hitam tebal), duduk
   * 3/4 menghadap kanan. Hanya gambar diam untuk sekarang.
   */
  function drawPuppy(T, o, variantId, off) {
    const M = puppyMats(variantId);
    const X = makeXf(Object.assign({}, o, { rot: 0, pivot: [32, 44] }), off);
    const E = (c, rx, ry, a, mat, extra) => { const p = X.pt(c[0], c[1]); return Object.assign({ kind: 'ell', cx: p[0], cy: p[1], rx, ry, a, mat }, extra); };
    const Pg = (pts, mat, extra) => Object.assign({ kind: 'poly', pts: pts.map((q) => X.pt(q[0], q[1])), mat }, extra);
    const L = (group, prims) => drawLayer(T, { group, prims, style: 'flat', lightFromRight: true }, M);
    const happy = o.eyes === 'happy';
    const P = (x, y) => X.pt(x, y);
    const ink = { e: INK, H: '#FFFFFF', Y: '#E9C77C', c: '#F4EBDD', p: '#F2A0A8', T: '#EC6F86', t: '#C24F66', d: '#94603A' };

    // ekor kecil tegak (lebih tinggi dan miring saat senang)
    const tw = happy ? 0.35 : 0;
    L('tail', [E([10.5 - tw * 2, 40 - tw * 3], 2.9, 6, -0.35 - tw, (u, v) => (v < -0.4 ? 'cream' : 'fur'))]);
    // paha belakang + telapak belakang
    L('haunch', [E([18.5, 49], 7.5, 8, 0.12, (u, v) => (v > 0.75 ? 'cream' : 'fur'))]);
    L('bpaw', [E([20, 57.3], 5.8, 2.5, 0, 'cream')]);
    // badan duduk: dada krem di depan, punggung cokelat
    L('body', [
      E([31.5, 44], 11, 12.5, 0.1, (u, v) => (u > -0.25 + 0.25 * v && v < 0.8 ? 'cream' : 'fur')),
      E([32.5, 33], 8, 6.5, 0.2, (u, v) => (u > -0.1 ? 'cream' : 'fur')), // leher
      E([38, 33.5], 8.5, 3, 0, null, { shadeOnly: 2 }), // bayangan kepala di dada
    ]);
    // kaki depan: yang di belakang dulu, lalu yang di depan
    L('legB', [E([28, 51.5], 4, 6.5, 0.02, (u, v) => (v > 0.45 ? 'cream' : 'fur')), E([28, 57.4], 4.8, 2.4, 0, 'cream')]);
    L('legA', [E([39.5, 51], 4.2, 7, -0.02, (u, v) => (u > 0.2 || v > 0.4 ? 'cream' : 'fur')), E([40.3, 57.4], 5.1, 2.5, 0, 'cream')]);

    // kepala: tengkorak + moncong panjang + dagu + hidung
    const headMat = (u, v) => {
      if (abs(u - 0.36) < 0.07 + 0.2 * max(0, v + 0.6) && v < 0.25) return 'cream'; // garis putih dahi
      if (v > 0.32 && u > -0.4) return 'cream';
      return 'fur';
    };
    drawLayer(T, {
      group: 'head', style: 'flat', soft: 2, lightFromRight: true, prims: [
        E([32, 19], 12.5, 11.5, 0, headMat, { pw: 2.2 }),
        E([45, 26.3], 9.2, 5.2, 0.15, (u, v) => (v < -0.6 && u < 0 ? 'fur' : 'cream')),
        E([43.5, 31.2], 6.2, 2.5, 0.12, 'cream', { tone: 2 }),
        E([52.6, 24.3], 3, 2, 0.25, 'nose'),
        E([24, 22], 6, 7, 0, null, { shadeOnly: 2 }), // bayangan di bawah telinga
        E([37, 31], 9, 2.2, 0.1, null, { shadeOnly: 2 }), // rahang bawah
      ],
    }, M);
    // telinga belakang: menggantung di sisi kepala
    // Telinga satu grup dengan kepala: tidak ada garis di bagian yang menempel.
    L('head', [Pg([[19, 10], [27, 8], [28.5, 15], [26, 23], [21, 25.5], [16.5, 19]], 'ear')]);
    // telinga depan: tegak lalu ujungnya terlipat ke depan
    L('head', [Pg([[34.5, 10.5], [37.5, 5.5], [43, 4], [48.5, 5.5], [51, 9.5], [46.5, 11], [41, 11.5]], 'ear'), Pg([[44, 9.5], [48.5, 6.5], [51, 9.5], [46.5, 11]], 'ear', { tone: 3, clip: true })]);

    // wajah
    const eye = P(38.5, 21);
    if (happy) drawStamp(T, ['.eeee.', 'e....e'], ink, eye[0] - 3, eye[1] - 1, null);
    else drawStamp(T, ['.eeee.', 'eeeHHe', 'eeeHHe', 'eeeeee', '.YYYe.'], ink, eye[0] - 3, eye[1] - 2, null);
    drawStamp(T, ['cc'], ink, eye[0] - 1, eye[1] - 5, null); // alis terang
    const m = P(41, 29.5);
    if (happy) {
      drawStamp(T, ['.....eeeeeeee', '.eeee.TTTTTTe', '......eTTTte.', '.......eeee..'], ink, m[0] - 1, m[1] - 1, null);
      const q = P(34, 26.5); drawStamp(T, ['ppp'], ink, q[0], q[1], null);
    } else {
      drawStamp(T, ['....eeeeeeee', '.eee........'], ink, m[0], m[1], null);
    }
    // garis jari di telapak
    for (const [x, y] of [[27, 58], [29, 58], [39, 58], [41, 58], [18.5, 58], [20.5, 58]]) {
      const q = P(x, y);
      drawStamp(T, ['e', 'e'], ink, q[0], q[1] - 1, null);
    }
    return {};
  }

  // Gambar contoh dari user, disalin per piksel (1 piksel = 1 kotak 16px di gambar asli).
  const REF_SPRITE = {
    pal: { C: '#87522A', E: '#624D42', K: '#1D1519', S: '#DFBE72', T: '#54372B', b: '#857462', c: '#EBDDCA', e: '#998876', k: '#BF8652', s: '#A79681', t: '#9C5A47', y: '#241B1D' },
    // tricolor: bulu cokelat diganti hitam keabu-abuan, kilau kuning jadi cokelat
    tricolor: { k: '#4A3E46', C: '#30282E', S: '#C98B52' },
    rows: [
      '...yyyKK..................................',
      '..KtttttKy................................',
      '.TttttSSCTK...............................',
      'ytttSSKKCCCK.........KKKKK................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy..............',
      '.KKKKTTKKKSSSkkkCCCKCStttttty.............',
      '...KTTTKCSSkkkkkkkCCCCSttttttK............',
      '...KTTKtSkkkkkkkkkkkKKSttttttCK...........',
      '....yTKSkkkkkkkkkkkkCKKStttttkK...........',
      '.....KSkkkkckkkkkkkkCCKStttttSK...........',
      '....KSSkkkcckkkkkkkkkCKCStttkCK...........',
      '....KSkkkccckkkkkkkkkkKCStttkK............',
      '....KSSkccckkkkkkkkkkkCKkStSCK............',
      '...KSkkkccckkcckkkkkkkCCKCSCK.............',
      '...KSKKcccckkkkkkkkkkkkCCKKK..............',
      '...KT.KcccckkKKKkkkkkkkkCCKK..............',
      '...yyyccccckKK.KKkkkkkkkCCKK..............',
      '..KecccccckkKKKKKSkkkkkkCCTK..............',
      '.EccccccccckkKKKSSkkkkkkCCTK..............',
      '.TTTTTTccccckkSSSkkkkkkkCCTK..............',
      'KKTTTTKcccccckkkkkkkkkkkCCCK..............',
      'KKKKTKcccccccckkkkkkkkkkkCCK..............',
      'KcyKyccccccccccckkkkkkkkCKCK..............',
      'KccKccccccccccccckkkkkkkCCCK..............',
      '.KeKKcccccccsyyccckkkkkCssCTK.............',
      '..KsbKKKssssKsccckkkkkCCssCCK.............',
      '...KysssKKKKsssssCCCCCssssCCK.............',
      '.....KKKKKEssbbCCCCCsssscsCCCK............',
      '.........KEsssssssssssscckkkCK............',
      '.........KsbsbssssssssccckkkCCy.......by..',
      '.........KssbsssssssccccckkkCCTK......Ecy.',
      '........yssssssssscccccckkkkCCCTy....yccy.',
      '........KssssssssccccccckkkkCCCTTK...KcccK',
      '........KcssssssccccccckkkkkCCCCCTy.KssssK',
      '.......KCcccccccccccccckkkkkkCCCCCTKCCsssK',
      '.......KCccccccccccccckkkkkkkCCCCCCKCCCCsK',
      '.......KCsccccccccccckkkkkkkkCCkkkkCKCCCCK',
      '.......KCKcccccccccckkkkkkkkKCkkkkkkKCCCTK',
      '.......KSCeccccccccckkkkkkkkKCkkkkkkKTTTK.',
      '.......KSCKscccccccckkkkkkkCKckkkkkkkKCCK.',
      '.......KSkKsscccccstSkkkkkkKsckkkkkkkKCK..',
      '.......KSkCKsssssssKSkkkkkkKsckkkkkkkKy...',
      '.......KSkkKsssssssKSkkkkkkKsckkkkkkkK....',
      '.......KSkkkKssssssKSkkkkkCKsckkkkkkkK....',
      '.......KSkkkCKsssssKSkkkkkCKssckkkkkCK....',
      '.......KSkkkCCKssssKSkkkkkCKsssCCCCCCK....',
      '.......ySkkkkCKKTTTKSkkkkkCKssssCCCCCK....',
      '......KcckkkkCKKKTTKSkkkkkcKKssssCCCCK....',
      '......KcccckkCKKKKKKSkkkkkcKKKKKyKCCCK....',
      '....KycccccckCKsssKKcccckkcKKKccccKCCK....',
      '...sccccccccsKsEssKccccccccKKccccccKCK....',
      '..ycscEccccssKssKyccccccccsKccTccTccTK....',
      '..KbceEcccssEKTsyccEccEcccsKbcTccTcsey....',
      '..yKeeKssssKKKKKKecEccEccssKKbKesKsey.....',
      '....yKKKKKKy.....KbKseyseey.yKyKyKyK......',
      '..................KKKKKKKy................',
    ],
  };
  // H yang diubah jadi corgi: telinga lama diganti telinga tegak, 2 baris kaki dibuang.
  const CORGI_SPRITE = {
    pal: Object.assign({}, REF_SPRITE.pal, { k: '#D9883F', C: '#A0562A', S: '#F2C46E', t: '#B4604C', T: '#5E3522' }),
    tricolor: { k: '#4A3E46', C: '#30282E', S: '#C98B52' },
    rows: [
      '...KKKKK.................KKKKK............',
      '...KSkkCK...............KSkkCK............',
      '...KSkkkCK............KSSkkCK.............',
      '....KSkkkCK..........KSkkkkCK.............',
      '....KSttkkCK........KSkktttCK.............',
      '....KStttkkcKK.....KSckttttCK.............',
      '....KSttttckkCK...KScktttttK..............',
      '.....KttttttkkCKKSSkktttttCK..............',
      '.....KtttttkkkkSCSkkktttttCK..............',
      '.....KStkkkkkkkkkkCSkkktttK...............',
      '.....KSkkkkkkkkkkkkkkSkkktK...............',
      '.....KSSkkkkkkkkkkkkCkkSkCK...............',
      '.....KSkkkkckkkkkkkkCCkkCSK...............',
      '....KSSkkkcckkkkkkkkkCkkkCCK..............',
      '....KSkkkccckkkkkkkkkkkkkCCK..............',
      '....KSSkccckkkkkkkkkkkkkkCCK..............',
      '...KSkkkccckkcckkkkkkkkkkCCK..............',
      '...KSKKcccckkkkkkkkkkkkCCCCK..............',
      '...KT.KcccckkKKKkkkkkkkkCCCK..............',
      '...yyyccccckKK.KKkkkkkkkCCCK..............',
      '..KecccccckkKKKKKSkkkkkkCCTK..............',
      '.EccccccccckkKKKSSkkkkkkCCTK..............',
      '.TTTTTTccccckkSSSkkkkkkkCCTK..............',
      'KKTTTTKcccccckkkkkkkkkkkCCCK..............',
      'KKKKTKcccccccckkkkkkkkkkkCCK..............',
      'KcyKyccccccccccckkkkkkkkCKCK..............',
      'KccKccccccccccccckkkkkkkCCCK..............',
      '.KeKKcccccccsyyccckkkkkCssCTK.............',
      '..KsbKKKssssKsccckkkkkCCssCCK.............',
      '...KysssKKKKsssssCCCCCssssCCK.............',
      '.....KKKKKEssbbCCCCCsssscsCCCK............',
      '.........KEsssssssssssscckkkCK............',
      '.........KsbsbssssssssccckkkCCy.......by..',
      '.........KssbsssssssccccckkkCCTK......Ecy.',
      '........yssssssssscccccckkkkCCCTy....yccy.',
      '........KssssssssccccccckkkkCCCTTK...KcccK',
      '........KcssssssccccccckkkkkCCCCCTy.KssssK',
      '.......KCcccccccccccccckkkkkkCCCCCTKCCsssK',
      '.......KCccccccccccccckkkkkkkCCCCCCKCCCCsK',
      '.......KCsccccccccccckkkkkkkkCCkkkkCKCCCCK',
      '.......KCKcccccccccckkkkkkkkKCkkkkkkKCCCTK',
      '.......KSCeccccccccckkkkkkkkKCkkkkkkKTTTK.',
      '.......KSCKscccccccckkkkkkkCKckkkkkkkKCCK.',
      '.......KSkKsscccccstSkkkkkkKsckkkkkkkKCK..',
      '.......KSkkkKssssssKSkkkkkCKsckkkkkkkK....',
      '.......KSkkkCKsssssKSkkkkkCKssckkkkkCK....',
      '.......KSkkkCCKssssKSkkkkkCKsssCCCCCCK....',
      '.......ySkkkkCKKTTTKSkkkkkCKssssCCCCCK....',
      '......KcckkkkCKKKTTKSkkkkkcKKssssCCCCK....',
      '......KcccckkCKKKKKKSkkkkkcKKKKKyKCCCK....',
      '....KycccccckCKsssKKcccckkcKKKccccKCCK....',
      '...sccccccccsKsEssKccccccccKKccccccKCK....',
      '..ycscEccccssKssKyccccccccsKccTccTccTK....',
      '..KbceEcccssEKTsyccEccEcccsKbcTccTcsey....',
      '..yKeeKssssKKKKKKecEccEccssKKbKesKsey.....',
      '....yKKKKKKy.....KbKseyseey.yKyKyKyK......',
      '..................KKKKKKKy................',
    ],
  };
  function drawRefSprite(T, sprite, variantId, off) {
    const pal = Object.assign({}, sprite.pal, variantId === 'tricolor' ? sprite.tricolor : {});
    const R = sprite.rows;
    const x0 = round((SIZE - R[0].length) / 2) + (off ? off[0] : 0);
    const y0 = GROUND - R.length + (off ? off[1] : 0);
    drawStamp(T, R, pal, x0, y0, null);
    return {};
  }

  // ---------------------------------------------------------------------------
  // Animasi sprite piksel (H dulu; I memakai cara yang sama nanti)
  // ---------------------------------------------------------------------------

  // Lubang di dalam gambar (kilau mata putih) ikut dianggap kosong saat
  // disalin; di sini diisi putih lagi.
  function fillHoles(rows) {
    const g = rows.map((r) => r.split('')), H = g.length, W = g[0].length;
    const out = new Uint8Array(W * H), st = [];
    for (let x = 0; x < W; x++) st.push([x, 0], [x, H - 1]);
    for (let y = 0; y < H; y++) st.push([0, y], [W - 1, y]);
    while (st.length) {
      const [x, y] = st.pop();
      if (x < 0 || y < 0 || x >= W || y >= H || out[y * W + x] || g[y][x] !== '.') continue;
      out[y * W + x] = 1;
      st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g[y][x] === '.' && !out[y * W + x]) g[y][x] = 'W';
    return g.map((r) => r.join(''));
  }
  REF_SPRITE.rows = fillHoles(REF_SPRITE.rows);
  CORGI_SPRITE.rows = fillHoles(CORGI_SPRITE.rows);
  // Pose berdiri & jalan H: kepala H asli (baris 0-25) + badan dan kaki baru
  // dengan gaya yang sama. Dibuat dengan skrip, disimpan sebagai peta piksel.
  // bob: kepala ikut turun 1 piksel di frame itu (untuk tambalan wajah).
  const REF_POSES = {
    'stand': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK......................KK........',
      '.EccccccccckkKKKSSkkkkkkCCTK.....................KccK.......',
      '.TTTTTTccccckkSSSkkkkkkkCCTK....................KcccK.......',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK..................KcccK.......',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK.................KkkCK.......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK.................KkkCK.......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK.KkkCK........',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkCK........',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '...................KSkCCK.KKccCCCCCCCCCCCCKSkCCK............',
      '...................KSkCCK.KCKKKKKKKKKKKKKKKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '..................KKSkCCKKKCCCTK....KKCCCKKSkCCK............',
      '.................KccccccKssssssK...KssssKccccccK............',
      '.................KccKcKcKssKsKsK...KssKsKccKcKcK............',
      '..................KeKeKK.KbKbKK.....KbKbKKeKeKK.............',
      '...................KKKK...KKKK.......KKKK.KKKK..............',
    ] },
    'standT-1': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK....................KKKK........',
      '.EccccccccckkKKKSSkkkkkkCCTK...................KccccK.......',
      '.TTTTTTccccckkSSSkkkkkkkCCTK...................KcccK........',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK.................KcccK........',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK................KkkCK........',
      'KcyKyccccccccccckkkkkkkkCKCCCCK................KkkCK........',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK.KkkCK........',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkCK........',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '...................KSkCCK.KKccCCCCCCCCCCCCKSkCCK............',
      '...................KSkCCK.KCKKKKKKKKKKKKKKKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '..................KKSkCCKKKCCCTK....KKCCCKKSkCCK............',
      '.................KccccccKssssssK...KssssKccccccK............',
      '.................KccKcKcKssKsKsK...KssKsKccKcKcK............',
      '..................KeKeKK.KbKbKK.....KbKbKKeKeKK.............',
      '...................KKKK...KKKK.......KKKK.KKKK..............',
    ] },
    'standT1': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK......................KKKK......',
      '.EccccccccckkKKKSSkkkkkkCCTK.....................KccccK.....',
      '.TTTTTTccccckkSSSkkkkkkkCCTK.....................KcccK......',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK...................KcccK......',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK..................KkCK.......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK.................KkkCK.......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK..KkkCK.......',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkkCK.......',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '...................KSkCCK.KKccCCCCCCCCCCCCKSkCCK............',
      '...................KSkCCK.KCKKKKKKKKKKKKKKKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '..................KKSkCCKKKCCCTK....KKCCCKKSkCCK............',
      '.................KccccccKssssssK...KssssKccccccK............',
      '.................KccKcKcKssKsKsK...KssKsKccKcKcK............',
      '..................KeKeKK.KbKbKK.....KbKbKKeKeKK.............',
      '...................KKKK...KKKK.......KKKK.KKKK..............',
    ] },
    'standT2': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK........................KK......',
      '.EccccccccckkKKKSSkkkkkkCCTK.......................KccK.....',
      '.TTTTTTccccckkSSSkkkkkkkCCTK......................KcccK.....',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK....................KcccK.....',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK..................KkkCK......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK..................KkkCK......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK..KkkCK.......',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKKkkCK.......',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '...................KSkCCK.KKccCCCCCCCCCCCCKSkCCK............',
      '...................KSkCCK.KCKKKKKKKKKKKKKKKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '...................KSkCCK.KCCCTK.....KCCCTKSkCCK............',
      '..................KKSkCCKKKCCCTK....KKCCCKKSkCCK............',
      '.................KccccccKssssssK...KssssKccccccK............',
      '.................KccKcKcKssKsKsK...KssKsKccKcKcK............',
      '..................KeKeKK.KbKbKK.....KbKbKKeKeKK.............',
      '...................KKKK...KKKK.......KKKK.KKKK..............',
    ] },
    'walk0': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK......................KK........',
      '.EccccccccckkKKKSSkkkkkkCCTK.....................KccK.......',
      '.TTTTTTccccckkSSSkkkkkkkCCTK....................KcccK.......',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK..................KcccK.......',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK.................KkkCK.......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK.................KkkCK.......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK.KkkCK........',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkCK........',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '..................KSkCCK.KccccCCCCCCCCCCCCKSkCCKK...........',
      '..................KSkCCK..KKccCCCCCCCCCCCCCKSkCSK...........',
      '..................KSkCCK...KKKKKKKKKKKKKKKKKSkCCK...........',
      '.................KSkCCK....KCCCTK...KCCCTK.KSkCCK...........',
      '.................KSkCCK.....KCCCTK.KCCCTK...KSkCSK..........',
      '.................KSkCCK.....KCCCTK.KCCCTK...KSkCCK..........',
      '.................KSkCCK.....KKCCCTKKCCCTK...KKSkCSK.........',
      '...............KKSkCCK.....KsssssKKCCCTK...KccccccK.........',
      '..............KccccccK.....KssKsKssssssK...KccKcKcK.........',
      '..............KccKcKcK......KbKbKssKsKsK....KeKeKK..........',
      '...............KeKeKK........KKKKKbKbKK......KKKK...........',
      '................KKKK..............KKKK......................',
    ] },
    'walk1': { bob: 1, rows: [
      '............................................................',
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK......................KKKK......',
      '.EccccccccckkKKKSSkkkkkkCCTK.....................KccccK.....',
      '.TTTTTTccccckkSSSkkkkkkkCCTK.....................KcccK......',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK...................KcccK......',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK..................KkCK.......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK.................KkkCK.......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK..KkkCK.......',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkkCK.......',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '..................KSkCCK.KccccCCCCCCCCCCCCKSkCCKK...........',
      '..................KSkCCK..KKccCCCCCCCCCCCCCKSkCSK...........',
      '..................KSkCCK...KKKKKKKKKKKKKKKKKSkCCK...........',
      '..................KSkCCK...KCCCTK...KCCCTK.KSkCCK...........',
      '................KKSkCCK....KCCCTK.KKCCCTK..KSkCCK...........',
      '...............KccccccK....KCCCTKKssssssK..KSkCCK...........',
      '...............KccKcKcK....KKCCCTKssKsKsK..KKSkCSK..........',
      '................KeKeKK....KssssssKKbKbKK..KccccccK..........',
      '.................KKKK.....KssKsKsK.KKKK...KccKcKcK..........',
      '...........................KbKbKK..........KeKeKK...........',
      '............................KKKK............KKKK............',
    ] },
    'walk2': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK........................KK......',
      '.EccccccccckkKKKSSkkkkkkCCTK.......................KccK.....',
      '.TTTTTTccccckkSSSkkkkkkkCCTK......................KcccK.....',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK....................KcccK.....',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK..................KkkCK......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK..................KkkCK......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK..KkkCK.......',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKKkkCK.......',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '...................KSkCCK.KKccCCCCCCCCCCCCKSkCCK............',
      '...................KSkCCK.KCKKKKKKKKKKKKKKKSkCCK............',
      '....................KSkCSKKCCCTK......KCCCKSkCCK............',
      '....................KSkCCKCCCTK.......KCCKSkCCK.............',
      '...................KKSkCCKCCCTK......KKCCKSkCCK.............',
      '..................KccccccKCCCTK.....KssssKSkCCK.............',
      '..................KccKcKcKCCCTK.....KssKKKSkCCK.............',
      '...................KeKeKKsssssK......KbKccccccK.............',
      '....................KKKKssKsKsK.......KKccKcKcK.............',
      '........................KbKbKK..........KeKeKK..............',
      '.........................KKKK............KKKK...............',
    ] },
    'walk3': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK......................KKKK......',
      '.EccccccccckkKKKSSkkkkkkCCTK.....................KccccK.....',
      '.TTTTTTccccckkSSSkkkkkkkCCTK.....................KcccK......',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK...................KcccK......',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK..................KkCK.......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK.................KkkCK.......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK..KkkCK.......',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkkCK.......',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '....................KSkCSKccccCCCCCCCCCCCCKSkCCKK...........',
      '....................KSkCCKKKccCCCCCCCCCCCKSkCCKK............',
      '....................KSkCCKCCKKKKKKKKKKKKKKSkCCK.............',
      '.....................KSkCSKCCTK........KCKSkCCK.............',
      '.....................KSkCCKCTK.........KKSkCCK..............',
      '.....................KSkCCKCTK.........KKSkCCK..............',
      '.....................KKSkCSKTK.........KKSkCCK..............',
      '....................KccccccKK.........KKSkCCKK..............',
      '....................KccKcKcKK........KccccccKK..............',
      '.....................KeKeKKsK........KccKcKcK...............',
      '......................KKKKKK..........KeKeKK................',
      '.......................KKKK............KKKK.................',
    ] },
    'walk4': { bob: 1, rows: [
      '............................................................',
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK......................KK........',
      '.EccccccccckkKKKSSkkkkkkCCTK.....................KccK.......',
      '.TTTTTTccccckkSSSkkkkkkkCCTK....................KcccK.......',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK..................KcccK.......',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK.................KkkCK.......',
      'KcyKyccccccccccckkkkkkkkCKCCCCK.................KkkCK.......',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK.KkkCK........',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkCK........',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '....................KSkCSKKKccCCCCCCCCCCCKSkCCKK............',
      '....................KSkCCKCCKKKKKKKKKKKKKKSkCCK.............',
      '....................KSkCCKCCCTK.......KCCKSkCCK.............',
      '....................KSkCCKCCTK........KKKSkCCK..............',
      '.....................KSkCSKssK........KccccccK..............',
      '....................KKSkCCKKsK........KccKcKcK..............',
      '...................KccccccKKK........KsKeKeKK...............',
      '...................KccKcKcKK.........KssKKKKK...............',
      '....................KeKeKK............KbKbKK................',
      '.....................KKKK..............KKKK.................',
    ] },
    'walk5': { bob: 0, rows: [
      '...yyyKK....................................................',
      '..KtttttKy..................................................',
      '.TttttSSCTK.................................................',
      'ytttSSKKCCCK.........KKKKK..................................',
      'ySSSKKKKKSCKKKKKKKK.ytttttyy................................',
      '.KKKKTTKKKSSSkkkCCCKCStttttty...............................',
      '...KTTTKCSSkkkkkkkCCCCSttttttK..............................',
      '...KTTKtSkkkkkkkkkkkKKSttttttC..............................',
      '....yTKSkkkkkkkkkkkkCKKStttttk..............................',
      '.....KSkkkkckkkkkkkkCCKStttttS..............................',
      '....KSSkkkcckkkkkkkkkCKCStttkC..............................',
      '....KSkkkccckkkkkkkkkkKCStttkK..............................',
      '....KSSkccckkkkkkkkkkkCKkStSCK..............................',
      '...KSkkkccckkcckkkkkkkCCKCSCK...............................',
      '...KSKKcccckkkkkkkkkkkkCCKKK................................',
      '...KT.KcccckkKKKkkkkkkkkCCKK................................',
      '...yyyccccckKK.KKkkkkkkkCCKK................................',
      '..KecccccckkKKKKKSkkkkkkCCTK....................KKKK........',
      '.EccccccccckkKKKSSkkkkkkCCTK...................KccccK.......',
      '.TTTTTTccccckkSSSkkkkkkkCCTK...................KcccK........',
      'KKTTTTKcccccckkkkkkkkkkkCCCKKK.................KcccK........',
      'KKKKTKcccccccckkkkkkkkkkkCCCSSK................KkkCK........',
      'KcyKyccccccccccckkkkkkkkCKCCCCK................KkkCK........',
      'KccKccccccccccccckkkkkkkCCCCkCSK........KKKKKK.KkkCK........',
      '.KeKKcccccccsyyccckkkkkkkkkkkCCKKKKKKKKKSSSSSSKKkkCK........',
      '..KsbKKKssssKsccckkkkkCkkkkkkkkSSSSSSSSSkkkkkkSSKkCK........',
      '...KysssKKKKssssssssssscccccckkkkkkkkkkkkkkkkkkCSKCK........',
      '.........KcccsssssssccccccccckkkkkkkkkkkkkkkkkkCCKK.........',
      '........KccccccssscccccccccckkkkkkkkkkkkkkkkkkkkCSK.........',
      '........KccccccccccccccccccckkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '........KcccccccccccccccccckkkkkkkkkkkkkkkkkkkkkCCK.........',
      '.........KcccccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCSK........',
      '..........KccccccccccccccckkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...........KccccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '............KKccccccccccckkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '..............KKKKKKKKKKkkkkkkkkkkkkkkkkkkkkkkkkCCK.........',
      '...................KSSSSKkkkkkkkkkkkkkkkkkkKKKKCCK..........',
      '...................KSkCCKSkkkkkkkkkkkkkkkkKSSSSKCK..........',
      '...................KSkCCKKccccCCCCCCCCCCCCKSkCCKK...........',
      '..................KSkCCK..KKccCCCCCCCCCCCCCKSkCSK...........',
      '..................KSkCCK...KKKKKKKKKKKKKKKKKSkCCK...........',
      '..................KSkCCK...KCCCTK...KCCCTK.KSkCCK...........',
      '..................KSkCCK...KCCCTK...KCCCTK.KSkCCK...........',
      '..................KSkCCK...KKCCCTK..KCCCTK.KKSkCSK..........',
      '.................KSkCCK...KssssssK.KCCCTK.KccccccK..........',
      '................KKSkCCK...KssKsKsKKKCCCTK.KccKcKcK..........',
      '...............KccccccK....KbKbKKKssssssK..KeKeKK...........',
      '...............KccKcKcK.....KKKK.KssKsKsK...KKKK............',
      '................KeKeKK............KbKbKK....................',
      '.................KKKK..............KKKK.....................',
    ] },
  };
  for (const k in REF_POSES) REF_POSES[k].rows = fillHoles(REF_POSES[k].rows);
  const SPRITE_EXTRA = { W: '#FFFFFF', m: '#4A2228', p: '#E2737E', P: '#B94F5C' };

  // Tambalan wajah [x, y, baris] dalam koordinat gambar H; '_' = biarkan.
  const SPRITE_FACE = {
    kedip: [[12, 15, ['kkkkk', 'kkkkk', 'KKKKK', 'kSSSk']], [4, 15, ['TKK']]],
    senang: [[12, 15, ['kkkkk', 'kKKKk', 'KkkkK', 'kkkkk']], [4, 15, ['TKK']]],
    mulut: [[0, 22, ['KcyKyccccccc', 'KccKcccccccc', '.KKKKKcccccc', '.KmmmmKKKsss', '..KppmmmmKKK', '..KPppmKKK__', '...KccKK____', '....KKK_____']]],
    mulutKecil: [[0, 22, ['KcyKyccccccc', 'KccKcccccccc', '.KKKKKcccccc', '..KmmmKKKsss', '..KccKKKKKKs', '...KKK______']]],
  };

  // Letak bagian yang digerakkan. dy: geser baris wajah/ekor (I punya telinga
  // lebih tinggi). stretch: baris kaki yang digandakan/dibuang untuk napas.
  const SPRITE_INFO = {
    ref: { sprite: REF_SPRITE, poses: REF_POSES, dy: 0, tail: { r0: 28, r1: 40, c0: 36, base: 37 }, stretch: 42, mouth: [2, 25], head: [16, 4] },
  };

  /**
   * Satu frame sprite. o: { eyes: 'kedip'|'senang', mouth: 'mulut'|'mulutKecil',
   * tail: geser ujung ekor (piksel), lift: +n badan memanjang / -n memendek,
   * dx, dy: geser seluruh badan }. Mengembalikan titik bantu untuk efek.
   */
  function drawSpriteFrame(T, spriteId, variantId, o, oy) {
    const info = SPRITE_INFO[spriteId], S = info.sprite, PAD = 4;
    const pose = o.pose ? info.poses[o.pose] : null;
    const fdy = pose ? pose.bob : info.dy;
    let g = (pose ? pose.rows : S.rows).map((r) => r.split(''));
    for (const name of [o.eyes, o.mouth]) {
      for (const [x0, y0, p] of SPRITE_FACE[name] || []) {
        p.forEach((line, j) => {
          for (let i = 0; i < line.length; i++) if (line[i] !== '_') g[y0 + fdy + j][x0 + i] = line[i];
        });
      }
    }
    const pal = Object.assign({}, S.pal, SPRITE_EXTRA, variantId === 'tricolor' ? S.tricolor : {});
    if (pose) {
      // berdiri/jalan: sudah lengkap per frame, cukup ditaruh di tanah
      const x0 = round((SIZE - g[0].length) / 2) + (o.dx || 0);
      const y0 = (oy || 0) + GROUND - g.length + (o.dy || 0);
      drawStamp(T, g.map((r) => r.join('')), pal, x0, y0, null);
      return { mouth: [x0 + info.mouth[0], y0 + info.mouth[1] + fdy], head: [x0 + info.head[0], y0 + info.head[1] + fdy], top: y0 };
    }
    // ekor dipisah, dimiringkan (bagian pangkal tetap), lalu ditaruh di belakang badan
    const t = info.tail, r0 = t.r0 + info.dy, r1 = t.r1 + info.dy, base = t.base + info.dy, tail = [];
    for (let r = r0; r <= r1; r++) {
      for (let c = r >= base ? t.c0 + 1 : t.c0; c < g[r].length; c++) {
        if (g[r][c] !== '.') { tail.push([c, r, g[r][c]]); g[r][c] = '.'; }
      }
    }
    g = g.map((r) => ['.', '.', '.', '.'].concat(r, ['.', '.', '.', '.']));
    const a = o.tail || 0;
    for (const [c, r, ch] of tail) {
      const sh = r < base ? round(a * (base - r) / (base - r0)) : 0;
      if (g[r][c + PAD + sh] === '.') g[r][c + PAD + sh] = ch;
    }
    // napas / ancang-ancang: gandakan atau buang baris kaki
    const k = o.lift || 0, sr = info.stretch;
    for (let i = 0; i < k; i++) g.splice(sr, 0, g[sr].slice());
    if (k < 0) g.splice(sr, -k);
    const x0 = round((SIZE - S.rows[0].length) / 2) - PAD + (o.dx || 0);
    const y0 = (oy || 0) + GROUND - g.length + (o.dy || 0);
    drawStamp(T, g.map((r) => r.join('')), pal, x0, y0, null);
    const X = (c) => x0 + PAD + c, Y = (r) => y0 + r + info.dy;
    return { mouth: [X(info.mouth[0]), Y(info.mouth[1])], head: [X(info.head[0]), Y(info.head[1])], top: y0 };
  }

  const STAND_TAIL = { '-1': 'standT-1', 0: 'stand', 1: 'standT1', 2: 'standT2' };
  const SPRITE_ANIMS = {
    berdiri: {
      label: 'Berdiri', note: 'Pose berdiri baru: kedip, ekor goyang', frames: 16, fps: 6,
      frame: (f) => ({ pose: STAND_TAIL[[0, 1, 2, 1, 0, -1, -1, 0][f % 8]], eyes: f === 10 ? 'kedip' : null }),
    },
    jalan: {
      label: 'Jalan', note: 'Siklus jalan 6 frame: kaki diagonal bergantian, badan naik-turun, ekor goyang', frames: 6, fps: 8,
      frame: (f) => ({ pose: 'walk' + f }),
    },
    diam: {
      label: 'Diam', note: 'Napas pelan, kedip, ekor goyang', frames: 16, fps: 6,
      frame: (f) => ({ lift: (f % 8) >= 4 ? 1 : 0, tail: [0, 1, 2, 1, 0, -1, -1, 0][f % 8], eyes: f === 11 ? 'kedip' : null }),
    },
    senang: {
      label: 'Senang', note: 'Lompat kecil, mata senyum, lidah keluar, ekor kibas cepat', frames: 12, fps: 10,
      frame: (f) => ({
        dy: [0, 0, -3, -5, -6, -5, -3, 0, 0, 0, 0, 0][f],
        lift: [0, -2, 1, 1, 0, 0, 0, -2, -1, 0, 0, 0][f],
        tail: f % 2 ? 2 : -2, eyes: 'senang', mouth: f < 10 ? 'mulut' : null,
        fx: f >= 2 && f <= 10 ? [['heart', 'head', 8 + (f % 3), -7 - (f - 2)]] : [],
      }),
    },
    tidur: {
      label: 'Tidur duduk', note: 'Mata terpejam, badan turun-naik pelan, Z melayang', frames: 16, fps: 4,
      frame: (f) => ({
        lift: (f % 8) >= 4 ? -2 : -1, eyes: 'kedip',
        fx: [['zS', 'head', 10 + (f % 8), -2 - (f % 8)], ['z', 'head', 16 + ((f + 4) % 8), -6 - ((f + 4) % 8)]],
      }),
    },
    gonggong: {
      label: 'Gonggong', note: 'Badan naik, mulut terbuka, suara keluar', frames: 10, fps: 8,
      frame: (f) => {
        const L = [0, 1, 2, 1, 0, 1, 2, 1, 0, 0][f], M = [null, 'mulutKecil', 'mulut', 'mulut', null, 'mulutKecil', 'mulut', 'mulut', null, null][f];
        return { lift: L, mouth: M, tail: f % 2 ? 1 : -1, fx: M === 'mulut' ? [['gong', 'mouth', -4, -1], ['gongB', 'mouth', -8, -1]] : [] };
      },
    },
  };

  function composeSprite(spriteId, variantId, animId, frame) {
    const key = 'sprite/' + spriteId + '/' + variantId + '/' + animId + '/' + frame;
    if (cache.has(key)) return cache.get(key);
    const anim = SPRITE_ANIMS[animId];
    const f = ((frame % anim.frames) + anim.frames) % anim.frames;
    // ruang 16 piksel di atas untuk lompat dan efek (hati, Z); tanah di oy + GROUND
    const OY = 16, T = makeTarget(SIZE, SIZE + OY);
    const o = anim.frame(f);
    const at = drawSpriteFrame(T, spriteId, variantId, o, OY);
    for (const [name, anchor, ddx, ddy] of o.fx || []) fx(T, name, at[anchor][0] + ddx, at[anchor][1] + ddy);
    const out = { w: SIZE, h: SIZE + OY, ox: 0, oy: OY, grid: T.color };
    cache.set(key, out);
    return out;
  }

  const CORGI_REF = {
    merah: {
      fur: ['#F4C670', '#DA853E', '#A95A2A', '#6E391C'],
      cheek: ['#F4C670', '#DA853E', '#A95A2A', '#6E391C'],
    },
    tricolor: {
      fur: ['#8A7884', '#45393F', '#2E262B', '#1E181C'],
      cheek: ['#F4C670', '#D58A48', '#A35F30', '#6E391C'],
    },
  };

  /**
   * Corgi dengan gaya contoh (warna rata, kilau tepi, outline hitam), duduk
   * 3/4 menghadap kanan. Hanya gambar diam untuk sekarang.
   */
  function drawCorgiRef(T, o, variantId, off) {
    const v = CORGI_REF[variantId];
    const M = {
      fur: { ramp: v.fur, line: INK, inner: INNER },
      cheek: { ramp: v.cheek, line: INK, inner: INNER },
      cream: { ramp: ['#F7EFE3', '#ECDFCC', '#B5A899', '#877C73'], line: INK, inner: INNER },
      inner: { ramp: ['#F9C9B8', '#E99A8C', '#C46E66', '#8E4A48'], line: INK, inner: INNER },
      nose: { ramp: ['#8A6A60', '#3E2622', '#2C1A17', '#1E1110'], line: INK },
    };
    const X = makeXf(Object.assign({}, o, { rot: 0, pivot: [32, 44] }), off);
    const E = (c, rx, ry, a, mat, extra) => { const p = X.pt(c[0], c[1]); return Object.assign({ kind: 'ell', cx: p[0], cy: p[1], rx, ry, a, mat }, extra); };
    const Pg = (pts, mat, extra) => Object.assign({ kind: 'poly', pts: pts.map((q) => X.pt(q[0], q[1])), mat }, extra);
    const L = (group, prims, extra) => drawLayer(T, Object.assign({ group, prims, style: 'flat', lightFromRight: true }, extra), M);
    const happy = o.eyes === 'happy';
    const P = (x, y) => X.pt(x, y);
    const ink = { e: INK, H: '#FFFFFF', Y: '#F4C670', c: '#F7EFE3', p: '#F2A0A8', T: '#EC6F86', t: '#C24F66' };

    // ekor kecil berbulu (Pembroke)
    const tw = happy ? 0.4 : 0;
    L('tail', [E([10.5, 39 - tw * 3], 3.3, 4.6, -0.55 - tw, (u, w) => (w < -0.35 ? 'cream' : 'fur'))]);
    // bokong montok: paha belakang besar dengan "celana" bulu putih di bawah
    L('haunch', [E([19, 48.5], 9.5, 9, 0.1, (u, w) => (w > 0.5 + 0.08 * sin(u * 14) ? 'cream' : 'fur'))], { soft: true });
    L('bpaw', [E([22.5, 57.4], 5.8, 2.5, 0, 'cream')]);
    // badan duduk + kalung putih di leher
    L('body', [
      E([32.5, 45.5], 11, 11.5, 0.12, (u, w) => (u > -0.3 + 0.3 * w && w < 0.85 ? 'cream' : 'fur')),
      E([33.5, 35.5], 9.5, 6.5, 0.15, (u, w) => (u > -0.75 + 0.06 * sin(w * 12) ? 'cream' : 'fur')), // kalung
      E([40, 35], 6.5, 1.8, 0, null, { shadeOnly: 2 }), // bayangan kepala di dada
    ], { soft: true });
    // kaki depan pendek dengan kaus kaki putih
    L('legB', [E([29, 52.5], 4, 5.5, 0.02, (u, w) => (w > -0.1 ? 'cream' : 'fur')), E([29, 57.4], 4.8, 2.4, 0, 'cream')]);
    L('legA', [E([39.5, 52], 4.2, 6, -0.02, (u, w) => (u > 0.1 || w > -0.2 ? 'cream' : 'fur')), E([40.3, 57.4], 5.1, 2.5, 0, 'cream')]);

    // kepala rubah: tengkorak + moncong meruncing + dagu + hidung
    const headMat = (u, w) => {
      if (abs(u - 0.33) < 0.06 + 0.24 * max(0, w + 0.75) && w < 0.3) return 'cream'; // garis putih dahi
      if (w > 0.42 && u > -0.5) return 'cream';
      if (w > 0.12 && u > -0.55) return 'cheek';
      return 'fur';
    };
    drawLayer(T, {
      group: 'head', style: 'flat', soft: 2, lightFromRight: true, prims: [
        E([33, 22.5], 12, 10.5, 0, headMat, { pw: 2.2 }),
        E([44.5, 28], 7.8, 4.6, 0.14, (u, w) => (w < -0.55 && u < -0.1 ? 'fur' : 'cream')),
        E([43, 32.2], 5.6, 2.3, 0.12, 'cream', { tone: 2 }),
        E([51.6, 26], 2.8, 1.9, 0.25, 'nose'),
      ],
    }, M);
    // telinga besar tegak, satu grup dengan kepala supaya menyatu
    const earB = [[20, 18], [29.5, 12], [25, 2.5], [22.5, 1.5], [20.5, 3.5]];
    const earF = [[33, 11.5], [42.5, 13.5], [42, 3], [40, 1], [37.5, 2]];
    const inner = (pts) => {
      const c = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length];
      return pts.map(([x, y]) => [lerp(x, c[0], 0.38), lerp(y, c[1], 0.38) + 1.2]);
    };
    L('head', [
      Pg(earB, 'fur', { dark: 1 }), Pg(inner(earB), 'inner', { clip: true, dark: 1 }),
      Pg(earF, 'fur'), Pg(inner(earF), 'inner', { clip: true }),
    ]);
    // jumbai bulu putih di pangkal telinga
    for (const [x, y] of [[24, 12], [38.5, 9.5]]) { const q = P(x, y); drawStamp(T, ['c.', 'cc', '.c'], ink, q[0], q[1], null); }

    // wajah
    const eye = P(37.5, 23);
    drawStamp(T, ['bb'], { b: v.cheek[1] }, eye[0] - 1, eye[1] - 5, null); // titik alis (terlihat di tricolor)
    if (happy) drawStamp(T, ['.eeee.', 'e....e'], ink, eye[0] - 3, eye[1] - 1, null);
    else drawStamp(T, ['.eeee.', 'eeeHHe', 'eeeHHe', 'eeeeee', '.YYYe.'], ink, eye[0] - 3, eye[1] - 2, null);
    const m = P(41, 31);
    if (happy) {
      drawStamp(T, ['....eeeeeee', '.eee.TTTTTe', '.....eTTte.', '......eee..'], ink, m[0] - 1, m[1] - 1, null);
      const q = P(33, 28.5); drawStamp(T, ['ppp'], ink, q[0], q[1], null);
    } else {
      drawStamp(T, ['..eeeeeee', 'ee.......'], ink, m[0] + 1, m[1], null);
    }
    for (const [x, y] of [[28, 58], [30, 58], [39, 58], [41, 58], [21.5, 58], [23.5, 58]]) {
      const q = P(x, y);
      drawStamp(T, ['e', 'e'], ink, q[0], q[1] - 1, null);
    }
    return {};
  }

  // ---------------------------------------------------------------------------
  // Properti (koran, poop, gitar, dsb.)
  // ---------------------------------------------------------------------------

  function newspaper(h, c, half, flip) {
    const { E } = h;
    const rx = max(1.5, half);
    const prims = [E(c, rx, 8.5, 0, 'paper', { pw: 8 })];
    // lipatan tengah
    if (rx > 4) prims.push(E([c[0], c[1]], 0.6, 8.2, 0, 'paper', { pw: 8, tone: 3, clip: true }));
    return { group: 'paper', prims, cleanup: false, ink: rx > 6 ? (flip ? 1 : 0) : -1 };
  }

  function drawInk(T, h, c, layout) {
    if (layout < 0) return;
    const p = h.X.pt(c[0], c[1]);
    const x0 = round(p[0]) - 10, y0 = round(p[1]) - 6;
    const K = { k: '#3C3431', l: '#9A9088', i: '#8FB0C8', r: '#E2564A' };
    const pages = [
      ['kkkkkkkkk.kkkkkkkkk', 'kkkkkkkkk.kkkkkkkkk', '...................', 'iiiii.lll.llll.llll', 'iiiii.ll..lll..llll', 'iiiii.lll.llll.lll.', 'iiiii.lll.llll.llll', '......ll..lll..llll', 'lllll.lll.llll.lll.', 'llll..lll.llll.llll', 'lllll.ll..lll..llll', 'llll..lll.llll.lll.'],
      ['rrrrrrr...kkkkkkkkk', '..........kkkkkkkk.', '...................', 'llll.llll.iiiiiiiii', 'lll..llll.iiiiiiiii', 'llll.lll..iiiiiiiii', 'llll.llll.iiiiiiiii', 'lll..llll..........', 'llll.lll..llll.llll', 'llll.llll.lll..llll', 'lll..llll.llll.lll.', 'llll.lll..llll.llll'],
    ];
    drawStamp(T, pages[layout], K, x0, y0, null);
  }

  function poopPrims(cx, gy, s) {
    // Tiga gulungan bertumpuk + ujung lancip; s = skala 0..1.
    const parts = [[0, -2.2, 5.2, 2.6], [0.4, -5.4, 3.9, 2.2], [0.8, -8.2, 2.6, 1.8]];
    return parts.map(([x, y, rx, ry]) => ({ kind: 'ell', cx: cx + x * s, cy: gy + y * s, rx: rx * s, ry: ry * s, a: 0, mat: 'poop' }))
      .concat(s > 0.8 ? [{ kind: 'poly', pts: [[cx + 0.2, gy - 9.5], [cx + 2.6, gy - 9.2], [cx + 2.2, gy - 11.6]], mat: 'poop' }] : []);
  }

  // ---------------------------------------------------------------------------
  // Tahap 3: makanan favorit & bola
  // ---------------------------------------------------------------------------

  // Makanan favorit tiap hewan (id makanan; bentuknya di FOOD).
  const FOOD_OF = { bulat: 'tulang', kucing: 'ikan', capybara: 'semangka', dino: 'daging', panda: 'apel', rakun: 'anggur' };
  const FOOD_LABEL = { tulang: 'Tulang biskuit', ikan: 'Ikan', semangka: 'Semangka', daging: 'Paha daging', apel: 'Apel', anggur: 'Anggur' };
  const ell = (cx, cy, rx, ry, a, mat, extra) => Object.assign({ kind: 'ell', cx, cy, rx, ry, a, mat }, extra);
  const poly = (pts, mat, extra) => Object.assign({ kind: 'poly', pts, mat }, extra);

  /**
   * Makanan di lantai. cx = tengah, gy = baris lantai (alas makanan),
   * left = 0..1 sisa makanan (1 utuh, 0 tinggal sisa: tulang/duri/kulit/bonggol).
   * Hewan makan dari sisi kiri, jadi bagian kiri yang habis duluan.
   */
  function foodPrims(id, cx, gy, left) {
    const L = clamp01(left);
    switch (id) {
      case 'tulang': {
        // tulang biskuit: batang + 2 bonggol di tiap ujung; habis dari kiri
        if (L <= 0) return [ell(cx + 3, gy - 1.2, 2, 1.1, 0.3, 'bone', { tone: 3 }), ell(cx - 1, gy - 0.8, 1.2, 0.8, 0, 'bone', { tone: 3 })];
        const x0 = cx - 5 + (1 - L) * 9, x1 = cx + 5;
        const out = [ell((x0 + x1) / 2, gy - 2.2, (x1 - x0) / 2 + 0.5, 1.7, 0, 'bone', { pw: 3 })];
        out.push(ell(x1 + 1, gy - 3.6, 2, 1.9, 0, 'bone'), ell(x1 + 1, gy - 1.3, 2, 1.6, 0, 'bone'));
        if (L > 0.75) out.push(ell(x0 - 1, gy - 3.6, 2, 1.9, 0, 'bone'), ell(x0 - 1, gy - 1.3, 2, 1.6, 0, 'bone'));
        return out;
      }
      case 'ikan': {
        // ikan menghadap kiri (kepala dekat hewan); habis jadi duri ikan
        const out = [poly([[cx + 4, gy - 3], [cx + 8.5, gy - 6.5], [cx + 8.5, gy + 0.2]], 'fishFin')];
        if (L <= 0) {
          out.push(ell(cx - 0.5, gy - 3, 4.5, 0.6, 0, 'bone', { tone: 2 }));
          for (let i = -3; i <= 2; i += 1.5) out.push(ell(cx + i, gy - 3, 0.45, 1.9, 0, 'bone', { tone: 2 }));
          out.push(ell(cx - 5.5, gy - 3, 1.8, 2, 0, 'bone', { tone: 2 }));
          return out;
        }
        const x0 = cx - 6 + (1 - L) * 8;
        out.push(ell((x0 + cx + 4.5) / 2, gy - 3, (cx + 4.5 - x0) / 2 + 0.6, 3.1, 0, (u, v) => (v > 0.35 ? 'bone' : 'fish')));
        out.push(poly([[cx - 1, gy - 5.8], [cx + 2.5, gy - 8], [cx + 3, gy - 5.5]], 'fishFin'));
        if (L < 1) for (let i = 0; i < 3; i++) out.push(ell(x0 + 0.3, gy - 4.6 + i * 1.6, 0.7, 0.6, 0, 'bone', { tone: 1 }));
        return out;
      }
      case 'semangka': {
        // potongan semangka berdiri: kulit hijau di bawah, daging merah setengah lingkaran; habis dari atas
        const rr = 6.5;
        const out = [ell(cx, gy - 1.3, rr + 0.4, 1.6, 0, 'rind', { maxY: gy })];
        if (L > 0) {
          const h = 6.2 * L;
          out.push(ell(cx, gy - 2.4, rr, h, 0, 'melon', { maxY: gy - 2 }));
          // biji
          if (L > 0.3) for (const [dx, dy] of [[-3, 2.4], [0, 3.6], [3, 2.4], [-1.5, 1.2], [1.5, 1.2]]) {
            if (dy * 1.4 < h) out.push(ell(cx + dx, gy - 2.4 - dy * L, 0.5, 0.7, 0, 'ink', { tone: 0 }));
          }
          out.push(ell(cx, gy - 2.6, rr - 0.4, 0.6, 0, 'bone', { tone: 1 }));
        }
        return out;
      }
      case 'daging': {
        // paha daging: tulang di kanan, daging bulat di kiri
        const out = [ell(cx + 4.5, gy - 2.2, 3.2, 1, -0.25, 'bone'), ell(cx + 7.6, gy - 3.4, 1.4, 1.4, 0, 'bone'), ell(cx + 7.8, gy - 1.6, 1.3, 1.2, 0, 'bone')];
        if (L > 0) out.push(ell(cx - 1.5 + (1 - L) * 2.5, gy - 3.4, 4.6 * (0.45 + 0.55 * L), 3.4 * (0.6 + 0.4 * L), -0.2, 'meat'));
        else out.push(ell(cx + 1.6, gy - 2.6, 1.6, 1.2, 0, 'bone'));
        return out;
      }
      case 'apel': {
        // apel merah; digigit dari kiri sampai tinggal bonggol
        if (L <= 0) return [ell(cx, gy - 3.5, 1.4, 3.3, 0, 'appleIn'), ell(cx, gy - 0.6, 2.2, 0.8, 0, 'apple'), ell(cx, gy - 6.6, 2.4, 0.9, 0, 'apple'), ell(cx + 0.4, gy - 8.6, 0.5, 1.4, 0.3, 'stem')];
        const out = [ell(cx, gy - 4, 4.6, 4.1, 0, 'apple'), ell(cx + 0.4, gy - 8.6, 0.5, 1.4, 0.3, 'stem'), ell(cx + 2.4, gy - 8.8, 1.8, 0.8, -0.5, 'leafF')];
        if (L < 1) {
          // bekas gigitan: lingkaran putih di sisi kiri, makin dalam
          const d = (1 - L) * 4.2;
          out.push(ell(cx - 5 + d, gy - 4.4, 2.6, 2.4, 0, 'appleIn', { clip: true, tone: 1 }));
          if (L < 0.5) out.push(ell(cx - 5 + d, gy - 1.6, 2, 1.8, 0, 'appleIn', { clip: true, tone: 1 }));
        }
        return out;
      }
      case 'anggur': {
        // setangkai anggur ungu (segitiga terbalik); dipetik dari kiri sampai tinggal tangkai
        const out = [ell(cx + 0.5, gy - 8.4, 0.5, 1.6, 0.2, 'stem'), ell(cx + 2.4, gy - 8.6, 1.8, 0.8, -0.5, 'leafF')];
        const berries = [[-3.6, -5.6], [0, -5.8], [3.6, -5.6], [-1.8, -3.2], [1.8, -3.2], [0, -1.2]];
        const keep = round(L * berries.length);
        berries.forEach(([dx, dy], i) => {
          if (i < berries.length - keep) return; // yang kiri-atas dimakan duluan
          out.push(ell(cx + dx, gy + dy, 2, 2, 0, 'grape'));
        });
        if (keep === 0) out.push(ell(cx, gy - 5, 0.45, 3, 0, 'stem'), ell(cx - 2, gy - 4.2, 1.8, 0.4, 0.5, 'stem'), ell(cx + 2, gy - 4.2, 1.8, 0.4, -0.5, 'stem'));
        return out;
      }
    }
    return [];
  }

  // Bola merah-putih (mainan). cx, cy = tengah; spin = sudut garis.
  function ballPrims(cx, cy, spin) {
    return [
      ell(cx, cy, 4, 4, 0, (u, v) => (abs(u * cos(spin) + v * sin(spin)) < 0.32 ? 'ballW' : 'ball')),
    ];
  }

  /** Item lepas untuk app (makanan jatuh / bola / "<makanan>-sisa"): kotak 24×16, alas di baris 15. */
  function composeItem(id) {
    const key = 'item/' + id;
    if (cache.has(key)) return cache.get(key);
    const T = makeTarget(24, 16);
    const sisa = id.endsWith('-sisa');
    const prims = id === 'bola' ? ballPrims(12, 11, 0.6) : foodPrims(sisa ? id.slice(0, -5) : id, 12, 15, sisa ? 0 : 1);
    drawLayer(T, { group: 'item', prims }, BASE_MATS);
    const out = { w: 24, h: 16, grid: T.color };
    cache.set(key, out);
    return out;
  }

  function puff(cx, cy, r, mat, seed, n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + hash(seed, i) * 0.6;
      const d = r * (0.45 + 0.25 * hash(seed + 7, i));
      out.push({ kind: 'ell', cx: cx + cos(a) * d * 1.25, cy: cy + sin(a) * d * 0.75, rx: r * (0.42 + 0.18 * hash(seed + 3, i)), ry: r * (0.36 + 0.14 * hash(seed + 5, i)), a: 0, mat });
    }
    out.push({ kind: 'ell', cx, cy, rx: r * 0.8, ry: r * 0.55, a: 0, mat });
    return out;
  }

  // ---------------------------------------------------------------------------
  // Animasi
  // ---------------------------------------------------------------------------

  const one = (o, variant) => [{ corgi: pose(o), variant }];
  const wag = (f, speed, amp, base) => (base == null ? 0.7 : base) + (amp == null ? 0.35 : amp) * sin(f * speed);

  const ANIMS = {
    idle: {
      label: 'Diam', note: 'Napas, kedip, ekor goyang', frames: 16, fps: 6,
      frame: (f) => one({
        by: (f % 8) >= 4 ? 1 : 0,
        tail: wag(f, TAU / 4),
        eyes: f === 9 ? 'blink' : 'open',
        earR: f >= 4 && f < 6 ? 0.2 : 0,
        ht: f >= 12 ? -0.12 : 0,
        mouth: f >= 12 ? 'pant' : 'smile',
      }),
    },
    walk: {
      label: 'Jalan', note: 'Jalan-jalan di layar', frames: 8, fps: 10,
      frame: (f) => {
        // Sudut kaki positif = telapak ke belakang (hewan menghadap kanan). Kaki diangkat saat
        // berayun ke DEPAN (sudut mengecil) dan menapak saat terdorong ke belakang, supaya cocok
        // dengan badan yang maju (diperbaiki 10 Desember 2026; dulu terbalik, kelihatan jalan mundur).
        // Amplitudo 0.45: telapak yang menapak bergeser ±17 piksel/detik, hampir sama dengan
        // kecepatan jalan di app (18 piksel sprite/detik), jadi kaki tidak terlihat meluncur.
        const ph = (f / 8) * TAU, s = sin(ph), c = cos(ph);
        const A = { a: 0.45 * s, plant: true, lift: max(0, -c) * 2.2 };
        const Bk = { a: -0.45 * s, plant: true, lift: max(0, c) * 2.2 };
        return one({
          by: abs(s) > 0.7 ? -1 : 0, tail: wag(f, TAU / 4), ht: 0.04 * sin(ph * 2), mouth: 'pant',
          legs: { fn: A, bf: A, ff: Bk, bn: Bk },
        });
      },
    },
    run: {
      label: 'Lari', note: 'Ngejar bola atau kursor', frames: 6, fps: 14,
      frame: (f) => {
        const ph = (f / 6) * TAU, s = sin(ph);
        // Kaki depan terangkat lebih tinggi saat berayun ke depan (dulu saat ke belakang).
        const fr = { a: 0.75 * s - 0.15, plant: true, lift: 1.5 + 1.5 * max(0, -cos(ph)) };
        const bk = { a: -0.75 * sin(ph + 1.2) + 0.15, plant: true, lift: 1.5 + 1.5 * max(0, cos(ph + 1.2)) };
        return one({
          by: -round(2 * max(0, sin(ph + 0.6))), tilt: 0.08 * sin(ph + 0.4), tail: 0.9, earL: -0.35, earR: -0.35,
          mouth: 'pant', hy: 1,
          legs: { fn: fr, ff: Object.assign({}, fr, { a: fr.a + 0.25 }), bn: bk, bf: Object.assign({}, bk, { a: bk.a - 0.25 }) },
        });
      },
    },
    sit: {
      label: 'Duduk', note: 'Istirahat sebentar', frames: 12, fps: 5,
      frame: (f) => one(Object.assign({}, SIT, {
        tail: wag(f, TAU / 6, 0.3, 0.6), eyes: f === 7 ? 'blink' : 'open',
        ht: f >= 9 ? 0.12 : 0, mouth: f >= 9 ? 'pant' : 'smile',
      })),
    },
    sleep: {
      label: 'Tidur', note: 'Saat kamu lama nggak pakai laptop', frames: 12, fps: 3, w: 72, h: 72, oy: 8,
      frame: (f) => one(Object.assign({}, LIE, {
        bodyRy: f % 4 < 2 ? 8 : 8.5, eyes: 'closed', mouth: 'smile',
        fx: (T, h) => {
          const q = h.X.pt(h.H[0], h.H[1]);
          // z kecil naik dari kepala, Z besar lebih tinggi & lebih ke kanan: jalurnya terpisah supaya tidak bertumpuk.
          const a = f % 6, b = (f + 3) % 6;
          // Mulai di kanan atas kepala (tidak menimpa telinga / jeruk capybara).
          fx(T, 'zS', q[0] + 10 + floor(a / 2), q[1] - 14 - a);
          fx(T, 'z', q[0] + 16 + b, q[1] - 23 - b * 2);
        },
      })),
    },
    happy: {
      label: 'Senang / dielus', note: 'Saat dielus atau diklik', frames: 12, fps: 10, h: 76, oy: 12,
      frame: (f) => {
        const k = f % 6;
        const up = [0, -3, -5, -5, -3, 0][k];
        const air = up < 0;
        return one({
          gy: up, eyes: 'happy', mouth: 'open', blush: true, tail: wag(f, TAU / 2, 0.45),
          earL: air ? -0.15 : 0, earR: air ? 0.15 : 0,
          legs: air ? { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.45, len: 6 }, bf: { a: 0.35, len: 6 } } : null,
          fx: (T, h) => {
            const q = h.X.pt(h.H[0], h.H[1]);
            fx(T, 'heart', q[0] + 2, q[1] - 23 - (f % 6));   // lebih tinggi: tidak menimpa jeruk capybara
            fx(T, 'heartS', q[0] - 17, q[1] - 8 - floor((f % 6) / 2));
          },
        });
      },
    },
    eat: {
      label: 'Makan', note: 'Waktu dikasih makan', frames: 8, fps: 6, w: 68,
      frame: (f) => one({
        tilt: 0.1, hx: -2, hy: 11 + (f % 2), ht: 0.25, eyes: 'happy', mouth: f % 2 ? 'chew' : 'smile', tail: wag(f, TAU / 2, 0.4),
        layers: {
          front: (h) => [
            { group: 'bowl', prims: [h.E([49, 56], 7.5, 4.5, 0, 'bowl', { minY: 54 }), h.E([49, 54.5], 7.5, 1.8, 0, 'bowl', { tone: 3 }), h.E([49, 54.2], 6, 1.2, 0, 'food')] },
          ],
        },
      }),
    },
    feast: {
      label: 'Makan favorit', note: 'Makanan favorit jatuh di depannya: endus, dimakan sampai habis, tinggal sisa, lalu senang',
      frames: 24, fps: 6, w: 76, h: 76, oy: 12,
      frame: (f, v, shapeId) => {
        const food = FOOD_OF[shapeId || 'bulat'] || 'tulang';
        const sniff = f < 4, done = f >= 19;
        const k = f - 4;
        const left = sniff ? 1 : done ? 0 : 1 - min(1, floor(k / 4) / 3.4 + (k % 4 >= 2 ? 0.08 : 0));
        const fx0 = 55;
        const ops = [{ layer: { group: 'food', prims: foodPrims(food, fx0, 12 + GROUND, done ? 0 : left) } }];
        let o;
        if (sniff) {
          o = { tilt: 0.06, hx: -1, hy: 7 + (f % 2), ht: 0.18, eyes: f === 1 ? 'blink' : 'open', look: [1, 1], mouth: f >= 2 ? 'pant' : 'smile', tail: wag(f, TAU / 2, 0.45),
            fx: f >= 2 ? (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sparkleS', q[0] + 16, q[1] - 12 + (f % 2)); } : null };
        } else if (!done) {
          const bite = k % 4 < 2;
          o = { tilt: 0.1, hx: -2, hy: bite ? 12 : 10, ht: bite ? 0.28 : 0.2, eyes: 'happy', mouth: bite ? 'chew' : 'smile', tail: wag(f, TAU / 2, 0.45),
            fx: k % 8 === 6 ? (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'heartS', q[0] - 16, q[1] - 6); } : null };
        } else {
          o = { eyes: 'happy', mouth: 'open', blush: true, ht: -0.1, tail: wag(f, TAU / 2, 0.45),
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'heart', q[0] + 2, q[1] - 22 - (f - 19)); } };
        }
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
    play: {
      label: 'Sundul bola', note: 'Bola di depannya: pasang kuda-kuda, lalu disundul pakai kepala (bolanya diatur app, menggelinding sendiri)',
      frames: 10, fps: 10, w: 72, h: 68, oy: 4, guide: 'ball',
      frame: (f) => {
        let o;
        if (f < 4) {
          // kuda-kuda main: dada turun, pantat naik, ekor kibas
          o = { tilt: 0.22, by: 1, hx: 1, hy: 4, ht: 0.05, eyes: 'open', look: [1, 1], mouth: 'pant', tail: wag(f, TAU / 2, 0.5, 0.9),
            legs: { fn: { a: -0.5, len: 5 }, ff: { a: -0.45, len: 5 } } };
        } else if (f < 7) {
          const k = f - 4;
          o = { gx: [2, 4, 4][k], gy: [-2, -1, 0][k], tilt: 0.12, hx: 3, hy: 5, ht: 0.25, eyes: 'sq', mouth: 'open', tail: 1.1, earL: -0.25, earR: -0.25,
            legs: k < 2 ? { fn: { a: -0.6, len: 7 }, ff: { a: -0.5, len: 7 }, bn: { a: 0.4, len: 8 }, bf: { a: 0.35, len: 8 } } : null };
        } else {
          o = { gx: [3, 1, 0][f - 7], eyes: 'happy', mouth: 'open', blush: true, ht: -0.08, tail: wag(f, TAU / 2, 0.45) };
        }
        return one(o);
      },
    },
    drag: {
      label: 'Dibawa', note: 'Saat kamu pegang pakai kursor', frames: 8, fps: 8, w: 72, h: 84, ox: 0, oy: 20,
      frame: (f) => {
        const ph = (f / 8) * TAU;
        const L = (k, base) => ({ a: 1.05 + base + 0.22 * sin(ph + k), len: 9 });
        return one({
          rot: -1.05 + 0.08 * sin(ph), pivot: [42, 26], gy: -12, gx: -4, ht: 0.95, hy: 1, tail: 0.2, eyes: 'wide', mouth: 'o', brows: 'worried',
          earL: -0.35, earR: 0.35,
          legs: { fn: L(0, 0.05), ff: L(1.4, -0.05), bn: L(2.2, 0.1), bf: L(3.4, 0) },
          fx: (T, h) => { if (f % 4 < 2) { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sweat', q[0] + 14, q[1] - 4 + (f % 4)); } },
        });
      },
    },
    fall: {
      label: 'Jatuh', note: 'Dilempar atau jatuh dari jendela', frames: 4, fps: 10, w: 68,
      frame: (f) => one({
        gy: -3, eyes: 'sq', mouth: 'open', tail: 1.2, earL: f % 2 ? -0.45 : -0.2, earR: f % 2 ? 0.45 : 0.2,
        legs: { fn: { a: -0.9, len: 7 }, ff: { a: -0.7, len: 7 }, bn: { a: 0.9, len: 7 }, bf: { a: 0.7, len: 7 } },
      }),
    },

    // Manjat tepi layar KANAN: badan tegak, kepala tetap tegak, telapak menempel di kolom 63.
    // Untuk tepi kiri, gambarnya dicerminkan. guide: 'wall' = sisi yang ditempel.
    climb: {
      label: 'Manjat', note: 'Manjat tepi layar', frames: 8, fps: 10, guide: 'wall', w: 64, h: 76, ox: 0, oy: 12,
      frame: (f) => {
        const ph = (f / 8) * TAU, s = sin(ph), c = cos(ph);
        // Sama seperti jalan: kaki diangkat saat berayun ke atas (depan), menapak saat mendorong ke bawah.
        const A = { a: 0.5 * s, plant: true, lift: max(0, -c) * 2.5 };
        const Bk = { a: -0.5 * s, plant: true, lift: max(0, c) * 2.5 };
        // Kelihatan berusaha (diminta 10 Desember 2026): dua kali per siklus badan terangkat sedikit
        // (menarik diri), saat itu mata terpejam ><, gigi mengatup, kepala mengangguk. Di antaranya mata
        // melirik ke atas dengan alis cemas. Kepala condong ke atas-dinding & lebih nempel ke badan
        // (dulu tegak menghadap depan, kelihatan seperti tempelan). Telinga rebah, ekor kaku, keringat.
        const pull = max(0, sin(ph * 2 - 0.6)), strain = pull > 0.5;
        return one({
          rot: -Math.PI / 2, pivot: [32, 32], gx: 3, gy: -round(2 * pull),
          tail: 0.2 + 0.05 * sin(ph), earL: -0.45, earR: -0.45,
          eyes: strain ? 'sq' : 'open', look: [1, -1], brows: strain ? null : 'worried', mouth: strain ? 'grr' : 'open',
          ht: 1.0 + 0.08 * sin(ph * 2), hx: 4, hy: 6,
          legs: { fn: A, bf: A, ff: Bk, bn: Bk },
          fx: (T, h) => {
            if (f < 2 || f > 5) return;
            const q = h.X.pt(h.H[0], h.H[1]);
            fx(T, 'sweat', q[0] - 12, q[1] - 8 + (f - 2));   // keringat menetes di belakang kepala
          },
        });
      },
    },
    // Gelantungan di bawah tepi atas (menu bar): kepala tepat di bawah tepi, kedua kaki depan lurus ke atas
    // dari balik kepala dan "nyangkut" di tepi (terpotong rata di baris 0 kanvas = pegangan), badan & kaki
    // belakang menjuntai. Lengan panjangnya tersembunyi di balik kepala, jadi tidak terlihat memanjang.
    // Posisi kepala dihitung dari bentuk tiap hewan supaya kepala pas di tengah kedua lengan.
    hang: {
      label: 'Gelantungan', note: 'Gelantungan di bawah menu bar', frames: 12, fps: 8, guide: 'ceil', w: 64, h: 70, ox: 0, oy: 6,
      frame: (f, variant, shapeId) => {
        const SH = SHAPES[shapeId || 'bulat'];
        const ph = (f / 12) * TAU;
        const R = -Math.PI / 2;
        const hy = SH.hips.fn[1] - SH.head.at[1];              // kepala segaris dengan bahu
        const hx = 4;
        const headX = B0[0] + SH.body.dx + SH.head.at[0] + hx;   // sebelum diputar
        const headTop = 50 - (headX - 39) - SH.head.ry;          // baris atas kepala setelah diputar (gy = 0)
        const arm = (k) => ({ a: R + k, len: 30 });
        const dangle = (k) => ({ a: Math.PI / 2 + 0.25 * sin(ph + k), len: 8 });
        return one({
          rot: R, pivot: [39, 50], gx: -4, gy: -6 + (SH.hangGap || 8) - headTop, ht: -R + 0.06 * sin(ph), hx, hy,
          tail: 0.9 + 0.25 * sin(ph + 1), eyes: f === 7 ? 'blink' : 'open', look: [0, -1], mouth: f < 6 ? 'smile' : 'pant',
          earL: -0.6, earR: 0.6, bodyRy: 9.5 + (f % 6 < 3 ? 0 : 0.4),
          legs: { fn: arm(0.1), ff: arm(-0.1), bn: dangle(0), bf: dangle(1.5) },
        });
      },
    },
    // Gelantungan sambil pindah (monkey bar): tangan gantian maju. Satu tangan nyangkut di tepi (lurus ke atas,
    // terpotong di baris 0), tangan lain lepas sebentar, diayun ke depan, lalu nyangkut lagi. Badan ikut
    // berayun dan kaki belakang tertinggal di belakang. Gerak ke samping diatur app, di strip kepala tetap di tempat.
    hangMove: {
      label: 'Gelantungan pindah', note: 'Tangan gantian maju di bawah menu bar', frames: 8, fps: 6, guide: 'ceil', w: 64, h: 70, ox: 0, oy: 6,
      frame: (f, variant, shapeId) => {
        const SH = SHAPES[shapeId || 'bulat'];
        const ph = (f / 8) * TAU;
        const R = -Math.PI / 2;
        const hy = SH.hips.fn[1] - SH.head.at[1];
        const hx = 4;
        const headX = B0[0] + SH.body.dx + SH.head.at[0] + hx;
        const headTop = 50 - (headX - 39) - SH.head.ry;
        // Kepala setinggi gelantungan diam, jadi lengan yang nyangkut tetap tersembunyi di balik kepala
        // (cuma ujungnya kelihatan di atas kepala, tidak memanjang). Tiap tangan 8 frame:
        // 0-3 nyangkut (sudutnya geser sedikit dari depan ke belakang), 4-6 lepas dan diayun ke depan
        // sepenuhnya di balik kepala (tidak nongol di samping kepala), 7 nyangkut lagi di depan.
        // Tangan satunya telat 4 frame, jadi selalu ada yang pegangan: di atas kepala kelihatan
        // ujung tangan gantian satu-dua-satu.
        const top = 22 + (SH.hangGap || 8) - 8;           // panjang lengan dari bahu sampai tepi atas
        const G = 0.18;
        const arm = (k) => {
          const p = (f + k) % 8;
          if (p < 4) { const sw = G - (2 * G) * (p / 3); return { a: R + sw, len: top / Math.cos(sw) + 8 }; }
          if (p < 7) return { a: R - G + G * (p - 4), len: 10 };   // tersembunyi di balik kepala
          return { a: R + G, len: top / Math.cos(G) + 8 };
        };
        const trail = (k) => ({ a: Math.PI / 2 - 0.35 + 0.15 * sin(ph * 2 + k), len: 8 });
        return one({
          rot: R + 0.05 * sin(ph * 2), pivot: [39, 50], gx: -4, gy: -6 + (SH.hangGap || 8) - headTop, ht: -R + 0.05 * sin(ph * 2), hx, hy,
          tail: 1.2 + 0.2 * sin(ph * 2), eyes: 'open', look: [1, -1], mouth: 'pant',
          earL: -0.65, earR: 0.55, bodyRy: 9.5,
          legs: { fn: arm(0), ff: arm(4), bn: trail(0), bf: trail(1.5) },
        });
      },
    },
    // Lompat naik ke atap jendela / loncat turun dari jendela. Tinggi & jarak lompatan diatur app (fisika),
    // di strip telapak tetap di garis tanah. App memilih frame sesuai fase:
    // 0-1 ancang-ancang (pantat naik), 2 tolakan (+debu), 3 naik, 4 puncak, 5 turun, 6 mendarat gepeng (+debu), 7 bangun.
    jump: {
      label: 'Lompat', note: 'Lompat naik ke jendela atau turun dari jendela', frames: 8, fps: 10, guide: 'jump', w: 72, h: 72, ox: 0, oy: 4,
      frame: (f) => {
        const dust = (pts) => (T) => pts.forEach(([n, x, y]) => fx(T, n, x, y));
        switch (f) {
          case 0: return one({ by: 2, sqx: 1.03, sqy: 0.94, hy: 2, ht: -0.12, look: [1, -1], earL: -0.2, earR: -0.2, tail: 0.5, mouth: 'smile' });
          case 1: return one({ by: 3, tilt: 0.12, sqx: 1.06, sqy: 0.9, hy: 3, ht: -0.22, look: [1, -1], earL: -0.3, earR: -0.3, tail: 1.3, mouth: 'flat' });
          case 2: return one({
            by: -1, tilt: -0.3, sqx: 0.97, sqy: 1.05, ht: -0.1, look: [1, -1], earL: -0.45, earR: -0.45, tail: 0.3, mouth: 'open',
            fx: dust([['poof', 15, 61], ['poofS', 5, 62]]),
            legs: { fn: { a: -1.0, len: 8 }, ff: { a: -0.8, len: 8 }, bn: { a: 0.75, len: 10 }, bf: { a: 0.6, len: 10 } },
          });
          case 3: return one({
            by: -1, tilt: -0.24, ht: -0.05, look: [1, -1], earL: -0.55, earR: -0.55, tail: 1.3, mouth: 'open',
            legs: { fn: { a: -1.45, len: 8 }, ff: { a: -1.3, len: 8 }, bn: { a: 1.15, len: 9 }, bf: { a: 1.0, len: 9 } },
          });
          case 4: return one({
            look: [1, -1], mouth: 'open', earL: 0.1, earR: 0.1, tail: 1.0,
            legs: { fn: { a: -0.75, len: 6 }, ff: { a: -0.6, len: 6 }, bn: { a: 0.7, len: 6 }, bf: { a: 0.55, len: 6 } },
          });
          case 5: return one({
            tilt: 0.21, ht: 0.1, look: [1, 1], mouth: 'open', earL: 0.4, earR: 0.4, tail: 0.6,
            legs: { fn: { a: -0.35, len: 9 }, ff: { a: -0.2, len: 9 }, bn: { a: 0.55, len: 7 }, bf: { a: 0.45, len: 7 } },
          });
          case 6: return one({
            by: 3, sqx: 1.08, sqy: 0.88, hy: 2, eyes: 'sq', mouth: 'smile', earL: -0.3, earR: -0.3, tail: 0.8,
            fx: dust([['poof', 7, 61], ['poof', 57, 61]]),
          });
          default: return one({ by: 1, eyes: 'happy', mouth: 'open', earL: 0.1, earR: 0.1, tail: wag(f, TAU / 2, 0.4) });
        }
      },
    },
    // ---------------------------------------------------- animasi random aneh
    koran: {
      label: 'Poop sambil baca koran', note: 'Pakai kacamata baca, ngeden, lalu lega', weird: true,
      frames: 60, fps: 8, w: 84, h: 64, ox: 20, oy: 0,
      frame: (f) => {
        const ops = [];
        const pooped = f >= 36;
        const poopX = 20 - 7, groundY = GROUND - 1;
        if (pooped) {
          const s = f === 36 ? 0.55 : f === 37 ? 1.12 : 1;
          ops.push({ layer: { group: 'poop', prims: poopPrims(poopX, groundY, s) } });
        }
        const strain = f >= 26 && f < 36;
        const relief = f >= 37 && f < 46;
        let half = 12;
        if (f < 7) half = f < 2 ? 0 : lerp(4, 12, ease((f - 2) / 5));
        const flipF = f - 16;
        if (flipF >= 0 && flipF < 4) half = [7, 2, 7, 12][flipF];
        const layout = f >= 18 ? 1 : 0;
        const shake = strain ? (f % 2 ? 1 : -1) : 0;
        const look = (!strain && !relief && f >= 7) ? [[0, 0], [-1, 0], [0, 0], [1, 0]][floor(f / 3) % 4] : [0, 0];
        const paperC = [40 + shake * 0.5, 43];
        ops.push({
          corgi: pose(Object.assign({}, SIT, {
            bx: SIT.bx + shake, hy: SIT.hy + (strain ? 1 : 0), ht: 0.1,
            tail: f === 36 || f === 37 ? 1.3 : -0.1,
            glasses: f >= 2 ? 'read' : null,
            eyes: strain ? 'sq' : relief ? 'happy' : f < 7 ? 'open' : 'half',
            look, brows: strain ? 'worried' : null, blush: strain || relief,
            mouth: strain ? 'wavy' : relief ? 'smile' : 'flat',
            legs: half > 0 ? Object.assign({}, SIT.legs, { fn: { a: -1.05, len: 8 }, ff: { a: -1.15, len: 8 } }) : SIT.legs,
            layers: {
              front: (h) => (half > 0 ? newspaper(h, paperC, half, layout) : null),
              top: (h) => [{ group: 'paws', prims: half > 6 ? [h.E([paperC[0] - half + 1, 36.5], 2.8, 2.2, 0, 'white'), h.E([paperC[0] + half - 1, 36.5], 2.8, 2.2, 0, 'white', { dark: 1 })] : [] }],
            },
            fx: (T, h) => {
              if (half > 6) drawInk(T, h, paperC, layout);
              const q = h.X.pt(h.H[0], h.H[1]);
              if (strain && f % 4 < 3) fx(T, 'sweat', q[0] + 13, q[1] - 6 + (f % 4));
              if (relief) { fx(T, 'sparkle', q[0] + 14, q[1] - 12 + (f % 2)); fx(T, 'sparkleS', q[0] - 13, q[1] - 9); }
            },
          })),
        });
        if (f >= 46) {
          const k = f - 46;
          ops.push({ fx: 'stink', x: poopX - 3, y: groundY - 16 - (k % 6) });
          ops.push({ fx: 'stink', x: poopX + 3, y: groundY - 19 - ((k + 3) % 6) });
          const a = k * 0.9;
          ops.push({ fx: 'fly', x: poopX + round(cos(a) * 7), y: groundY - 14 + round(sin(a) * 3) });
        }
        return ops;
      },
    },
    backflip: {
      label: 'Back flip', note: 'Ancang-ancang, salto, ta-da!', weird: true,
      frames: 24, fps: 14, w: 96, h: 100, ox: 16, oy: 36,
      frame: (f) => {
        let o;
        if (f < 4) {
          o = { by: f < 2 ? 1 : 2, eyes: 'sq', mouth: 'flat', tail: 0.2, ht: 0.1, hy: f < 2 ? 1 : 2 };
        } else if (f < 6) {
          o = {
            gy: f === 4 ? -4 : -9, tilt: -0.25, eyes: 'sq', mouth: 'open', tail: 0.4, earL: -0.3, earR: -0.3,
            legs: { fn: { a: -0.2, len: 9 }, ff: { a: -0.1, len: 9 }, bn: { a: 0.45, len: 9 }, bf: { a: 0.35, len: 9 } },
          };
        } else if (f < 17) {
          const t = (f - 6) / 10;
          const tuck = { fn: { a: -0.9, len: 5 }, ff: { a: -0.8, len: 5 }, bn: { a: 0.9, len: 5 }, bf: { a: 0.8, len: 5 } };
          o = {
            rot: -TAU * ease(t), gy: -round(lerp(11, 22, sin(t * Math.PI) ** 0.6) * (t < 0.95 ? 1 : 0.5)),
            hx: -3, hy: 3, eyes: 'sq', mouth: 'open', tail: 0.3, earL: -0.3, earR: -0.3, legs: tuck,
          };
        } else if (f < 19) {
          o = { by: f === 17 ? 2 : 1, hy: 2, sqx: 1.06, sqy: 0.92, eyes: 'happy', mouth: 'open', tail: 0.6 };
        } else {
          o = {
            eyes: 'happy', mouth: 'open', blush: true, tail: wag(f, TAU / 2, 0.45), ht: -0.1,
            fx: (T, h) => {
              const q = h.X.pt(h.H[0], h.H[1]);
              fx(T, f % 2 ? 'sparkle' : 'star', q[0] + 15, q[1] - 14);
              fx(T, f % 2 ? 'star' : 'sparkle', q[0] - 16, q[1] - 10);
              fx(T, 'sparkleS', q[0] + 2, q[1] - 22 + (f % 2));
            },
          };
        }
        return one(o);
      },
    },
    tarung: {
      label: 'Tarung', note: 'Kalau ada dua pet: saling melotot, gelut di awan debu, lalu pusing', weird: true, duo: true,
      frames: 46, fps: 10, w: 128, h: 80, ox: 0, oy: 16,
      // variant boleh berupa pasangan "kiri+kanan" (misal "merah+merah") untuk dua pet di aplikasi;
      // kalau cuma satu varian, lawannya varian yang lain.
      frame: (f, variant) => {
        const [me, pair] = String(variant).split('+');
        const other = pair || (me === 'merah' ? 'tricolor' : 'merah');
        const ops = [];
        if (f < 12) {
          const step = f >= 6 ? min(5, f - 5) : 0;
          const tremble = f % 2;
          const glare = {
            bx: step, tilt: 0.1, hy: 2, brows: 'angry', mouth: 'grr', tail: 0.95 + 0.1 * tremble, earL: -0.25, earR: -0.25,
            by: tremble,
            legs: { fn: { a: -0.15, plant: true }, ff: { a: -0.1, plant: true }, bn: { a: 0.2, plant: true }, bf: { a: 0.15, plant: true } },
          };
          ops.push({ corgi: pose(glare), variant: me });
          ops.push({ corgi: pose(Object.assign({}, glare, { by: 1 - tremble })), variant: other, mirror: true });
          if (f % 3 !== 2) ops.push({ fx: 'bolt', x: 64, y: 34 + (f % 2) });
        } else if (f < 32) {
          const k = f - 12;
          const cx = 64 + (k % 2 ? 2 : -2), cy = 50 + (k % 3 === 0 ? -1 : 1);
          // kaki & ekor yang mencuat dari awan
          const limbs = [];
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * TAU + hash(k, i) * 1.2;
            const ex = cx + cos(a) * 29, ey = cy + sin(a) * 19;
            const mat = (i + k) % 2 ? 'fur' : 'dark';
            limbs.push({ kind: 'ell', cx: ex, cy: ey, rx: 3.6, ry: 7.5, a: a + Math.PI / 2, mat: (u, v) => (v < -0.45 ? 'white' : mat) });
          }
          const limbLayer = { group: 'limbs', prims: limbs };
          ops.push({ layer: limbLayer, mats: me });
          ops.push({ layer: { group: 'cloud', prims: puff(cx, cy, 24, 'dust', k, 9) } });
          const syms = ['star', 'hash', 'at', 'bang', 'star', 'sparkle'];
          for (let i = 0; i < 4; i++) {
            const a = hash(k + 50, i) * TAU;
            ops.push({ fx: syms[(k + i) % syms.length], x: cx + cos(a) * 26, y: cy + sin(a) * 18 - 4 });
          }
          if (k % 4 < 2) ops.push({ fx: me === 'merah' ? 'tuft' : 'tuftD', x: cx - 30 + k, y: cy - 22 + (k % 4) });
        } else {
          const k = f - 32;
          const dizzy = {
            eyes: 'dizzy', mouth: 'wavy', tail: -0.2, earL: -0.3, earR: 0.3, ht: 0.12 * sin(k * 0.8),
          };
          const stars = (T, h, phase) => {
            const q = h.X.pt(h.H[0], h.H[1]);
            for (let i = 0; i < 3; i++) {
              const a = k * 0.9 + i * (TAU / 3) + phase;
              fx(T, i === 1 ? 'sparkleS' : 'star', q[0] + 2 + round(cos(a) * 11), q[1] - 17 + round(sin(a) * 3));
            }
          };
          ops.push({
            corgi: pose(Object.assign({}, SIT, dizzy, {
              bx: SIT.bx + 4,
              fx: (T, h) => stars(T, h, 0),
            })), variant: me,
          });
          ops.push({ corgi: pose(Object.assign({}, SIT, dizzy, { bx: SIT.bx + 4, ht: -dizzy.ht, fx: (T, h) => stars(T, h, 1.3) })), variant: other, mirror: true });
          if (k < 10) {
            ops.push({ fx: 'tuft', x: 56 + (k % 3), y: 30 + k * 2 });
            ops.push({ fx: 'tuftD', x: 70 - (k % 3), y: 24 + k * 2 });
          }
        }
        return ops;
      },
    },
    kentut: {
      label: 'Kentut lalu kaget', note: 'Pfft... siapa itu?! Lalu kipas-kipas', weird: true,
      frames: 32, fps: 10, w: 84, h: 72, ox: 20, oy: 8,
      frame: (f) => {
        const ops = [];
        const oy = 8;   // kanvas ditinggikan supaya tanda ! tidak kepotong saat loncat kaget
        const gasK = f - 8;
        const startled = f >= 9 && f < 14;
        if (gasK >= 0) {
          const grow = min(1, (gasK + 1) / 5);
          const fade = f >= 24 ? 1 - (f - 24) / 9 : 1;
          const r = 8 * grow * fade + 2;
          if (fade > 0.15) ops.push({ layer: { group: 'gas', prims: puff(20 + 5 - gasK * 0.6, oy + 38 - gasK * 0.4, r, 'gas', 3, 5) } });
        }
        let o;
        if (f < 8) {
          o = { tilt: f >= 4 ? (f % 2 ? 0.05 : -0.05) : 0, tail: f >= 4 ? 1.0 : wag(f, TAU / 4), mouth: 'smile', eyes: f === 2 ? 'blink' : 'open' };
        } else if (startled) {
          const up = [-4, -7, -7, -5, -2][f - 9];
          o = {
            gy: up, eyes: 'wide', mouth: 'o', brows: 'up', tail: 1.4, earL: -0.2, earR: 0.2,
            legs: { fn: { a: -0.6, len: 7 }, ff: { a: -0.5, len: 7 }, bn: { a: 0.6, len: 7 }, bf: { a: 0.5, len: 7 } },
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'bang', q[0] + 2, q[1] - 21); },
          };
        } else if (f < 22) {
          o = { ht: -0.22, hx: -1, eyes: 'wide', look: [-1, 0], brows: 'up', mouth: 'o', tail: 0.9 };
        } else {
          const wave = sin((f - 22) * 1.6);
          o = {
            eyes: 'sq', mouth: 'wavy', blush: true, tail: 0.3, ht: 0.08,
            legs: { fn: { a: -2.0 + 0.35 * wave, len: 8.5 } },
          };
        }
        ops.push({ corgi: pose(o) });
        if (f >= 22) {
          const k = f - 22;
          ops.push({ fx: 'stink', x: 20 + 4, y: oy + 26 - (k % 5) });
          ops.push({ fx: 'stink', x: 20 + 10, y: oy + 30 - ((k + 2) % 5) });
        }
        return ops;
      },
    },
    gitar: {
      label: 'Main gitar', note: 'Genjrang-genjreng (tanpa suara)', weird: true,
      frames: 24, fps: 8, w: 66, h: 72, oy: 8,
      frame: (f) => {
        const bob = f % 4 < 2 ? 0 : 1;
        const strum = f % 2 ? -1.5 : 1.5;
        return one(Object.assign({}, SIT, {
          hy: SIT.hy + bob, ht: f % 8 < 4 ? 0.1 : -0.06, eyes: 'happy', mouth: f % 8 < 4 ? 'o' : 'smile', blush: true,
          tail: wag(f, TAU / 4, 0.3, -0.1),
          legs: Object.assign({}, SIT.legs, { fn: { a: -0.7, len: 6 }, ff: { a: -1.2, len: 9 } }),
          layers: {
            front: (h) => {
              const { E } = h;
              const g = 0.62; // kemiringan gitar
              const along = (d) => [38 + cos(-g) * d, 45 + sin(-g) * d];
              return [{
                group: 'guitar', prims: [
                  E(along(16), 1.6, 9.5, Math.PI / 2 - g, 'neck', { pw: 6 }),
                  E(along(26), 2.4, 3.2, Math.PI / 2 - g, 'neck', { pw: 4, dark: 1 }),
                ],
              }, {
                group: 'gbody', prims: [
                  E(along(0), 7.5, 6.5, -g, 'wood'), E(along(6.5), 5.4, 5, -g, 'wood'),
                  E(along(4.2), 1.9, 1.9, 0, 'nose', { tone: 3 }),
                ],
              }];
            },
            top: (h) => [{ group: 'paws', prims: [h.E([35, 43 + strum], 2.8, 2.3, 0, 'white'), h.E([51, 35], 2.6, 2.1, 0, 'white', { dark: 1 })] }],
          },
          fx: (T, h) => {
            const q = h.X.pt(h.H[0], h.H[1]);
            // Not balok melayang di atas kepala, di luar telinga (dulu menempel di telinga).
            fx(T, f % 6 < 3 ? 'note' : 'notes', q[0] + 9 + floor((f % 6) / 2), q[1] - 22 - (f % 6));
            fx(T, 'note', q[0] - 19 - floor(((f + 3) % 6) / 2), q[1] - 9 - ((f + 3) % 6) * 2, { n: '#3FB4FF' });
          },
        }));
      },
    },
    selfie: {
      label: 'Selfie', note: 'Pose imut, cekrek, lalu cek hasilnya', weird: true,
      frames: 26, fps: 8,
      frame: (f) => {
        const flash = f === 10 || f === 11;
        const checking = f >= 18;
        const armA = checking ? -1.75 : -2.35;
        return one(Object.assign({}, SIT, {
          ht: checking ? 0.05 : -0.16 + (f % 6 < 3 ? 0 : 0.04),
          eyes: flash ? 'sq' : checking ? 'open' : f >= 12 ? 'happy' : 'open', eyesR: !flash && !checking && f < 10 ? 'happy' : null,
          look: checking ? [1, -1] : [0, 0],
          mouth: checking ? 'smile' : 'pant', blush: true, tail: wag(f, TAU / 3, 0.3, -0.1),
          legs: Object.assign({}, SIT.legs, { fn: { a: armA, len: 11 } }),
          layers: {
            top: (h) => {
              const hp = h.bw(h.SH.hips.fn[0], h.SH.hips.fn[1]);
              const d = [-sin(armA), cos(armA)];
              const ph = [hp[0] + d[0] * 13, hp[1] + d[1] * 13];
              h.phone = ph;
              return [{
                group: 'phone', prims: [
                  h.E(ph, 3, 4.6, 0.25, 'dark', { pw: 6 }),
                  h.E(ph, 2.1, 3.5, 0.25, 'screen', { pw: 6, clip: true, tone: flash ? 0 : null }),
                ],
              }, { group: 'paws', prims: [h.E([ph[0] - 2, ph[1] + 3], 2.6, 2.2, 0, 'white')] }];
            },
          },
          fx: (T, h) => {
            const p = h.X.pt(h.phone[0], h.phone[1]);
            if (flash) fx(T, 'flash', p[0], p[1] - 1);
            if (f >= 12 && f < 18) fx(T, 'sparkle', p[0] - 18, p[1] + 2 - (f % 2));
            if (checking) fx(T, 'heart99', p[0] + 1, p[1] - 9 - ((f - 18) % 4));
          },
        }));
      },
    },
    joget: {
      label: 'Joget', note: 'Pakai kacamata hitam, goyang kiri-kanan', weird: true,
      frames: 16, fps: 10, h: 72, oy: 8,
      frame: (f) => {
        const beat = floor(f / 4) % 2;
        const k = f % 4;
        const up = [0, -1, -2, -1][k];
        const raised = { a: -1.3 + 0.2 * sin(k * 1.5), len: 7 };
        return one({
          by: up, tilt: beat ? 0.07 : -0.07, ht: beat ? -0.12 : 0.12, glasses: 'sun', eyes: 'open',
          mouth: k < 2 ? 'open' : 'smile', tail: wag(f, TAU / 2, 0.5),
          legs: beat ? { fn: raised } : { ff: raised },
          fx: (T, h) => {
            const q = h.X.pt(h.H[0], h.H[1]);
            fx(T, beat ? 'note' : 'notes', q[0] + (beat ? 9 : -19), q[1] - (beat ? 26 : 12) - k);   // di luar telinga
            if (k === 0) fx(T, 'sparkle', q[0] + (beat ? -19 : 13), q[1] - (beat ? 12 : 26));
          },
        });
      },
    },
  };

  const BASIC = ['idle', 'walk', 'run', 'sit', 'sleep', 'happy', 'eat', 'drag', 'fall', 'climb', 'hang', 'hangMove', 'jump', 'feast', 'play'];
  const WEIRD = ['koran', 'backflip', 'tarung', 'kentut', 'gitar', 'selfie', 'joget'];
  // Animasi dasar yang masih menunggu persetujuan: tampil di preview, belum ikut diekspor ke app.
  const DRAFT = [];

  // ---------------------------------------------------------------------------
  // Penyusun frame
  // ---------------------------------------------------------------------------

  function flipInto(dst, src) {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.color[y * src.w + x];
        if (c) dst.color[y * dst.w + (dst.w - 1 - x)] = c;
      }
    }
  }

  function overlay(dst, src) {
    for (let i = 0; i < src.color.length; i++) if (src.color[i]) dst.color[i] = src.color[i];
  }

  const cache = new Map();

  // Hewan lain (kucing, capybara, dino, ...) didaftarkan dari art/hewan-hd.js.
  // Tiap hewan = satu entri SHAPES (punya fungsi draw / hook sendiri) plus
  // varian warna dan animasi aneh miliknya sendiri. Animasi dasar dipakai
  // bersama dari ANIMS.
  const SPECIES = {
    corgi: { id: 'corgi', label: 'Corgi', shape: 'bulat', variants: VARIANTS, basic: BASIC, weird: WEIRD, anims: {} },
  };
  function registerSpecies(def) {
    SPECIES[def.id] = def;
    SHAPES[def.shape] = def.shapeDef;
    return def;
  }
  function speciesOfShape(shapeId) {
    for (const k in SPECIES) if (SPECIES[k].shape === shapeId) return SPECIES[k];
    return SPECIES.corgi;
  }
  function animOf(shapeId, animId) {
    const sp = speciesOfShape(shapeId);
    return (sp.anims && sp.anims[animId]) || ANIMS[animId];
  }
  function layerMats(shapeId, variantId) {
    const SH = SHAPES[shapeId];
    return SH && SH.mats ? SH.mats(variantId) : matsFor(variantId);
  }

  /**
   * Susun satu frame. Hasil: { w, h, ox, oy, grid } — grid berisi '#RRGGBB'
   * atau null. (ox, oy) = posisi kotak 64×64 corgi di dalam kanvas, jadi
   * kaki selalu menapak di baris oy + GROUND.
   * shapeId: bentuk/hewan ('bulat' = corgi B, default; 'klasik' = corgi A;
   * atau bentuk hewan lain yang didaftarkan).
   */
  function compose(variantId, animId, frame, shapeId) {
    shapeId = shapeId || 'bulat';
    const key = shapeId + '/' + variantId + '/' + animId + '/' + frame;
    if (cache.has(key)) return cache.get(key);
    const anim = animOf(shapeId, animId);
    if (!anim) throw new Error('Animasi tidak dikenal: ' + animId);
    const f = ((frame % anim.frames) + anim.frames) % anim.frames;
    const w = anim.w || SIZE, h = anim.h || SIZE, ox = anim.ox || 0, oy = anim.oy || 0;
    const T = makeTarget(w, h);
    // Animasi duo menerima pasangan "kiri+kanan"; bahan default memakai varian kiri.
    const base = String(variantId).split('+')[0];
    for (const op of anim.frame(f, variantId, shapeId)) {
      if (op.corgi) {
        const v = op.variant || base;
        if (!op.corgi.shape) op.corgi = Object.assign({}, op.corgi, { shape: shapeId });
        if (op.mirror) {
          const tmp = makeTarget(w, h);
          drawCorgi(tmp, op.corgi, v, [ox, oy]);
          flipInto(T, tmp);
        } else {
          const tmp = makeTarget(w, h);
          drawCorgi(tmp, op.corgi, v, [ox, oy]);
          overlay(T, tmp);
        }
      } else if (op.layer) {
        const tmp = makeTarget(w, h);
        drawLayer(tmp, op.layer, layerMats(shapeId, op.mats || base));
        overlay(T, tmp);
      } else if (op.fx) {
        fx(T, op.fx, op.x, op.y, op.pal);
      } else if (op.paint) {
        op.paint(T);
      }
    }
    const out = { w, h, ox, oy, grid: T.color };
    cache.set(key, out);
    return out;
  }

  /** Poop yang tertinggal di lantai setelah animasi koran (16×16, alas di baris 15). */
  function composePoop() {
    if (cache.has('poop')) return cache.get('poop');
    const T = makeTarget(16, 16);
    drawLayer(T, { group: 'poop', prims: poopPrims(7.5, 15, 1) }, BASE_MATS);
    const out = { w: 16, h: 16, grid: T.color };
    cache.set('poop', out);
    return out;
  }

  /** Gambar diam untuk membandingkan bentuk: pose 'stand' | 'sit' | 'happy'. */
  function composeShape(variantId, shapeId, poseId) {
    const key = 'shape/' + variantId + '/' + shapeId + '/' + poseId;
    if (cache.has(key)) return cache.get(key);
    const T = makeTarget(SIZE, SIZE);
    const base = poseId === 'sit' ? Object.assign({}, SIT) : {};
    if (poseId === 'happy') Object.assign(base, { eyes: 'happy', mouth: 'open', blush: true, tail: 1.1 });
    drawCorgi(T, pose(Object.assign(base, { shape: shapeId })), variantId, [0, 0]);
    const out = { w: SIZE, h: SIZE, ox: 0, oy: 0, grid: T.color };
    cache.set(key, out);
    return out;
  }

  // Bagian dalam mesin gambar, dipakai art/hewan-hd.js untuk hewan lain.
  const engine = {
    SIZE, GROUND, PAW_Y, B0, TAU, BASE_MATS, FACE, EYES, BROWS, MOUTHS, GLASSES, FX, SIT, LIE,
    drawLayer, drawStamp, fx, put, pose, one, wag, foodPrims, ballPrims, FOOD_OF, FOOD_LABEL, rot2, lerp, ease, clamp01, hash, puff, poopPrims, makeTarget, drawCorgi,
  };

  return { SIZE, GROUND, VARIANTS, ANIMS, BASIC, DRAFT, WEIRD, SHAPES, SPECIES, SPRITE_ANIMS, compose, composePoop, composeItem, composeShape, composeSprite, registerSpecies, engine, FOOD_OF, FOOD_LABEL };
});
