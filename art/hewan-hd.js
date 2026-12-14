/*
 * Virtual Pet — hewan lain dengan gaya & mesin yang sama dengan corgi B
 * (bulat imut, 64×64, bayangan halus 5 tingkat warna).
 *
 * Tiap hewan didaftarkan ke CorgiArt.registerSpecies: bentuk badan (hook
 * gambar di SHAPES), varian warna, dan animasi aneh miliknya sendiri.
 * Animasi dasar (diam, jalan, lari, duduk, tidur, senang, makan, dibawa,
 * jatuh) dipakai bersama dari art/corgi-hd.js.
 *
 * Koordinat: prim di dalam layers (h.E) memakai koordinat kotak 64×64 dan
 * ikut transformasi pose. Prim di op.layer / op.fx memakai koordinat kanvas
 * animasi (kotak 64×64 ada di ox, oy).
 */
(function (root, factory) {
  const C = typeof module === 'object' && module.exports ? require('./corgi-hd.js') : root.CorgiArt;
  const api = factory(C);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HewanArt = api;
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const K = C.engine;
  const { GROUND, TAU, BASE_MATS, FACE, EYES, FX, SIT, LIE, drawStamp, fx, put, pose, wag, rot2, lerp, ease, clamp01, hash, puff } = K;
  const { sin, cos, abs, max, min, round, floor, PI } = Math;
  const GY = GROUND - 1; // baris telapak

  // ---------------------------------------------------------------------------
  // Tambahan stempel & efek bersama
  // ---------------------------------------------------------------------------

  Object.assign(FACE, { Q: '#8CCB5E', q: '#5E9A3A', A: '#F2B640', a: '#B97E1C', R: '#FF3B3B', V: '#FFFFFF' });
  Object.assign(EYES, {
    // Mata kucing: iris hijau, pupil tegak.
    cat: [['.eeee.', 'eHHqqe', 'eHHeQe', 'eQQeQe', 'eQQeHe', 'eqQQqe', '.eeee.'], 3, 3],
    // Mata kucing waktu kejar laser: pupil membesar penuh.
    catWild: [['.eeee.', 'eHHeee', 'eHHeee', 'eeeeee', 'eeeeHe', 'qeeeeq', '.eeee.'], 3, 3],
    // Mata capybara: kecil, setengah tertutup, selalu santai.
    capy: [['eeeee', 'eHeee', 'eeeee', '.eee.'], 2, 1],
    // Mata dino: besar dengan iris kuning.
    dino: [['.eeee.', 'eHHAae', 'eHHeAe', 'eAAeAe', 'eAAeHe', 'eaAAae', '.eeee.'], 3, 3],
    tiny: [['ee', 'ee'], 1, 1],
  });
  Object.assign(FX, {
    question: { map: ['.qqq.', 'q...q', '...q.', '..q..', '.....', '..q..'], pal: { q: '#5A8CFF' }, line: '#10205A' },
    steam: { map: ['.w.', 'w..', '.w.', '..w', '.w.'], pal: { w: '#FFFFFF' }, line: null },
    dash: { map: ['ddddd.', '..dddd', '......', '.dddd.'], pal: { d: '#FFFFFF' }, line: '#8A94A6' },
    laser: { map: ['.r.', 'rRr', '.r.'], pal: { r: '#FF3B3B', R: '#FFE0E0' }, line: null },
    crack: { map: ['w..w..w', '.w.w.w.', '..www..', 'www.www', '..www..', '.w.w.w.', 'w..w..w'], pal: { w: '#DFF4FF' }, line: '#3E7CA6' },
    drop: { map: ['.b.', 'bbb', '.b.'], pal: { b: '#7CC8EA' }, line: '#2E5E8A' },
    birdR: { map: ['..bb.', '.bbbo', 'bbbb.', '.ww..'], pal: { b: '#6FA8DC', o: '#F2B640', w: '#3A2A20' }, line: '#1E3A5A' },
    birdY: { map: ['..yy.', '.yyyo', 'yyyy.', '.ww..'], pal: { y: '#FFD84A', o: '#F28A30', w: '#3A2A20' }, line: '#7A5A10' },
    wing: { map: ['b...b', '.b.b.', '..b..'], pal: { b: '#3A4A5A' }, line: null },
    tinyNote: { map: ['.n', 'nn'], pal: { n: '#FF6FB0' }, line: null },
    smoke: { map: ['.ss.', 'ssss', '.ss.'], pal: { s: '#B8B4BE' }, line: '#6E6878' },
    flame: { map: ['..f..', '.fYf.', 'fYYYf', 'fYwYf', '.fff.'], pal: { f: '#FF7A2E', Y: '#FFD84A', w: '#FFFBD0' }, line: '#8A2A10' },
    swirl: { map: ['.ss.', 's..s', 's.s.', '.s..'], pal: { s: '#9A9AA8' }, line: null },
  });

  // Ramp: [sorot, terang, dasar, bayangan, bayangan gelap]
  const R = (ramp, line, inner) => ({ ramp, line, inner });

  // ---------------------------------------------------------------------------
  // KUCING
  // ---------------------------------------------------------------------------

  const CAT_VARIANTS = {
    oren: {
      name: 'Oyen', desc: 'Kucing oren belang',
      fur: R(['#FFE1A6', '#FFC575', '#F49E4A', '#D27634', '#9E5124'], '#4A2214'),
      stripe: R(['#F2A35C', '#E58B43', '#C86C2C', '#A2501E', '#753613'], '#4A2214'),
      mask: null, whisker: '#7A4A30',
    },
    tuxedo: {
      name: 'Tuxi', desc: 'Kucing hitam-putih (tuxedo)',
      fur: R(['#6E6878', '#4A4554', '#34303C', '#25222C', '#18161D'], '#0F0D12'),
      stripe: null, mask: 'white', whisker: '#F4F0F8',
    },
  };
  const CAT_EXTRA = {
    pinknose: R(['#FFD2DA', '#FFA8B8', '#F2849A', '#CC6078', '#9E4458'], '#5A1E2C'),
    glass: R(['#FFFFFF', '#E8F8FF', '#C8E8F6', '#9CCCE4', '#78AACA'], '#3E6A8A'),
    water: R(['#D2F2FF', '#9EDCF8', '#6EC0EA', '#4C9CD0', '#3478AE'], '#1E4E7A'),
    cardboard: R(['#F2D3A0', '#E2B880', '#C99A60', '#A67948', '#7C5632'], '#4A3018'),
    bread: R(['#FFE6B0', '#F7CC84', '#E8AA58', '#C9833A', '#985A24'], '#5A3010'),
    crumb: R(['#FFF4DA', '#FFEBC4', '#F6DBA8', '#E2BE84', '#C49A60'], '#8A6030'),
  };
  function catMats(v) {
    const V = CAT_VARIANTS[v] || CAT_VARIANTS.oren;
    return Object.assign({}, BASE_MATS, CAT_EXTRA, {
      fur: V.fur, cheek: V.fur, stripe: V.stripe || V.fur,
      mask: V.mask ? BASE_MATS[V.mask] : V.fur,
      sock: BASE_MATS.white,
    });
  }

  const catShape = {
    label: 'Kucing', desc: 'Kucing bulat imut',
    mats: catMats,
    body: { rx: 13, ry: 9.5, pw: 2.1, dx: 3 }, chest: { c: [10, -0.5], rx: 4.6, ry: 6.5 },
    head: { at: [12, -14], rx: 15.5, ry: 12.5, pw: 2.0 },
    earF: [[-15, -2], [-5, -11], [-12.5, -17.5], [-14.2, -16.8]],
    earN: [[3, -11], [14.5, -3], [14.2, -16.8], [12.5, -17.5]],
    muzzle: { c: [2.5, 6.3], rx: 5.2, ry: 3.4, mat: 'white' }, nose: { c: [2.5, 4], rx: 1.7, ry: 1.1, mat: 'pinknose' },
    eyes: [[-4, 0], [9, 0]], eyeOpen: 'cat', mouthAt: [2.5, 4.8], blushAt: [[-9, 5], [14, 5]], blush: true,
    hips: { fn: [8, 5], ff: [10.5, 3.5], bn: [-7.5, 5], bf: [-5, 3.5] }, leg: { rx: 3.2, paw: [3.6, 2.3] },
    thigh: { c: [-8, 2.5], r: [5.4, 5.4] },
    legMat: () => (u, v) => (v > 0.55 ? 'sock' : 'fur'),
    pawMat: 'sock',
    bodyMat: (u, v) => {
      if (v > 0.45 - 1.1 * max(0, u - 0.35) + 0.07 * sin(u * 23)) return 'white';
      if (v < 0.15 && sin(u * 15 + 1) > 0.45) return 'stripe';
      return 'fur';
    },
    thighMat: (u, v) => (v > 0.55 ? 'white' : sin(v * 12 + u * 4) > 0.6 ? 'stripe' : 'fur'),
    headMat: (u, v) => {
      const fu = u - 0.18;
      if (v > 0.3 && abs(fu) < 0.45 - (v - 0.3) * 0.2) return 'mask';
      // tanda "M" di dahi
      if (v < -0.42 && v > -0.95 && (abs(fu) < 0.045 || abs(fu - 0.17) < 0.04 || abs(fu + 0.17) < 0.04)) return 'stripe';
      if (abs(u + 0.82) < 0.08 && abs(v - 0.05) < 0.28) return 'stripe';
      return 'fur';
    },
    tailPrims: (h) => {
      // Ekor panjang melengkung ke atas seperti tanda tanya.
      const { E, bw, o } = h;
      const base = bw(-12, -2.5);
      const out = [];
      let p = base.slice();
      const sit = o.mode === 'sit', lie = o.mode === 'lie';
      let ang = (sit ? PI * 0.95 : lie ? PI * 1.2 : -PI * 0.62) + o.tilt - (o.tail - 0.7) * 0.7;
      const curl = sit ? -1.6 : lie ? 2.8 : 1.25;
      const n = 8;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const r = lerp(2.7, 2.1, t);
        const tip = i >= n - 2;
        out.push(E(p, r, r, 0, tip ? 'tailTip' : (i % 3 === 1 ? 'stripe' : 'fur')));
        ang += curl / n;
        p = [p[0] + cos(ang) * 2.3, p[1] + sin(ang) * 2.3];
        if (p[1] > GY - 1) p[1] = GY - 1;
      }
      return out;
    },
    decor: (T, h) => {
      const col = (CAT_VARIANTS[h.variant] || CAT_VARIANTS.oren).whisker;
      const L = h.P(h.hw(-12.5, 4.5)), Rr = h.P(h.hw(16, 4.5));
      for (const [dx, dy] of [[0, 0], [-1, 0], [-2, -1], [0, 2], [-1, 2], [-2, 3]]) put(T, round(L[0]) + dx, round(L[1]) + dy, col);
      for (const [dx, dy] of [[0, 0], [1, 0], [2, -1], [0, 2], [1, 2], [2, 3]]) put(T, round(Rr[0]) + dx, round(Rr[1]) + dy, col);
    },
  };
  // ujung ekor: tuxedo putih, oren ikut belang
  const catMatsWithTip = (v) => { const m = catMats(v); m.tailTip = v === 'tuxedo' ? BASE_MATS.white : m.stripe; return m; };
  catShape.mats = catMatsWithTip;

  // --- animasi aneh kucing -----------------------------------------------------

  const CAT_ANIMS = {
    gelas: {
      label: 'Jatuhin gelas', note: 'Liatin kamu... lalu dorong gelas pelan-pelan sampai jatuh', weird: true,
      frames: 44, fps: 8, w: 104, h: 64, ox: 0, oy: 0,
      frame: (f) => {
        const ops = [];
        // meja kecil di kanan
        ops.push({ layer: { group: 'table', prims: [
          { kind: 'ell', cx: 79, cy: 45, rx: 13, ry: 1.8, a: 0, mat: 'wood', pw: 8 },
          { kind: 'ell', cx: 70, cy: 52.5, rx: 1.3, ry: 6.5, a: 0, mat: 'wood', pw: 8, dark: 1 },
          { kind: 'ell', cx: 88, cy: 52.5, rx: 1.3, ry: 6.5, a: 0, mat: 'wood', pw: 8, dark: 1 },
        ] } });
        // posisi gelas
        const push = clamp01((f - 14) / 16);
        let gx = lerp(72, 91, ease(push)), gy = 39.5, ga = 0;
        if (f >= 30) {
          const t = (f - 30) / 4;
          gx = 91 + t * 4; gy = 39.5 + t * t * 15; ga = t * 1.8;
        }
        const broken = f >= 34;
        if (!broken) {
          ops.push({ layer: { group: 'glass', prims: [
            { kind: 'ell', cx: gx, cy: gy, rx: 3.2, ry: 5, a: ga, mat: 'glass', pw: 5 },
            { kind: 'ell', cx: gx + sin(ga) * -1.5, cy: gy + cos(ga) * 2, rx: 2.4, ry: 2.6, a: ga, mat: 'water', pw: 5, clip: true },
          ] } });
        } else {
          const k = f - 34;
          ops.push({ layer: { group: 'shards', prims: [
            { kind: 'ell', cx: 93, cy: GY - 0.5, rx: 5 + min(k, 4), ry: 1.2, a: 0, mat: 'water', tone: 2 },
            { kind: 'poly', pts: [[88, GY], [90, GY - 3], [91, GY]], mat: 'glass' },
            { kind: 'poly', pts: [[96, GY], [97, GY - 4], [99, GY]], mat: 'glass' },
            { kind: 'poly', pts: [[92, GY], [93.5, GY - 2], [95, GY]], mat: 'glass' },
          ] } });
          if (k < 3) ops.push({ fx: 'crack', x: 94, y: GY - 6 });
          if (k < 5) { ops.push({ fx: 'drop', x: 88 - k, y: GY - 5 - k }); ops.push({ fx: 'drop', x: min(100, 99 + k), y: GY - 4 - k }); }
        }
        const pushing = f >= 12 && f < 31;
        const smug = f >= 35;
        const lookYou = (f >= 7 && f < 12) || (f >= 20 && f < 24) || smug;
        const o = Object.assign({}, SIT, {
          tail: wag(f, TAU / 8, 0.25, 0.6),
          eyes: smug ? 'half' : f === 9 ? 'blink' : 'open',
          look: lookYou ? [0, 0] : [1, 0],
          ht: lookYou ? -0.08 : 0.05,
          mouth: smug ? 'smile' : 'flat', blush: smug,
          legs: pushing ? Object.assign({}, SIT.legs, { fn: { a: -1.25, len: 8 } }) : SIT.legs,
          layers: pushing ? {
            top: (h) => [{ group: 'paws', prims: [h.E([min(gx - 4.5, 87), 39.5 + (f % 4 < 2 ? 0 : 0.5)], 2.6, 2.2, 0, 'sock')] }],
          } : {},
          fx: smug ? (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sparkle', q[0] - 16, q[1] - 12 + (f % 2)); } : null,
        });
        ops.unshift({ corgi: pose(o) });
        return ops;
      },
    },
    laser: {
      label: 'Ngejar laser', note: 'Pupil membesar, goyang bokong, terkam... titiknya pindah ke kepala sendiri', weird: true,
      frames: 52, fps: 10, w: 104, h: 80, ox: 8, oy: 16,
      frame: (f) => {
        const ops = [];
        const ox = 8, oy = 16;
        let dot = null;
        if (f < 16) dot = [ox + 72 + round(sin(f * 0.9) * 4), oy + GY - 1];
        let o;
        if (f < 8) {
          o = { by: 2, hy: 3, tilt: -0.06, eyes: 'catWild', mouth: 'flat', tail: 0.2 + 0.25 * sin(f * 1.4), earL: -0.15, earR: 0.15 };
        } else if (f < 16) {
          const w = f % 2 ? 1.5 : -1.5;
          o = { by: 3, hy: 4, tilt: -0.14, bx: w * 0.3, eyes: 'catWild', mouth: 'flat', tail: 0.3 + 0.3 * sin(f * 2), sqx: 1 + (f % 2) * 0.03 };
        } else if (f < 24) {
          const t = (f - 16) / 7;
          o = {
            gx: round(lerp(0, 18, t)), gy: -round(sin(t * PI) * 14), tilt: lerp(-0.35, 0.3, t), eyes: 'catWild', mouth: 'open', tail: 0.9,
            earL: -0.3, earR: 0.3,
            legs: { fn: { a: -0.9, len: 8 }, ff: { a: -0.8, len: 8 }, bn: { a: 0.9, len: 8 }, bf: { a: 0.8, len: 8 } },
          };
          if (f < 20) dot = [ox + 72, oy + GY - 1];
        } else if (f < 30) {
          o = { gx: 18, by: f < 26 ? 2 : 0, sqx: f < 26 ? 1.05 : 1, sqy: f < 26 ? 0.94 : 1, ht: 0.35, hy: 4, eyes: 'open', look: [0, 1], mouth: 'flat', tail: 0.5,
            fx: (T, h) => { if (f >= 26) { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'question', q[0] + 3, q[1] - 20); } } };
        } else if (f < 42) {
          const k = f - 30;
          o = {
            gx: 18, gy: k % 6 < 3 ? -round([0, 3, 5][k % 3]) : 0, ht: -0.25 + 0.15 * sin(k * 1.3), eyes: 'catWild', look: [0, -1], mouth: 'o', brows: 'up', tail: 1.1,
            legs: k % 6 < 3 ? { fn: { a: -2.2, len: 9 }, ff: { a: -2.0, len: 9 } } : null,
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'laser', q[0] + 2 + round(sin(k) * 3), q[1] - 14); },
          };
        } else {
          const t = (f - 42) / 9;
          o = { gx: round(lerp(18, 0, t)), gy: -round(abs(sin(t * PI * 2)) * 3), eyes: 'half', mouth: 'flat', tail: 0.4 };
        }
        ops.push({ corgi: pose(o) });
        if (dot) ops.push({ fx: 'laser', x: dot[0], y: dot[1] });
        return ops;
      },
    },
    kardus: {
      label: 'Masuk kardus', note: 'Ada kardus? Langsung loncat masuk, ngintip dari dalam', weird: true,
      frames: 48, fps: 8, w: 72, h: 84, ox: 4, oy: 20,
      frame: (f) => {
        const ops = [];
        const ox = 4, oy = 20;
        const boxIn = f >= 4 && f < 44;
        // Kardus jatuh dari atas lalu mendarat (dulu meluncur masuk dari luar kanvas, kelihatan kepotong).
        const drop = f < 10 ? clamp01((f - 4) / 4) : 1;
        const bx = ox + 31 + (f >= 14 && f < 18 ? (f % 2 ? 1 : -1) : 0) + (f >= 30 && f < 34 ? (f % 2 ? 1 : -1) : 0);
        const top = oy + 43 - round((1 - drop * drop) * 30);
        let o, inBox = false;
        if (f < 10) {
          o = { eyes: f >= 5 ? 'catWild' : 'open', look: [1, 0], mouth: f >= 5 ? 'o' : 'smile', tail: 0.9, by: f >= 7 ? 2 : 0, hy: f >= 7 ? 2 : 0,
            fx: f >= 5 && f < 9 ? (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'bang', q[0] + 2, q[1] - 21); } : null };
        } else if (f < 14) {
          const t = (f - 10) / 3;
          o = { gy: round(lerp(-16, 6, t) - sin(t * PI) * 6), eyes: 'sq', mouth: 'open', tail: 1.2,
            legs: { fn: { a: -0.5, len: 6 }, ff: { a: -0.4, len: 6 }, bn: { a: 0.5, len: 6 }, bf: { a: 0.4, len: 6 } } };
          inBox = f >= 12;
        } else if (f < 38) {
          const k = f - 14;
          const peek = k < 8 ? 13 : k < 20 ? 10 : 6;
          o = { gy: peek, eyes: k === 11 || k === 17 ? 'blink' : 'cat', look: k >= 8 && k < 14 ? [-1, 0] : [0, 0], mouth: k >= 20 ? 'smile' : null,
            earL: k % 8 === 3 ? -0.25 : 0, earR: k % 8 === 3 ? 0.25 : 0, blush: k >= 20,
            fx: k >= 20 ? (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'heart', q[0] + 1, q[1] - 21 - (k % 4)); } : null };
          inBox = true;
        } else if (f < 44) {
          const t = (f - 38) / 5;
          o = { gy: round(lerp(6, 0, t) - sin(t * PI) * 12), eyes: 'happy', mouth: 'open', tail: 1.0,
            legs: { fn: { a: -0.5, len: 6 }, ff: { a: -0.4, len: 6 }, bn: { a: 0.5, len: 6 }, bf: { a: 0.4, len: 6 } } };
          inBox = f < 40;
        } else {
          o = { eyes: 'happy', mouth: 'smile', tail: wag(f, TAU / 4) };
        }
        const cat = { corgi: pose(o) };
        const box = boxIn ? { layer: { group: 'box', prims: [
          { kind: 'ell', cx: bx, cy: top + 8.5, rx: 22, ry: 8.5, a: 0, mat: 'cardboard', pw: 8 },
          { kind: 'ell', cx: bx, cy: top + 1.5, rx: 20, ry: 0.8, a: 0, mat: 'cardboard', pw: 8, tone: 4, clip: true },
          { kind: 'poly', pts: [[bx - 22, top], [bx - 13, top], [bx - 17, top - 6], [bx - 27, top - 5]], mat: 'cardboard', dark: 1 },
          { kind: 'poly', pts: [[bx + 13, top], [bx + 22, top], [bx + 27, top - 5], [bx + 17, top - 6]], mat: 'cardboard', dark: 1 },
          { kind: 'ell', cx: bx, cy: top + 9, rx: 5, ry: 1.2, a: 0, mat: 'cardboard', tone: 3, clip: true },
        ] } } : null;
        if (inBox) { ops.push(cat); ops.push(box); } else { if (box) ops.push(box); ops.push(cat); }
        // Kucing di dalam kardus: hapus bagian badan yang tembus di bawah dasar kardus.
        if (inBox) ops.push({ paint: (T) => { for (let y = oy + GY + 1; y < T.h; y++) for (let x = 0; x < T.w; x++) T.color[y * T.w + x] = null; } });
        if (f === 8 || f === 9) ops.push({ layer: { group: 'dust', prims: puff(ox + 31, oy + 58, 7 - (f - 8) * 2, 'dust', f, 4) } });
        if (f >= 14 && f < 18) ops.push({ layer: { group: 'dust', prims: puff(ox + 31, oy + 44, 6, 'dust', f, 4) } });
        if (f === 44 || f === 45) ops.push({ layer: { group: 'poof', prims: puff(ox + 31, oy + 52, 10 - (f - 44) * 3, 'dust', 9, 5) } });
        return ops;
      },
    },
    roti: {
      label: 'Jadi roti', note: 'Duduk melipat kaki ("cat loaf")... lalu beneran berubah jadi roti', weird: true,
      frames: 44, fps: 8, w: 64, h: 64,
      frame: (f) => {
        const ops = [];
        const loafPose = Object.assign({}, LIE, {
          gx: -6, bx: -1, by: 5, bodyRy: 9, hx: 6, hy: 6, ht: 0, tail: -0.1, pawsFront: false,   // gx: muka sempat kepotong tepi kanan eyes: f < 8 ? 'cat' : 'closed', mouth: 'smile', blush: f >= 8,
          legs: { fn: { a: 0, len: 2 }, ff: { a: 0, len: 2 }, bn: { a: 0, len: 2 }, bf: { a: 0, len: 2 } },
        });
        const breadT = f >= 16 && f < 36;
        if (!breadT) {
          ops.push({ corgi: pose(f < 4 ? Object.assign({}, SIT, { eyes: 'cat', tail: 0.6 }) : loafPose) });
        } else {
          // roti tawar beneran, masih punya telinga & wajah kucing
          const cx = 32, by = GY;
          ops.push({ layer: { group: 'ears', prims: [
            { kind: 'poly', pts: [[cx - 14, by - 21], [cx - 7, by - 23.5], [cx - 13, by - 30]], mat: 'bread', dark: 1 },
            { kind: 'poly', pts: [[cx + 7, by - 23.5], [cx + 14, by - 21], [cx + 13, by - 30]], mat: 'bread', dark: 1 },
          ] } });
          ops.push({ layer: { group: 'loaf', prims: [
            { kind: 'ell', cx, cy: by - 10, rx: 19, ry: 10, a: 0, mat: 'crumb', pw: 3.2 },
            { kind: 'ell', cx, cy: by - 17, rx: 17, ry: 7.5, a: 0, mat: 'bread', pw: 2.2 },
          ] } });
          ops.push({ paint: (T) => {
            const P = { e: '#2A1510', p: '#FF8FA8', H: '#FFFFFF' };
            const blink = f % 10 === 7;
            drawStamp(T, blink ? ['eeeee'] : ['.eee.', 'eHeee', 'eeeee', '.eee.'], P, cx - 10, by - 14, null);
            drawStamp(T, blink ? ['eeeee'] : ['.eee.', 'eHeee', 'eeeee', '.eee.'], P, cx + 5, by - 14, null);
            drawStamp(T, ['...e...', 'e..e..e', '.ee.ee.'], P, cx - 3, by - 10, null);
            drawStamp(T, ['ppp'], P, cx - 15, by - 9, null);
            drawStamp(T, ['ppp'], P, cx + 12, by - 9, null);
          } });
          const k = f - 16;
          ops.push({ fx: 'steam', x: cx - 6, y: by - 33 - (k % 5) });
          ops.push({ fx: 'steam', x: cx + 6, y: by - 35 - ((k + 2) % 5) });
          if (k >= 6 && k < 14) ops.push({ fx: 'sparkleS', x: cx + 18, y: by - 22 + (k % 2) });
        }
        if (f >= 14 && f < 18 || f >= 34 && f < 38) ops.push({ layer: { group: 'poof', prims: puff(32, GY - 12, 14 - (f % 4) * 2, 'dust', f, 7) } });
        return ops;
      },
    },
    zoomies: {
      label: 'Zoomies jam 3 pagi', note: 'Tiba-tiba kesurupan: lari bolak-balik secepat kilat', weird: true,
      frames: 40, fps: 14, w: 128, h: 72, ox: 32, oy: 8,
      frame: (f) => {
        const ops = [];
        const ox = 32, oy = 8;
        let o, mirror = false, gx = 0;
        if (f < 6) {
          o = { eyes: 'catWild', mouth: 'flat', tail: 1.3, by: f % 2, earL: -0.3, earR: 0.3, brows: 'angry' };
        } else if (f < 34) {
          const k = f - 6;
          const leg = k < 14 ? k : k - 14;
          const t = leg / 13;
          mirror = k >= 14;
          gx = round(sin(t * PI) * 30);
          const ph = (k / 3) * TAU;
          const fr = { a: 0.8 * sin(ph) - 0.15, plant: true, lift: 2 + 2 * max(0, cos(ph)) };
          const bk = { a: -0.8 * sin(ph + 1.2) + 0.15, plant: true, lift: 2 + 2 * max(0, cos(ph + 1.2)) };
          o = { gx, by: -round(2 * abs(sin(ph))), tilt: 0.1, eyes: 'catWild', mouth: 'open', tail: 1.4, earL: -0.45, earR: -0.45,
            legs: { fn: fr, ff: Object.assign({}, fr, { a: fr.a + 0.3 }), bn: bk, bf: Object.assign({}, bk, { a: bk.a - 0.3 }) } };
          const back = mirror ? 1 : -1;
          const base = mirror ? ox + 64 - 32 - gx : ox + 32 + gx;
          ops.push({ fx: 'dash', x: base + back * 34, y: oy + 34 + (k % 2) });
          ops.push({ fx: 'dash', x: base + back * 40, y: oy + 46 - (k % 2) });
          if (k % 3 === 0) ops.push({ layer: { group: 'dust', prims: puff(base + back * 26, oy + GY - 3, 4, 'dust', k, 3) } });
        } else {
          o = { eyes: 'half', mouth: 'smile', tail: 0.7, by: 1, fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sweat', q[0] + 15, q[1] - 6); } };
        }
        ops.unshift({ corgi: pose(o), mirror });
        if (f < 6) ops.push({ fx: 'bang', x: ox + 44, y: oy + 6 });
        return ops;
      },
    },
  };

  C.registerSpecies({
    id: 'kucing', label: 'Kucing', shape: 'kucing', shapeDef: catShape,
    variants: CAT_VARIANTS, basic: C.BASIC, weird: Object.keys(CAT_ANIMS), anims: CAT_ANIMS,
    say: { gelas: 'Oops. On purpose.', laser: 'RED DOT!!', kardus: 'If I fits, I sits', roti: 'I am bread now', zoomies: 'NYOOOOOM' },
  });

  // ---------------------------------------------------------------------------
  // CAPYBARA
  // ---------------------------------------------------------------------------

  const CAPY_VARIANTS = {
    coklat: {
      name: 'Kapi', desc: 'Capybara coklat, selalu bawa jeruk di kepala', yuzu: true,
      fur: R(['#E2BC8C', '#CCA06C', '#AE8150', '#8A6038', '#634226'], '#3A2416'),
      snout: R(['#F0DAB8', '#DEC29C', '#C4A47E', '#A2825E', '#7A5E42'], '#3A2416'),
    },
    gelap: {
      name: 'Bara', desc: 'Capybara coklat tua',
      fur: R(['#BC9270', '#9E7656', '#805C40', '#62452F', '#463120'], '#2A1A10'),
      snout: R(['#D2B092', '#BA9476', '#9E785C', '#7C5C44', '#584030'], '#2A1A10'),
    },
  };
  const CAPY_EXTRA = {
    paw: R(['#7A5A44', '#5E4433', '#4A3426', '#36261B', '#251912'], '#1A100A'),
    earIn: R(['#C08A78', '#A47060', '#86584A', '#684238', '#4A2E26'], '#2E1A14'),
    yuzu: R(['#FFE08A', '#FFC24A', '#F59E2A', '#D27A1C', '#A05414'], '#5A2A08'),
    leaf: R(['#B8E68A', '#8CCB5E', '#62A63E', '#46822C', '#2E5E1E'], '#1E3A12'),
    water: CAT_EXTRA.water, wood: BASE_MATS.wood,
    croc: R(['#B6D67E', '#8FBA58', '#6C9A3E', '#4E7A2C', '#36561E'], '#1C3010'),
    crocBelly: R(['#F4F0C0', '#E6E0A0', '#CEC480', '#ACA060', '#847A44'], '#4A4420'),
    stone: R(['#E4E2EA', '#C8C6D2', '#A8A6B6', '#8A8898', '#6A6878'], '#3A3848'),
  };
  function capyMats(v) {
    const V = CAPY_VARIANTS[v] || CAPY_VARIANTS.coklat;
    return Object.assign({}, BASE_MATS, CAPY_EXTRA, { fur: V.fur, cheek: V.fur, snout: V.snout, white: V.fur });
  }
  const yuzuPrims = (E, c, r) => [
    E(c, r, r * 0.9, 0, 'yuzu'),
    E([c[0] + r * 0.35, c[1] - r * 0.95], r * 0.55, r * 0.28, -0.5, 'leaf'),
  ];

  const capyShape = {
    label: 'Capybara', desc: 'Capybara bulat santai',
    hangGap: 11,   // jeruk di kepala: kepala diturunkan sedikit saat gelantungan supaya lengannya kelihatan
    mats: capyMats,
    body: { rx: 15.5, ry: 10.5, pw: 2.5, dx: 1 }, chest: null,
    head: { at: [14, -10.5], rx: 12, ry: 10.5, pw: 2.6 },
    muzzle: { c: [6.5, 3.5], rx: 8, ry: 6, mat: 'snout', extra: { pw: 2.4 } }, nose: null, mouthSwap: { pant: 'smile', open: 'o' },
    eyes: [[-4.5, -4], [7.5, -4.5]], eyeOpen: 'capy', mouthAt: [6.5, 6.5], blushAt: [[-9, 2], [13, 2]], blush: true,
    hips: { fn: [9, 6], ff: [11.5, 4.5], bn: [-8.5, 6], bf: [-6, 4.5] }, leg: { rx: 3.8, paw: [4, 2.2] },
    thigh: { c: [-9, 3], r: [6.2, 6.2] },
    legMat: () => 'fur', pawMat: 'paw',
    bodyMat: () => 'fur', thighMat: () => 'fur',
    headMat: () => 'fur',
    tailPrims: () => null,
    earsPrims: (h) => {
      const { E, hw, o } = h;
      return [
        E(hw(-9.5, -9.5 + o.earL * 3), 2.8, 2.4, -0.3, 'fur', { dark: 1 }), E(hw(-9.3, -9.3 + o.earL * 3), 1.3, 1.1, 0, 'earIn', { dark: 1, clip: true }),
        E(hw(3.5, -11 + o.earR * 3), 2.8, 2.4, 0.3, 'fur'), E(hw(3.7, -10.8 + o.earR * 3), 1.3, 1.1, 0, 'earIn', { clip: true }),
      ];
    },
    decor: (T, h) => {
      // lubang hidung di atas moncong
      const n1 = h.P(h.hw(3.5, 1)), n2 = h.P(h.hw(9, 1));
      for (const n of [n1, n2]) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(T, round(n[0]) + dx, round(n[1]) + dy, dy ? '#4A2E1E' : '#2A1810');
      if ((CAPY_VARIANTS[h.variant] || {}).yuzu && !h.o.noYuzu) {
        K.drawLayer(T, { group: 'yuzu', prims: yuzuPrims(h.E, h.hw(-1, -13.5), 3.4) }, capyMats(h.variant));
      }
    },
  };

  const CAPY_ANIMS = {
    onsen: {
      label: 'Berendam di onsen', note: 'Ember air panas muncul, nyemplung, merem keenakan pakai jeruk di kepala', weird: true,
      frames: 48, fps: 6, w: 80, h: 64, ox: 8, oy: 0,
      frame: (f) => {
        const ops = [];
        const cx = 8 + 33;
        const tub = f >= 2 && f < 45;
        let o;
        let inside = false;
        if (f < 4) o = { eyes: 'capy', mouth: 'flat' };
        else if (f < 8) {
          const t = (f - 4) / 3;
          o = { gy: round(lerp(-12, 3, t) - sin(t * PI) * 6), eyes: 'closed', mouth: 'smile', legs: { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.4, len: 6 }, bf: { a: 0.3, len: 6 } } };
          inside = f >= 6;
        } else if (f < 40) {
          const k = f - 8;
          o = { gy: 3 + (k % 6 < 3 ? 0 : 1), legs: { fn: { a: 0.3, len: 3 }, ff: { a: 0.3, len: 3 }, bn: { a: -0.3, len: 3 }, bf: { a: -0.3, len: 3 } }, eyes: k % 14 === 9 ? 'half' : 'closed', mouth: 'smile', blush: true, ht: 0.06 * sin(k * 0.4) };
          inside = true;
        } else if (f < 44) {
          const t = (f - 40) / 3;
          o = { gy: round(lerp(3, 0, t) - sin(t * PI) * 10), eyes: 'happy', mouth: 'smile', blush: true, legs: { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.4, len: 6 }, bf: { a: 0.3, len: 6 } } };
          inside = f < 42;
        } else o = { eyes: 'capy', mouth: 'smile', blush: true };
        if (tub) ops.push({ layer: { group: 'tubBack', prims: [{ kind: 'ell', cx, cy: 41, rx: 25, ry: 4, a: 0, mat: 'wood', dark: 1 }] } });
        o.layers = { top: inside ? (h) => {
          // jeruk tambahan buat Bara (Kapi sudah punya sendiri)
          return (CAPY_VARIANTS[h.variant] || {}).yuzu ? [] : [{ group: 'yuzu2', prims: yuzuPrims(h.E, h.hw(-1, -13.5), 3.4) }];
        } : null };
        ops.push({ corgi: pose(o) });
        if (tub) {
          ops.push({ layer: { group: 'water', prims: [{ kind: 'ell', cx, cy: 43, rx: 23, ry: 2.6, a: 0, mat: 'water', tone: 1 }] } });
          ops.push({ layer: { group: 'tub', prims: [
            { kind: 'poly', pts: [[cx - 25, 44], [cx + 25, 44], [cx + 22, GY + 0.5], [cx - 22, GY + 0.5]], mat: 'wood' },
            { kind: 'ell', cx, cy: 49, rx: 25, ry: 0.7, a: 0, mat: 'wood', tone: 4, clip: true },
            { kind: 'ell', cx, cy: 54.5, rx: 25, ry: 0.7, a: 0, mat: 'wood', tone: 4, clip: true },
          ] } });
          // jeruk mengapung
          const k = f - 8;
          if (inside && f >= 8) ops.push({ layer: { group: 'float', prims: yuzuPrims((c, rx, ry, a, mat) => ({ kind: 'ell', cx: c[0], cy: c[1], rx, ry, a, mat }), [cx + 15 + round(sin(k * 0.3) * 2), 42 + (k % 4 < 2 ? 0 : 1)], 2.8) } });
          if (f >= 8 && f < 40) {
            ops.push({ fx: 'steam', x: cx - 18, y: 30 - (k % 5) });
            ops.push({ fx: 'steam', x: cx + 22, y: 28 - ((k + 2) % 5) });
            if (k % 10 < 5) ops.push({ fx: 'tinyNote', x: cx + 14, y: 14 - (k % 5) });
          }
        }
        if (f < 3 || f >= 44 && f < 47) ops.push({ layer: { group: 'poof', prims: puff(cx, 50, 12, 'dust', f, 7) } });
        return ops;
      },
    },
    burung: {
      label: 'Meditasi dikerubuti burung', note: 'Diam total. Burung satu per satu hinggap... lalu kabur bareng', weird: true,
      frames: 48, fps: 6, w: 96, h: 80, ox: 8, oy: 16,
      frame: (f) => {
        const ops = [];
        const birds = [
          { at: 'head', dx: -5, land: 6, fx: 'birdR' },
          { at: 'back', dx: 0, land: 14, fx: 'birdY' },
          { at: 'head', dx: 3, land: 22, fx: 'birdY' },
          { at: 'back', dx: -8, land: 30, fx: 'birdR' },
        ];
        const leave = 40;
        const o = Object.assign({}, SIT, {
          eyes: f >= leave + 2 ? 'capy' : 'closed', eyesR: f >= 36 && f < leave ? 'tiny' : null, mouth: 'flat', tail: null,
          fx: (T, h) => {
            const head = h.X.pt(h.Hc[0], h.Hc[1] - h.SH.head.ry);
            const back = h.X.pt(...h.bw(-3, -9.5));
            birds.forEach((b, i) => {
              const base = b.at === 'head' ? head : back;
              const tx = round(base[0] + b.dx), ty = round(base[1] - 3);
              if (f < b.land - 4) return;
              if (f < b.land) {
                const t = (b.land - f) / 4;
                fx(T, 'wing', tx + round(t * 22), ty - round(t * 18));
              } else if (f < leave + i % 2) {
                fx(T, b.fx, tx, ty - ((f + i) % 8 === 0 ? 1 : 0));
              } else {
                const t = (f - leave) / 6;
                fx(T, 'wing', tx + round((i % 2 ? 1 : -1) * t * 20), ty - round(t * 24 + i * 2));
              }
            });
            if (f >= 32 && f < leave) fx(T, 'sparkleS', head[0] + 16, head[1] + 6 + (f % 2));
          },
        });
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
    tumpuk: {
      label: 'Jeruk ditumpuk', note: 'Jeruk jatuh satu per satu ke kepala, numpuk tinggi, tetap santai', weird: true,
      frames: 50, fps: 7, w: 80, h: 112, ox: 8, oy: 48,
      frame: (f) => {
        const ops = [];
        const drops = [4, 10, 16, 22, 28];
        const fallAt = 38;
        const o = Object.assign({}, SIT, {
          eyes: f === 13 || f === 25 ? 'blink' : f >= fallAt + 6 ? 'happy' : 'capy', mouth: f >= fallAt + 6 ? 'smile' : 'flat', noYuzu: true,
          blush: f >= fallAt + 6,
          layers: {
            top: (h) => {
              const top = h.hw(-1, -h.SH.head.ry + 0.5);
              const prims = [];
              const wob = f >= 24 && f < fallAt ? sin(f * 0.9) * (f - 22) * 0.12 : 0;
              drops.forEach((d, i) => {
                if (f < d - 3) return;
                const restY = top[1] - 3 - i * 6.2;
                const restX = top[0] + wob * i;
                if (f < fallAt) {
                  const y = f < d ? restY - (d - f) * 12 : restY + (f === d ? 1 : 0);
                  prims.push(...yuzuPrims(h.E, [restX, y], 3.4));
                } else {
                  // menara roboh: jeruk berhamburan ke lantai
                  const t = clamp01((f - fallAt) / 6);
                  const dir = i % 2 ? 1 : -1;
                  const gx = restX + dir * (10 + i * 6) * t;
                  const gy = lerp(restY, GY - 3.4, t) - sin(t * PI) * 6;
                  prims.push(...yuzuPrims(h.E, [gx, gy], 3.4));
                }
              });
              return [{ group: 'yuzus', prims }];
            },
          },
          fx: (T, h) => {
            const q = h.X.pt(h.Hc[0], h.Hc[1]);
            if (f >= 28 && f < fallAt && f % 4 < 2) fx(T, 'sweat', q[0] + 15, q[1] - 4);
          },
        });
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
    buaya: {
      label: 'Nebeng buaya', note: 'Buaya lewat, capybara naik ke punggungnya, akur, lalu turun lagi', weird: true,
      frames: 56, fps: 8, w: 144, h: 72, ox: 40, oy: 8,
      frame: (f) => {
        const ops = [];
        const ox = 40, oy = 8;
        const capX = ox + 32;
        // posisi tengah buaya (bergerak dari kanan, berhenti di bawah capy, lalu pergi ke kiri)
        let cx;
        if (f < 14) cx = lerp(capX + 80, capX, ease(f / 13));
        else if (f < 42) cx = capX;
        else cx = lerp(capX, capX - 100, ease((f - 42) / 13));
        const walking = f < 14 || f >= 42;
        const step = walking ? (f % 4 < 2 ? 1 : -1) : 0;
        const crocY = oy + GY;
        const croc = [
          // ekor
          { kind: 'poly', pts: [[cx + 14, crocY - 9], [cx + 14, crocY - 2], [cx + 40, crocY - 2 - step]], mat: 'croc', dark: 1 },
          // kaki
          { kind: 'ell', cx: cx - 12 + step, cy: crocY - 2, rx: 2.6, ry: 2.4, a: 0, mat: 'croc', dark: 1 },
          { kind: 'ell', cx: cx + 9 - step, cy: crocY - 2, rx: 2.6, ry: 2.4, a: 0, mat: 'croc', dark: 1 },
          // badan & kepala
          { kind: 'ell', cx, cy: crocY - 6.5, rx: 17, ry: 5, a: 0, mat: (u, v) => (v > 0.45 ? 'crocBelly' : 'croc'), pw: 2.3 },
          { kind: 'ell', cx: cx - 22, cy: crocY - 5.5, rx: 9, ry: 3.6, a: 0, mat: (u, v) => (v > 0.5 ? 'crocBelly' : 'croc'), pw: 2.2 },
          { kind: 'ell', cx: cx - 17, cy: crocY - 9, rx: 3, ry: 2.4, a: 0, mat: 'croc' },
        ];
        // sisik punggung
        for (let i = 0; i < 6; i++) croc.push({ kind: 'ell', cx: cx - 10 + i * 5, cy: crocY - 11, rx: 1.4, ry: 1.2, a: 0, mat: 'croc', tone: 3 });
        ops.push({ layer: { group: 'croc', prims: croc } });
        ops.push({ paint: (T) => {
          const P = { e: '#1A1A10', w: '#FFFFFF' };
          drawStamp(T, ['ww', 'we'], P, round(cx - 18), crocY - 11, null);
          // senyum buaya + gigi
          drawStamp(T, ['e.e.e.e.e', '.e.e.e.e.'], { e: '#1C3010' }, round(cx - 30), crocY - 5, null);
          drawStamp(T, ['w...w'], P, round(cx - 28), crocY - 4, null);
        } });
        let o;
        const onBack = -10;
        if (f < 12) o = { eyes: f < 6 ? 'capy' : 'capy', look: [1, 0], mouth: 'flat' };
        else if (f < 16) {
          const t = (f - 12) / 3;
          o = { gy: round(lerp(0, onBack, t) - sin(t * PI) * 8), eyes: 'capy', mouth: 'flat', legs: { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.4, len: 6 }, bf: { a: 0.3, len: 6 } } };
        } else if (f < 38) {
          const k = f - 16;
          o = Object.assign({}, SIT, { gy: onBack, eyes: k % 12 === 7 ? 'blink' : 'capy', mouth: 'smile', blush: k > 8,
            fx: k > 8 ? (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'heartS', q[0] - 16, q[1] - 12 - (k % 4)); if (k % 8 < 4) fx(T, 'heartS', capX - 30, oy + GY - 20 - (k % 4)); } : null });
        } else if (f < 42) {
          const t = (f - 38) / 3;
          o = { gy: round(lerp(onBack, 0, t) - sin(t * PI) * 8), eyes: 'happy', mouth: 'smile', legs: { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.4, len: 6 }, bf: { a: 0.3, len: 6 } } };
        } else o = { eyes: 'capy', look: [-1, 0], mouth: 'smile', ht: -0.05 };
        // capy di atas buaya saat menumpang, kalau tidak buaya lewat di depan kaki capy? capy selalu digambar di atas.
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
  };

  C.registerSpecies({
    id: 'capybara', label: 'Capybara', shape: 'capybara', shapeDef: capyShape,
    variants: CAPY_VARIANTS, basic: C.BASIC, weird: Object.keys(CAPY_ANIMS), anims: CAPY_ANIMS,
    say: { onsen: 'Ahhh... so nice', burung: '...', tumpuk: "It's fine.", buaya: 'This is my friend' },
  });

  // ---------------------------------------------------------------------------
  // DINOSAURUS (T-rex kecil, berdiri dua kaki, tangan super pendek)
  // ---------------------------------------------------------------------------

  K.MOUTHS.roar = [['.eeeeeee.', 'eWeWeWeWe', 'eMMMMMMMe', 'eMMTTTMMe', 'eMTTTTTMe', '.eWeWeWe.', '..eeeee..'], 4];

  // Huruf kecil 3×4 untuk tulisan "eep!"
  const GLYPH = {
    e: ['.c.', 'ccc', 'c..', '.cc'], p: ['cc.', 'c.c', 'cc.', 'c..'], '!': ['c', 'c', '.', 'c'],
  };
  const textMap = (str) => [0, 1, 2, 3].map((r) => str.split('').map((ch) => GLYPH[ch][r]).join('.'));
  FX.eep = { map: textMap('eep!'), pal: { c: '#FF6FB0' }, line: '#6A1A44' };

  const DINO_VARIANTS = {
    hijau: {
      name: 'Rexi', desc: 'T-rex hijau, duri oranye',
      fur: R(['#D2F496', '#A6DC6A', '#7CBC4C', '#578F36', '#3A6626'], '#1E3A16'),
      belly: R(['#FFF8D8', '#FCEDB0', '#EED890', '#CFB46A', '#A68A48'], '#5A4A20'),
      spike: R(['#FFD4A4', '#FFAE6A', '#F2873E', '#CA632A', '#94441C'], '#5A220C'),
    },
    biru: {
      name: 'Bubu', desc: 'T-rex biru, duri kuning',
      fur: R(['#C6E8FF', '#94CEF6', '#66ACE2', '#4686C0', '#2E6098'], '#142A4A'),
      belly: R(['#FFFBEA', '#FBF0CC', '#EEDCA6', '#D2BA80', '#A88E58'], '#5A4A26'),
      spike: R(['#FFF2A8', '#FFDE60', '#F4C434', '#CA9C20', '#967214'], '#5A4408'),
    },
  };
  const DINO_EXTRA = {
    cookie: R(['#F2C98A', '#DDA862', '#C08440', '#9A632C', '#70441C'], '#4A2A10'),
    rock: R(['#B8A8A0', '#94847C', '#74645E', '#564842', '#3C302C'], '#1E1614'),
    fire: R(['#FFFBD0', '#FFE36A', '#FFB23A', '#F2752A', '#C8481C'], '#7A2410'),
    egg: R(['#FFFFFF', '#FBF6EA', '#EFE4CC', '#D6C6A6', '#B2A07E'], '#5A4A30'),
    eggSpot: R(['#C8E6A8', '#A8D68A', '#86BE6A', '#66984E', '#48723A'], '#2A4A1E'),
    soot: R(['#6E6878', '#4C4756', '#36323F', '#25222C', '#18161D'], '#0F0D12'),
  };
  function dinoMats(v) {
    const V = DINO_VARIANTS[v] || DINO_VARIANTS.hijau;
    return Object.assign({}, BASE_MATS, DINO_EXTRA, { fur: V.fur, cheek: V.fur, belly: V.belly, spike: V.spike, white: V.belly });
  }
  const tri = (h, base, dir, w, len, mat) => {
    // segitiga duri: base = titik tengah alas (koordinat kotak), dir = sudut arah ujung
    const n = [cos(dir + PI / 2) * w, sin(dir + PI / 2) * w];
    const tip = [base[0] + cos(dir) * len, base[1] + sin(dir) * len];
    return h.Pg([[base[0] - n[0], base[1] - n[1]], [base[0] + n[0], base[1] + n[1]], tip], mat);
  };

  const dinoShape = {
    label: 'Dinosaurus', desc: 'T-rex kecil bulat, tangan pendek',
    mats: dinoMats,
    body: { rx: 10.5, ry: 12, pw: 2.1, dx: 4 }, chest: null,
    head: { at: [5, -17], rx: 14, ry: 12, pw: 2.1 },
    muzzle: { c: [8, 4.5], rx: 8.5, ry: 5.5, mat: (u, v) => (v > 0.3 ? 'belly' : 'fur') }, nose: null,
    eyes: [[-3.5, -2.5], [8, -2.5]], eyeOpen: 'dino', eyeBig: true, mouthAt: [8, 5.5], blushAt: [[-8, 3.5], [14.5, 3.5]], blush: true,
    hips: { fn: [7.5, 0], ff: [9.5, -1.5], bn: [-4, 8], bf: [1.5, 7] }, leg: { rx: 4.2, paw: [4.6, 2.4] },
    arms: { a: -0.85, len: 3.6, rx: 1.8, paw: [2.1, 1.6] },
    thigh: { c: [-3.5, 4], r: [6.2, 6.6] },
    legMat: () => 'fur', pawMat: 'fur',
    bodyMat: (u, v) => (u > 0.18 - 0.15 * v ? (sin(v * 16) > 0.82 ? 'bellyLine' : 'belly') : 'fur'),
    thighMat: () => 'fur',
    headMat: (u, v) => (v > 0.5 && u > -0.2 ? 'belly' : 'fur'),
    adjust: (o) => {
      if (o.mode === 'sit') return Object.assign({}, o, { tilt: -0.15, by: o.by + 2, legs: Object.assign({}, o.legs, { bn: { a: -1.4, len: 6 }, bf: { a: -1.4, len: 6 } }) });
      if (o.mode === 'lie') return Object.assign({}, o, { tilt: 0.1, bodyRy: 6.5, by: 3, hx: 5, hy: 6 });
      return o;
    },
    tailPrims: (h) => {
      const { E, bw, o } = h;
      let p = bw(-7.5, 5);
      let ang = PI * 0.86 + o.tilt * 0.5 - (o.tail - 0.7) * 0.45;
      const out = [];
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const r = lerp(5.6, 1.6, t);
        const c = [p[0], min(p[1], GY - r + 0.5)];
        out.push(E(c, r * 1.15, r, ang, (u, v) => (v > 0.45 ? 'belly' : 'fur')));
        ang += o.mode === 'lie' ? 0.12 : 0.06;
        p = [p[0] + cos(ang) * 2.8, p[1] + sin(ang) * 2.8];
      }
      return out;
    },
    backExtra: (h) => {
      const { bw, o } = h;
      const pts = [[-3, -11.5, -2.2], [-7.5, -8, -2.6], [-10, -2.5, -2.9], [-10.5, 3.5, -3.1]];
      return pts.map(([x, y, a]) => tri(h, bw(x, y), a + o.tilt, 2.3, 4.2, 'spike'));
    },
    earsPrims: (h) => {
      const { hw, o } = h;
      const pts = [[-8.5, -8, -2.3], [-3.5, -11, -1.95], [2, -11.5, -1.65]];
      return pts.map(([x, y, a]) => tri(h, hw(x, y), a + o.ht, 2, 3.8, 'spike'));
    },
  };
  // garis perut
  const dinoMatsFull = (v) => { const m = dinoMats(v); m.bellyLine = { ramp: m.belly.ramp.slice(1).concat(m.belly.ramp[4]), line: m.belly.line }; return m; };
  dinoShape.mats = dinoMatsFull;

  const lift = { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.4, len: 6 }, bf: { a: 0.3, len: 6 } };

  const DINO_ANIMS = {
    raung: {
      label: 'Raungan cicit', note: 'Tarik napas dalam-dalam, ngaum sekuat tenaga... yang keluar cuma "eep!"', weird: true,
      frames: 40, fps: 8, w: 96, h: 72, ox: 8, oy: 8,
      frame: (f) => {
        const ox = 8, oy = 8;
        let o;
        if (f < 8) {
          const t = f / 7;
          o = { sqx: 1 + 0.07 * t, sqy: 1 + 0.06 * t, ht: -0.25 * t, eyes: 'sq', brows: 'angry', mouth: 'flat', tail: 0.5 + 0.2 * t };
        } else if (f < 24) {
          const k = f - 8;
          o = { ht: 0.12, hx: 1, eyes: 'sq', brows: 'angry', mouth: 'roar', tail: 1.0, by: k % 2,
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); if (k >= 2) fx(T, 'eep', q[0] + 26, q[1] + 2 - (k % 2)); if (k >= 4 && k % 4 < 2) fx(T, 'tinyNote', q[0] + 24, q[1] - 6); } };
        } else if (f < 36) {
          const k = f - 24;
          o = { ht: 0.2, eyes: 'open', look: [0, 1], brows: 'worried', mouth: 'wavy', blush: true, tail: 0.3,
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); if (k % 4 < 3) fx(T, 'sweat', q[0] - 16, q[1] - 8 + (k % 4)); } };
        } else {
          o = { eyes: 'happy', mouth: 'smile', blush: true, tail: wag(f, TAU / 2, 0.3), ht: -0.1 };
        }
        return [{ corgi: pose(o) }];
      },
    },
    tangan: {
      label: 'Tangan kependekan', note: 'Ada kue di lantai, tangan nggak nyampe-nyampe... akhirnya dicaplok langsung', weird: true,
      frames: 48, fps: 8, w: 80, h: 64, ox: 0, oy: 0,
      frame: (f) => {
        const ops = [];
        const eaten = f >= 40 ? min(3, f - 39) : 0;
        const ck = [58, GY - 1.6];
        if (eaten < 3) {
          ops.push({ layer: { group: 'cookie', prims: [{ kind: 'ell', cx: ck[0], cy: ck[1], rx: 4.6 - eaten * 1.2, ry: 2.2 - eaten * 0.4, a: 0, mat: 'cookie' }] } });
          ops.push({ paint: (T) => { if (eaten < 2) { put(T, 56, GY - 2, '#4A2A10'); put(T, 59, GY - 1, '#4A2A10'); put(T, 61, GY - 2, '#4A2A10'); } } });
        }
        let o;
        if (f < 6) o = { eyes: f >= 3 ? 'open' : 'open', look: [1, 1], mouth: f >= 3 ? 'o' : 'smile', tail: 1.0,
          fx: f >= 3 ? (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'heartS', q[0] + 14, q[1] - 16); } : null };
        else if (f < 30) {
          const k = f - 6;
          const bend = min(1, k / 4);
          const flail = sin(k * 1.9) * 1.3;
          o = {
            tilt: 0.55 * bend, by: round(2 * bend), ht: 0.25 * bend, eyes: k > 10 ? 'sq' : 'open', look: [1, 1], brows: k > 10 ? 'worried' : null,
            mouth: k > 10 ? 'grr' : 'flat', tail: 0.4 + 0.2 * sin(k),
            legs: { fn: { a: flail, len: 4 }, ff: { a: -flail, len: 4 }, bn: { a: 0, plant: true }, bf: { a: 0, plant: true } },
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); if (k > 10 && k % 4 < 3) fx(T, 'sweat', q[0] - 15, q[1] - 6 + (k % 4)); },
          };
        } else if (f < 36) {
          o = { tilt: 0.1, eyes: 'wide', brows: 'up', mouth: 'o', tail: 0.8,
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'bang', q[0] + 2, q[1] - 22); } };
        } else if (f < 44) {
          o = { tilt: 0.85, by: 3, ht: 0.35, eyes: 'happy', mouth: f % 2 ? 'chew' : 'roar', tail: 0.9 };
        } else {
          o = { eyes: 'happy', mouth: f % 2 ? 'chew' : 'smile', blush: true, tail: wag(f, TAU / 2, 0.3) };
        }
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
    api: {
      label: 'Nyembur api (gagal)', note: 'Mau nyembur api, keluarnya asap & batuk. Sekalinya nyala, malah kena duri sendiri', weird: true,
      frames: 48, fps: 8, w: 96, h: 80, ox: 8, oy: 16,
      frame: (f) => {
        const ox = 8, oy = 16;
        const ops = [];
        let o;
        if (f < 6) {
          const t = f / 5;
          o = { sqx: 1 + 0.06 * t, sqy: 1 + 0.05 * t, ht: -0.25 * t, eyes: 'sq', mouth: 'flat', brows: 'angry', tail: 0.6 };
        } else if (f < 12) {
          const k = f - 6;
          o = { ht: 0.1, eyes: 'sq', brows: 'angry', mouth: 'roar', tail: 0.9,
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'smoke', q[0] + 22 + k * 2, q[1] + 4 - k); if (k > 2) fx(T, 'smoke', q[0] + 18 + k, q[1] - k); } };
        } else if (f < 20) {
          const k = f - 12;
          o = { ht: k % 2 ? 0.2 : 0, by: k % 2, eyes: 'sq', mouth: 'o', tail: 0.4,
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'swirl', q[0] + 20, q[1] - 2 - k); if (k % 2) fx(T, 'smoke', q[0] + 16, q[1] + 2); } };
        } else if (f < 26) {
          const t = (f - 20) / 5;
          o = { sqx: 1 + 0.05 * t, ht: -0.2 * t, eyes: 'sq', brows: 'angry', mouth: 'flat', tail: 0.6 };
        } else if (f < 32) {
          const k = f - 26;
          o = { ht: 0.1, eyes: 'happy', mouth: 'roar', tail: 1.0,
            fx: (T, h) => {
              const q = h.X.pt(h.Hc[0], h.Hc[1]);
              // api kecil terbang melengkung balik ke duri kepala
              const t = k / 5;
              const fxp = [q[0] + 22 - t * 26, q[1] + 4 - sin(t * PI) * 18 - t * 14];
              fx(T, 'flame', round(fxp[0]), round(fxp[1]));
            } };
        } else if (f < 42) {
          const k = f - 32;
          o = { ht: 0.15 * sin(k * 1.6), eyes: 'wide', brows: 'up', mouth: 'open', tail: 1.3, by: k % 2, bx: k % 2 ? 1 : -1,
            fx: (T, h) => {
              const top = h.X.pt(...h.hw(-3.5, -15));
              fx(T, 'flame', round(top[0]) + (k % 2), round(top[1]) - 2);
              if (k % 3 < 2) fx(T, 'sweat', round(top[0]) + 22, round(top[1]) + 8);
            } };
        } else {
          const k = f - 42;
          o = { eyes: 'half', mouth: 'wavy', blush: true, tail: 0.4,
            fx: (T, h) => { const top = h.X.pt(...h.hw(-3.5, -15)); fx(T, 'smoke', round(top[0]), round(top[1]) - 3 - k); } };
        }
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
    meteor: {
      label: 'Dikejar meteor', note: 'Lihat ke langit... METEOR! Kabur panik, meteor jatuh di belakang, gosong tapi selamat', weird: true,
      frames: 56, fps: 10, w: 144, h: 112, ox: 48, oy: 48,
      frame: (f) => {
        const ox = 48, oy = 48;
        const ops = [];
        const impactF = 30;
        const hitX = ox + 30, hitY = oy + GY;
        if (f >= 6 && f < impactF) {
          const t = (f - 6) / (impactF - 6);
          const mx = lerp(140, hitX, t), my = lerp(4, hitY - 6, t);
          const trail = [];
          for (let i = 4; i >= 1; i--) trail.push({ kind: 'ell', cx: mx + i * 5, cy: my - i * 4.5, rx: 5 - i * 0.8, ry: 4 - i * 0.6, a: -0.7, mat: 'fire', tone: min(4, i) });
          ops.push({ layer: { group: 'trail', prims: trail, outline: false } });
          ops.push({ layer: { group: 'meteor', prims: [{ kind: 'ell', cx: mx, cy: my, rx: 6, ry: 5.5, a: 0, mat: 'rock' }, { kind: 'ell', cx: mx + 1.5, cy: my - 1.5, rx: 1.6, ry: 1.3, a: 0, mat: 'rock', tone: 4, clip: true }] } });
        }
        if (f >= impactF) {
          const k = f - impactF;
          ops.push({ layer: { group: 'crater', prims: [{ kind: 'ell', cx: hitX, cy: hitY - 0.5, rx: 12, ry: 1.8, a: 0, mat: 'soot' }] } });
          if (k < 10) {
            ops.push({ layer: { group: 'boom', prims: puff(hitX, hitY - 12 - k, 18 - k * 0.6, 'dust', k, 9) } });
            if (k < 4) ops.push({ layer: { group: 'boomFire', prims: puff(hitX, hitY - 8, 10 - k * 2, 'fire', k + 3, 5) } });
            for (let i = 0; i < 3; i++) ops.push({ fx: ['star', 'sparkle', 'bang'][i], x: hitX - 22 + i * 22, y: hitY - 30 - k * 2 + (i % 2) * 6 });
          } else if (k < 22) {
            ops.push({ fx: 'smoke', x: hitX - 4, y: hitY - 8 - (k % 6) * 2 });
            ops.push({ fx: 'smoke', x: hitX + 5, y: hitY - 12 - ((k + 3) % 6) * 2 });
          }
        }
        let o, mirror = false;
        if (f < 6) o = { ht: -0.3, look: [1, -1], eyes: 'open', mouth: 'smile', tail: 0.7,
          fx: (T, h) => { if (f > 2) fx(T, 'sparkleS', 130, 8); } };
        else if (f < 12) o = { ht: -0.35, look: [1, -1], eyes: 'wide', brows: 'up', mouth: 'o', tail: 1.3,
          fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'bang', q[0] + 2, q[1] - 22); } };
        else if (f < 30) {
          const k = f - 12;
          mirror = true;
          const ph = (k / 3) * TAU;
          const step = { a: 0.75 * sin(ph), plant: true, lift: 1.5 + 1.5 * max(0, cos(ph)) };
          const step2 = { a: -0.75 * sin(ph), plant: true, lift: 1.5 + 1.5 * max(0, -cos(ph)) };
          o = { gx: round(min(k, 12) * 2.2), by: -round(abs(sin(ph)) * 2), tilt: 0.15, eyes: 'wide', brows: 'worried', mouth: 'open', tail: 1.4,
            legs: { bn: step, bf: step2, fn: { a: sin(ph * 2) * 1.5 }, ff: { a: -sin(ph * 2) * 1.5 } },
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); if (k % 3 < 2) fx(T, 'sweat', q[0] - 15, q[1] - 6); } };
        } else if (f < 44) {
          const k = f - impactF;
          mirror = true;
          o = { gx: 26, by: k < 2 ? 2 : 0, sqy: k < 2 ? 0.9 : 1, sqx: k < 2 ? 1.08 : 1, eyes: k < 6 ? 'sq' : 'dizzy', mouth: 'wavy', tail: 0.2, ht: 0.1 * sin(k),
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); for (let i = 0; i < 3; i++) { const a = k * 0.9 + i * (TAU / 3); fx(T, i === 1 ? 'sparkleS' : 'star', q[0] + round(cos(a) * 11), q[1] - 18 + round(sin(a) * 3)); } } };
        } else {
          const t = (f - 44) / 11;
          const ph = t * TAU * 2;
          o = { gx: round(lerp(26, 0, t)), eyes: 'half', mouth: 'smile', blush: true, tail: 0.6,
            legs: { bn: { a: 0.35 * sin(ph), plant: true }, bf: { a: -0.35 * sin(ph), plant: true } } };
          mirror = t < 0.98 ? false : false;
          // jalan balik ke kanan (menghadap kanan)
          o.gx = -o.gx;
        }
        ops.unshift({ corgi: pose(o), mirror });
        return ops;
      },
    },
    telur: {
      label: 'Masuk telur lagi', note: 'Kangen masa kecil: meringkuk masuk cangkang, goyang-goyang, lalu menetas lagi', weird: true,
      frames: 56, fps: 8, w: 72, h: 84, ox: 4, oy: 20,
      frame: (f) => {
        const ox = 4, oy = 20;
        const ops = [];
        const ex = ox + 30, ey = oy + GY;
        const shell = f >= 4 && f < 50;
        const wob = f >= 22 && f < 38 ? sin((f - 22) * 1.3) * 0.12 : 0;
        const rotP = (x, y) => { const dx = x - ex, dy = y - ey; return [ex + dx * cos(wob) - dy * sin(wob), ey + dx * sin(wob) + dy * cos(wob)]; };
        const eggE = (cx, cy, rx, ry, mat, extra) => Object.assign({ kind: 'ell', cx: rotP(cx, cy)[0], cy: rotP(cx, cy)[1], rx, ry, a: wob, mat }, extra);
        // cangkang bawah (zigzag) & atas
        const zig = (y0, flipUp) => {
          const pts = [];
          for (let i = 0; i <= 8; i++) pts.push([ex - 16 + i * 4, y0 + (i % 2 ? -2.5 : 0) * (flipUp ? -1 : 1)]);
          return pts;
        };
        const bottom = () => {
          const pts = [[ex - 17, ey - 14]].concat(zig(ey - 15, false).slice(1, -1)).concat([[ex + 17, ey - 14], [ex + 15, ey - 5], [ex + 8, ey], [ex - 8, ey], [ex - 15, ey - 5]]);
          return { kind: 'poly', pts: pts.map((q) => rotP(q[0], q[1])), mat: 'egg' };
        };
        let topY = null, topRot = 0;
        if (f >= 10 && f < 40) topY = f < 14 ? lerp(ey - 50, ey - 15, ease((f - 10) / 4)) : ey - 15;   // mulai dari dalam kanvas (dulu kepotong atas)
        if (f >= 40 && f < 50) { const t = (f - 40) / 4; topY = ey - 15 - min(1, t) * 22; topRot = min(1, t) * 0.5; }
        const topShell = () => {
          const base = zig(0, true).map(([x, y]) => [x, y]);
          const pts = base.concat([[ex + 15, -9], [ex + 9, -17], [ex, -20], [ex - 9, -17], [ex - 15, -9]]);
          return { kind: 'poly', pts: pts.map(([x, y]) => { const dx = x - ex, dy = y; const c = cos(topRot), s = sin(topRot); return rotP(ex + dx * c - dy * s, topY + dx * s + dy * c); }), mat: 'egg' };
        };
        let o, hidden = false, hat = false;
        if (f < 4) o = { eyes: 'open', mouth: 'smile', tail: wag(f, TAU / 4) };
        else if (f < 10) {
          const t = (f - 4) / 5;
          o = Object.assign({}, LIE, { gy: round(t * 8), sqx: 0.85, eyes: 'happy', mouth: 'smile', tail: 0.3 });
        } else if (f < 42) {
          hidden = true;
        } else if (f < 50) {
          const t = (f - 42) / 7;
          o = { gy: round(lerp(10, 0, ease(t))), eyes: 'happy', mouth: 'open', blush: true, tail: 1.0, legs: t < 0.6 ? lift : null };
          hat = true;
        } else {
          o = { eyes: 'happy', mouth: 'smile', blush: true, tail: wag(f, TAU / 2, 0.35) };
          hat = true;
        }
        if (o && hat) {
          o.layers = { top: (h) => {
            const t = h.hw(-1, -h.SH.head.ry - 1);
            const pts = [[-9, 3], [-6, 0], [-3, 2.5], [0, 0], [3, 2.5], [6, 0], [9, 3], [8, -3], [4, -7], [-4, -7], [-8, -3]];
            return [{ group: 'hat', prims: [h.Pg(pts.map(([x, y]) => [t[0] + x, t[1] + y]), 'egg'), h.E([t[0] - 3, t[1] - 3], 1.6, 1.2, 0, 'eggSpot', { clip: true }), h.E([t[0] + 4, t[1] - 4], 1.2, 1, 0, 'eggSpot', { clip: true })] }];
          } };
        }
        if (o && !hidden) ops.push({ corgi: pose(o) });
        if (shell) {
          const prims = [bottom(), eggE(ex - 8, ey - 7, 2.4, 1.8, 'eggSpot', { clip: true }), eggE(ex + 7, ey - 10, 1.8, 1.4, 'eggSpot', { clip: true })];
          ops.push({ layer: { group: 'eggB', prims } });
          if (topY != null && !hat) ops.push({ layer: { group: 'eggT', prims: [topShell()] } });
          if (topY != null && f >= 40 && f < 44) ops.push({ layer: { group: 'eggT', prims: [topShell()] } });
        }
        if (f >= 22 && f < 38) {
          if (f % 6 < 3) ops.push({ fx: 'sweat', x: ex + 20, y: ey - 22 });
          if (f >= 30) ops.push({ fx: 'crack', x: ex + 3, y: ey - 16 });
        }
        if (f >= 14 && f < 22 && f % 4 < 2) ops.push({ fx: 'zS', x: ex + 14, y: ey - 34 - (f % 4) });
        if (f >= 38 && f < 42) ops.push({ fx: 'flash', x: ex, y: ey - 16 });
        if (f >= 50 && f < 53) ops.push({ layer: { group: 'poof', prims: puff(ex, ey - 8, 9 - (f - 50) * 2.5, 'dust', f, 5) } });
        return ops;
      },
    },
  };

  // Dino: badannya sudah tegak dan tangannya kependekan, jadi manjat & gelantungannya beda.
  const one = (o) => [{ corgi: pose(o) }];
  const DINO_MOVES = {
    climb: {
      label: 'Manjat', note: 'Mencakar-cakar tepi layar', frames: 8, fps: 10, guide: 'wall', w: 64, h: 72, ox: 0, oy: 8,
      frame: (f) => {
        const ph = (f / 8) * TAU, s = sin(ph);
        return one({
          rot: -0.6, pivot: [32, 44], gx: 12, gy: -6 - (s > 0 ? 1 : 0),
          tail: 1.0 + 0.15 * sin(ph), mouth: 'pant', ht: 0.45, eyes: 'open', look: [1, -1],
          legs: {
            fn: { a: -1.6 + 0.4 * s, len: 5 }, ff: { a: -1.6 - 0.4 * s, len: 5 },
            bn: { a: -1.0 + 0.35 * s, len: 10 }, bf: { a: -1.0 - 0.35 * s, len: 10 },
          },
        });
      },
    },
    hang: {
      label: 'Gelantungan', note: 'Menggigit tepi atas, kaki menendang-nendang', frames: 12, fps: 8, guide: 'ceil', w: 64, h: 78, ox: 0, oy: 14,
      frame: (f) => {
        const ph = (f / 12) * TAU;
        const sw = 0.08 * sin(ph);
        const kick = sin(ph * 2);
        return one({
          rot: -0.5 + sw, pivot: [50, 22], gx: -10, gy: -14, ht: -0.3, hy: 1,
          tail: 1.6 + 0.15 * sin(ph + 1), eyes: 'sq', mouth: 'grr', brows: 'worried',
          legs: {
            fn: { a: 0.9 * kick, len: 5 }, ff: { a: -0.9 * kick, len: 5 },
            bn: { a: 0.45 + 0.35 * kick, len: 9 }, bf: { a: 0.45 - 0.35 * kick, len: 9 },
          },
          fx: (T, h) => { if (f % 6 < 3) { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sweat', q[0] - 15, q[1] + 1 + (f % 3)); } },
        });
      },
    },
    // Pindah sambil tetap menggigit tepi: gigi diseret, badan condong ke depan, kaki lari di udara.
    hangMove: {
      label: 'Gelantungan pindah', note: 'Gigi diseret di tepi atas, kaki lari di udara', frames: 8, fps: 10, guide: 'ceil', w: 64, h: 78, ox: 0, oy: 14,
      frame: (f) => {
        const ph = (f / 8) * TAU, run = sin(ph);
        return one({
          rot: -0.62 + 0.05 * sin(ph * 2), pivot: [50, 22], gx: -10, gy: -14, ht: -0.22, hy: 1,
          tail: 1.9 + 0.2 * sin(ph + 1), eyes: 'sq', mouth: 'grr', brows: 'worried',
          legs: {
            fn: { a: 0.7 * run, len: 5 }, ff: { a: -0.7 * run, len: 5 },
            bn: { a: 0.2 + 0.7 * run, len: 9 }, bf: { a: 0.2 - 0.7 * run, len: 9 },
          },
          fx: (T, h) => { if (f % 4 < 2) { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sweat', q[0] - 15, q[1] + 1 + (f % 2)); } },
        });
      },
    },
  };

  C.registerSpecies({
    id: 'dino', label: 'Dinosaurus', shape: 'dino', shapeDef: dinoShape,
    variants: DINO_VARIANTS, basic: C.BASIC, weird: Object.keys(DINO_ANIMS), anims: Object.assign({}, DINO_ANIMS, DINO_MOVES),
    say: { raung: 'RAAAWR!', tangan: 'Almost...', api: '*cough cough*', meteor: 'AAAAA!!', telur: 'Feeling nostalgic' },
  });

  // ---------------------------------------------------------------------------
  // PANDA (disetujui 10 Desember 2026)
  // ---------------------------------------------------------------------------

  // Mata panda duduk di atas bercak gelap: pinggirnya abu terang supaya kelihatan.
  Object.assign(FACE, { O: '#A8A4B4', k: '#0E0C12' });
  Object.assign(EYES, {
    panda: [['.OOOO.', 'OkHHkO', 'OkHHkO', 'OkkkkO', 'OkkkHO', '.OOOO.'], 3, 3],
    pHappy: [['.OOO.', 'O...O'], 2, 0],
    pClosed: [['O...O', '.OOO.'], 2, 0],
    pBlink: [['OOOOO'], 2, 0],
    pHalf: [['OOOOO', '.kkk.', '.OOO.'], 2, 0],
    pSqL: [['O....', '.OO..', '...OO', '.OO..', 'O....'], 2, 2],
    pSqR: [['....O', '..OO.', 'OO...', '..OO.', '....O'], 2, 2],
    pDizzy: [['.OOO.', 'O...O', 'O.O.O', 'O..O.', '.OO..'], 2, 2],
  });

  const PANDA_VARIANTS = {
    hitam: {
      name: 'Bambu', desc: 'Panda hitam-putih, hobi ngemil bambu',
      fur: R(['#FFFFFF', '#F9F8F5', '#EDEBE5', '#D7D3CB', '#B5AFA5'], '#3A3640'),
      patch: R(['#5E5A68', '#45414F', '#312E39', '#24212B', '#18161D'], '#0E0C12'),
    },
    coklat: {
      name: 'Moka', desc: 'Panda coklat-krem (panda Qinling)',
      fur: R(['#FFFAF0', '#F8EDDA', '#ECDBC0', '#D2BC9C', '#AE9474'], '#4A3424'),
      patch: R(['#B48E70', '#946E54', '#76553E', '#5A3E2C', '#3E2A1E'], '#22150D'),
    },
  };
  const PANDA_EXTRA = {
    bamboo: R(['#E6F7A8', '#BEE27A', '#8FC452', '#679C38', '#457024'], '#1E3A12'),
    leaf: CAPY_EXTRA.leaf,
    dust: BASE_MATS.dust,
  };
  function pandaMats(v) {
    const V = PANDA_VARIANTS[v] || PANDA_VARIANTS.hitam;
    return Object.assign({}, BASE_MATS, PANDA_EXTRA, { fur: V.fur, cheek: V.fur, white: V.fur, patch: V.patch, nose: V.patch });
  }
  // Bercak mata: elips miring (ujung bawah condong ke luar), koordinat kepala ternormalisasi.
  const inPatch = (u, v, cu, cv, dx) => {
    const l = Math.hypot(dx, 1), ax = dx / l, ay = 1 / l;
    const du = u - cu, dv = v - cv;
    const along = du * ax + dv * ay, across = -du * ay + dv * ax;
    return (along / 0.42) ** 2 + (across / 0.3) ** 2 < 1;
  };
  // Batang bambu dari titik a ke b (koordinat kotak), beruas-ruas.
  const bambooPrims = (E, a, b, r) => {
    const out = [];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.5) return out;
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    out.push(E(mid, len / 2 + 0.6, r, ang, 'bamboo', { pw: 4 }));
    // ruas: garis gelap melintang tiap ~5 piksel
    for (let s = 4; s < len - 1; s += 5) {
      const t = s / len;
      out.push(E([lerp(b[0], a[0], t), lerp(b[1], a[1], t)], 0.55, r + 0.2, ang, 'bamboo', { tone: 4, clip: true }));
    }
    return out;
  };

  const pandaShape = {
    label: 'Panda', desc: 'Panda bulat gendut, bercak mata miring',
    mats: pandaMats,
    body: { rx: 14.5, ry: 11, pw: 2.2, dx: 2 }, chest: null,
    head: { at: [12, -14], rx: 15, ry: 13, pw: 2.0 },
    muzzle: { c: [4, 6.2], rx: 6, ry: 4.2, mat: 'white' }, nose: { c: [4.5, 3.6], rx: 2.3, ry: 1.5, mat: 'patch' },
    eyes: [[-4.5, 0], [9, 0]], eyeOpen: 'panda', mouthAt: [4.5, 4.6], blushAt: [[-11, 6], [12, 8]], blush: true,
    eyeSwap: { happy: 'pHappy', closed: 'pClosed', blink: 'pBlink', half: 'pHalf', sqL: 'pSqL', sqR: 'pSqR', dizzy: 'pDizzy' },
    hips: { fn: [8.5, 5.5], ff: [11, 4], bn: [-7.5, 5.5], bf: [-5, 4] }, leg: { rx: 4.1, paw: [4.4, 2.6] },
    thigh: { c: [-8, 3], r: [6, 6] },
    legMat: () => 'patch', pawMat: 'patch',
    // Sabuk gelap dari kaki depan melingkar ke bahu; sisanya putih.
    bodyMat: (u, v) => (u > 0.12 + 0.18 * v && u < 0.66 + 0.2 * v ? 'patch' : 'fur'),
    thighMat: () => 'patch',
    headMat: (u, v) => {
      if (inPatch(u, v, -0.31, 0.06, -0.55)) return 'patch';
      if (inPatch(u, v, 0.56, 0.08, 0.3)) return 'patch';
      return 'fur';
    },
    tailPrims: (h) => {
      const { E, bw, o } = h;
      const lift = (o.tail - 0.7) * 1.5;
      return [E(bw(-13.5, -2.5 - lift), 3, 2.8, o.tilt, 'fur')];
    },
    earsPrims: (h) => {
      const { E, hw, o } = h;
      return [
        E(hw(-10.5, -9.5 + o.earL * 3), 4, 3.7, -0.3, 'patch', { dark: 1 }),
        E(hw(5.5, -11.8 + o.earR * 3), 4, 3.7, 0.25, 'patch'),
      ];
    },
  };

  const pLift = { fn: { a: -0.4, len: 6 }, ff: { a: -0.3, len: 6 }, bn: { a: 0.4, len: 6 }, bf: { a: 0.3, len: 6 } };

  const PANDA_ANIMS = {
    bambu: {
      label: 'Ngemil bambu', note: 'Duduk santai, peluk bambu, digigit kres-kres sampai habis, lalu sendawa kecil', weird: true,
      frames: 40, fps: 6, w: 72, h: 64, ox: 0, oy: 0,
      frame: (f) => {
        const done = f >= 32;
        const eaten = clamp01((f - 4) / 27);          // seberapa banyak bambu sudah habis
        const chew = !done && f >= 4 && f % 2 === 1;
        const o = Object.assign({}, SIT, {
          ht: done ? -0.1 : 0.06, tail: 0.6,
          eyes: done ? 'happy' : f % 12 === 7 ? 'blink' : f >= 4 ? 'half' : 'open',
          mouth: done ? (f < 35 ? 'o' : 'smile') : chew ? 'chew' : 'smile', blush: done,
          legs: Object.assign({}, SIT.legs, { fn: { a: -1.05, len: 6 } }),
          layers: {
            front: done ? null : (h) => {
              // bambu dipeluk miring: ujung atas di mulut, ujung bawah di lantai depan
              const top = h.hw(9, 6.5), bot = [top[0] + 6, GY - 1];
              const a = [lerp(top[0], bot[0], eaten * 0.8), lerp(top[1], bot[1], eaten * 0.8)];
              const prims = bambooPrims(h.E, a, bot, 1.5);
              // daun kecil di ujung bawah
              prims.push(h.E([bot[0] + 3, bot[1] - 2], 2.6, 1, -0.6, 'leaf'));
              // telapak depan memeluk bambu
              const lg = h.bw(8.5, 5.5);
              prims.push(h.E([lerp(lg[0], a[0], 0.55) + 1.5, lerp(lg[1], a[1], 0.55) + 2], 3.4, 2.6, 0, 'patch'));
              return [{ group: 'bamboo', prims }];
            },
          },
          fx: (T, h) => {
            const q = h.X.pt(h.Hc[0], h.Hc[1]);
            if (chew && f % 4 === 1) fx(T, 'tinyNote', q[0] + 18, q[1] - 2 - (f % 3));
            if (done && f < 35) fx(T, 'heartS', q[0] + 17, q[1] - 8 - (f - 32));
            if (f >= 35) fx(T, f % 2 ? 'sparkleS' : 'heartS', q[0] - 17, q[1] - 10);
          },
        });
        return [{ corgi: pose(o) }];
      },
    },
    guling: {
      label: 'Guling-guling', note: 'Meringkuk jadi bola, menggelinding ke depan, berhenti pusing, lalu senang', weird: true,
      frames: 30, fps: 12, w: 112, h: 80, ox: 8, oy: 16,
      frame: (f) => {
        let o;
        const tuck = { fn: { a: -0.9, len: 4 }, ff: { a: -0.8, len: 4 }, bn: { a: 0.9, len: 4 }, bf: { a: 0.8, len: 4 } };
        if (f < 3) {
          o = { by: 1 + f, hy: 2 + f, ht: 0.3, eyes: 'sq', mouth: 'flat', tail: 0.4 };
        } else if (f < 17) {
          const t = (f - 3) / 13;
          // satu putaran penuh ke depan sambil maju 30 piksel; pusat putar = tengah badan
          o = {
            rot: TAU * ease(t), gx: round(30 * t), gy: -round(5 + sin(t * PI) * 3), hx: -4, hy: 6, ht: 0.4,
            eyes: 'closed', mouth: 'o', tail: 0.4, earL: -0.2, earR: -0.2, legs: tuck,
          };
        } else if (f < 19) {
          o = { gx: 30, by: 2, hy: 2, sqx: 1.08, sqy: 0.9, eyes: 'dizzy', mouth: 'wavy', tail: 0.5 };
        } else if (f < 25) {
          const k = f - 19;
          o = Object.assign({}, SIT, { gx: 30, eyes: 'dizzy', mouth: 'wavy', ht: 0.1 * sin(k * 1.4), tail: 0.5,
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'swirl', q[0] - 2 + (k % 2), q[1] - 20); fx(T, k % 2 ? 'star' : 'sparkleS', q[0] + 12, q[1] - 16 + (k % 2)); } });
        } else {
          o = Object.assign({}, SIT, { gx: 30, eyes: 'happy', mouth: 'open', blush: true, tail: wag(f, TAU / 2, 0.3, 0.7), ht: -0.1,
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'heartS', q[0] + 14, q[1] - 16 - (f % 3)); } });
        }
        const ops = [];
        if (f >= 4 && f < 17 && f % 3 === 0) ops.push({ layer: { group: 'poof', prims: puff(8 + 14 + round(30 * (f - 3) / 13), 16 + GY - 2, 5, 'dust', f, 5) } });
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
    bersin: {
      label: 'Bersin', note: 'Hidung gatal... hah... hah... HACHOO! sampai mundur sendiri, lalu bengong', weird: true,
      frames: 32, fps: 10, w: 96, h: 72, ox: 8, oy: 8,
      frame: (f) => {
        const ops = [];
        let o;
        if (f < 10) {
          const t = f / 9;
          o = { ht: -0.28 * t, sqy: 1 + 0.06 * t, eyes: f < 3 ? 'open' : 'half', mouth: f < 4 ? 'smile' : 'o', brows: f >= 5 ? 'worried' : null, tail: 0.6 + 0.3 * t,
            fx: (T, h) => { if (f >= 5 && f % 2) { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'sweat', q[0] - 16, q[1] - 8); } } };
        } else if (f < 14) {
          const k = f - 10;
          o = { gx: -[3, 6, 7, 7][k], ht: 0.25, hx: 1, eyes: 'closed', mouth: 'open', tail: 1.1, earL: -0.3, earR: -0.3,
            legs: k < 2 ? pLift : null, gy: k < 2 ? -2 : 0 };
        } else if (f < 26) {
          const k = f - 14;
          o = { gx: -7, eyes: k % 6 === 3 ? 'blink' : 'open', look: [1, 0], mouth: 'flat', tail: 0.5,
            fx: (T, h) => { if (k < 8) { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'question', q[0] - 4, q[1] - 26 - (k % 2)); } } };
        } else {
          o = { gx: -7, eyes: 'happy', mouth: 'smile', blush: true, tail: wag(f, TAU / 2, 0.3), ht: -0.05 };
        }
        ops.push({ corgi: pose(o) });
        if (f >= 10 && f < 18) {
          // semburan bersin: awan + percikan di depan moncong
          const k = f - 10;
          ops.push({ layer: { group: 'sneeze', prims: puff(8 + 58 + k * 2, 8 + 22 - k, 5 + min(k, 4), 'dust', 3, 6) } });
          if (k < 5) ops.push({ fx: 'drop', x: 8 + 66 + k * 3, y: 8 + 14 + k });
          if (k < 3) ops.push({ fx: 'bang', x: 8 + 52, y: 8 + 2 });
        }
        return ops;
      },
    },
  };

  C.registerSpecies({
    id: 'panda', label: 'Panda', shape: 'panda', shapeDef: pandaShape,
    variants: PANDA_VARIANTS, basic: C.BASIC, weird: Object.keys(PANDA_ANIMS), anims: PANDA_ANIMS,
    say: { bambu: 'Nom nom bamboo', guling: 'Wheee~', bersin: 'HACHOO!' },
  });

  // ---------------------------------------------------------------------------
  // RAKUN (preview, belum disetujui)
  // ---------------------------------------------------------------------------

  const RAKUN_VARIANTS = {
    abu: {
      name: 'Bandit', desc: 'Rakun abu-abu bertopeng, hobi ngorek tong sampah',
      fur: R(['#D9D7D3', '#BBB8B3', '#9C9893', '#7B7772', '#5A5651'], '#24211E'),
      belly: R(['#F2F0EC', '#E0DDD8', '#C9C5BF', '#AAA59E', '#88827B'], '#3A3632'),
      mask: R(['#5C565A', '#443F43', '#332F33', '#252125', '#191619'], '#0C0A0C'),
    },
    coklat: {
      name: 'Tempe', desc: 'Rakun coklat kemerahan',
      fur: R(['#EED2AA', '#D6B084', '#B88E62', '#936B46', '#6C4C30'], '#2E1C10'),
      belly: R(['#FFF4E2', '#F2E2C8', '#DECAA8', '#BFA886', '#9A8466'], '#4A3420'),
      mask: R(['#6A4E3E', '#523A2E', '#3E2C22', '#2E2018', '#201610'], '#120A06'),
    },
  };
  const RAKUN_EXTRA = {
    rwhite: R(['#FFFFFF', '#F7F6F3', '#E8E5E0', '#CFCAC3', '#ABA59D'], '#3A3632'),
    rnose: R(['#5A5258', '#3C363C', '#2A262A', '#1E1A1E', '#141114'], '#0A080A'),
    can: R(['#E4EEEA', '#C2D2CC', '#9AB0A8', '#738C84', '#536A62'], '#22302C'),
    canIn: R(['#5A6A66', '#46544F', '#36423E', '#28322F', '#1C2422'], '#101614'),
    candy: R(['#FFF0F8', '#FFD2EA', '#FFAED6', '#F088BC', '#C8669A'], '#7A2A54'),
    water: CAT_EXTRA.water,
    cookie: R(['#FFF0C8', '#F8DCA0', '#E8BE78', '#C89A58', '#9A7040'], '#4A2C10'),
    choc: R(['#7A5040', '#5E3A2C', '#46281E', '#341C14', '#24120C'], '#140804'),
    peel: R(['#FFF6B0', '#FFE878', '#F2CC48', '#CFA530', '#9E7A1E'], '#4A3A08'),
    dust: BASE_MATS.dust,
  };
  function rakunMats(v) {
    const V = RAKUN_VARIANTS[v] || RAKUN_VARIANTS.abu;
    return Object.assign({}, BASE_MATS, RAKUN_EXTRA, {
      fur: V.fur, cheek: V.fur, belly: V.belly, mask: V.mask, ring: V.mask, hand: V.mask,
      white: RAKUN_EXTRA.rwhite, nose: RAKUN_EXTRA.rnose,
    });
  }
  // Elips miring di koordinat kepala ternormalisasi (dipakai untuk topeng & alis putih).
  const inEll = (u, v, cu, cv, ru, rv, a) => {
    const c = cos(a), s = sin(a), du = u - cu, dv = v - cv;
    return ((du * c + dv * s) / ru) ** 2 + ((-du * s + dv * c) / rv) ** 2 < 1;
  };
  // Telinga rakun: segitiga tumpul, pinggir putih, dalam gelap.
  const RAKUN_EAR = [[-4.4, 3], [3.6, 3], [2.4, -2.6], [0.2, -5.4], [-2.4, -3.6]];
  const rakunEar = (h, cx, cy, ang, dark) => {
    const { Pg, hw } = h;
    const pts = (k, dy) => RAKUN_EAR.map(([x, y]) => { const r = rot2(x * k, y * k + dy, ang); return hw(cx + r[0], cy + r[1]); });
    return [Pg(pts(1, 0), 'white', { dark }), Pg(pts(0.58, 0.9), 'mask', { dark, clip: true })];
  };

  const rakunShape = {
    label: 'Rakun', desc: 'Rakun bertopeng, ekor belang tebal, tangan gelap',
    mats: rakunMats,
    body: { rx: 14, ry: 10.5, pw: 2.2, dx: 2 }, chest: null,
    head: { at: [12, -14], rx: 15, ry: 12.5, pw: 2.0 },
    muzzle: { c: [5, 6.2], rx: 5.6, ry: 3.8, mat: 'white' }, nose: { c: [6.5, 3.6], rx: 2.3, ry: 1.5, mat: 'nose' },
    eyes: [[-4.5, 0], [9, 0]], eyeOpen: 'panda', mouthAt: [5, 4.8], blushAt: [[-11, 6], [13, 7]], blush: false,
    eyeSwap: { happy: 'pHappy', closed: 'pClosed', blink: 'pBlink', half: 'pHalf', sqL: 'pSqL', sqR: 'pSqR', dizzy: 'pDizzy' },
    hips: { fn: [8.5, 5.5], ff: [11, 4], bn: [-7.5, 5.5], bf: [-5, 4] }, leg: { rx: 3.6, paw: [4, 2.4] },
    thigh: { c: [-8, 3], r: [5.8, 5.8] },
    legMat: () => (u, v) => (v > 0.1 ? 'hand' : 'fur'), pawMat: 'hand',
    bodyMat: (u, v) => (v > 0.5 - 0.9 * max(0, u - 0.25) + 0.07 * sin(u * 21) ? 'belly' : 'fur'),
    thighMat: (u, v) => (v > 0.55 ? 'hand' : 'fur'),
    headMat: (u, v) => {
      // topeng hitam di sekitar mata (ujung luar turun), alis putih di atasnya
      if (inEll(u, v, -0.33, 0.06, 0.4, 0.27, 0.35)) return 'mask';
      if (inEll(u, v, 0.62, 0.06, 0.34, 0.26, -0.3)) return 'mask';
      if (inEll(u, v, -0.3, -0.38, 0.3, 0.11, 0.2)) return 'white';
      if (inEll(u, v, 0.6, -0.36, 0.26, 0.1, -0.2)) return 'white';
      // garis gelap di tengah dahi turun ke pangkal hidung
      if (abs(u - 0.16) < 0.065 && v < 0.12 && v > -0.95) return 'mask';
      if (v > 0.34 + 0.05 * sin(u * 15)) return 'white';
      return 'fur';
    },
    tailPrims: (h) => {
      // Ekor tebal bergelang gelap, ujung hitam.
      const { E, bw, o } = h;
      const out = [];
      let p = bw(-12.5, -1.5);
      const sit = o.mode === 'sit', lie = o.mode === 'lie';
      let ang = (sit ? PI * 0.86 : lie ? PI * 1.12 : PI * 1.2) + o.tilt - (o.tail - 0.7) * 0.55;
      const curl = sit ? -1.1 : lie ? 0.9 : 0.5;
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const r = lerp(3.6, 2.8, t) + (i === n - 1 ? -0.3 : 0);
        out.push(E(p, r + 0.3, r, ang, i === n - 1 || i % 2 === 1 ? 'ring' : 'fur', { fuzz: 0.12 }));
        ang += curl / n;
        p = [p[0] + cos(ang) * 2.2, p[1] + sin(ang) * 2.2];
        if (p[1] > GY - 2) p[1] = GY - 2;
      }
      return out;
    },
    earsPrims: (h) => {
      const { o } = h;
      return [...rakunEar(h, -10.5, -9.5, -0.35 + o.earL, 1), ...rakunEar(h, 5, -11.5, 0.2 + o.earR, 0)];
    },
    decor: (T, h) => {
      // kumis tipis putih di samping moncong
      const Rr = h.P(h.hw(11, 6.5));
      for (const [dx, dy] of [[0, 0], [1, 0], [2, -1], [0, 2], [1, 2], [2, 3]]) put(T, round(Rr[0]) + dx, round(Rr[1]) + dy, '#F4F2EE');
    },
  };

  Object.assign(FX, {
    peel: { map: ['y...y', 'yy.yy', '.yyy.', '.yYy.', '..y..'], pal: { y: '#FFE060', Y: '#B88A20' }, line: '#5A4208' },
    soda: { map: ['ss', 'rr', 'rw', 'rr', 'ss'], pal: { r: '#E84A44', w: '#FFFFFF', s: '#C8CCD2' }, line: '#4A0E10' },
    fishbone: { map: ['b..b.b.b..', '.bbbbbbbbb', 'b..b.b.b..'], pal: { b: '#F4F0E6' }, line: '#6A6050' },
    paperBall: { map: ['.pp.', 'pPpp', 'ppPp', '.pp.'], pal: { p: '#FFFFFF', P: '#C8C2B8' }, line: '#5A5248' },
  });

  // Tong sampah (koordinat kanvas). cx = tengah, gy = lantai, part: 'back' (lubang gelap) | 'front' | 'all'.
  const BIN = { hw: 12, ht: 24 };
  const binPrims = (cx, gy, part) => {
    const top = gy - BIN.ht;
    const out = [];
    if (part !== 'front') {
      out.push({ kind: 'ell', cx, cy: top, rx: BIN.hw + 1.5, ry: 2.6, a: 0, mat: 'can' });
      out.push({ kind: 'ell', cx, cy: top - 0.3, rx: BIN.hw - 0.2, ry: 1.6, a: 0, mat: 'canIn', clip: true, tone: 2 });
    }
    if (part !== 'back') {
      out.push({ kind: 'poly', pts: [[cx - BIN.hw, top + 1], [cx + BIN.hw, top + 1], [cx + BIN.hw - 1.5, gy], [cx - BIN.hw + 1.5, gy]], mat: 'can', pw: 4 });
      for (const dx of [-6, 0, 6]) out.push({ kind: 'ell', cx: cx + dx, cy: top + 12, rx: 0.6, ry: 8.5, a: 0, mat: 'can', clip: true, tone: 3 });
      // bibir depan tong
      out.push({ kind: 'ell', cx, cy: top + 1.6, rx: BIN.hw + 1.5, ry: 1.2, a: 0, mat: 'can', maxY: top + 3 });
    }
    return out;
  };
  const lidPrims = (cx, cy, a) => [
    { kind: 'ell', cx, cy, rx: BIN.hw + 2, ry: 2.4, a, mat: 'can' },
    { kind: 'ell', cx: cx + sin(a) * 2.6, cy: cy - cos(a) * 2.6, rx: 2.6, ry: 1.3, a, mat: 'can', tone: 3 },
  ];
  // Sampah yang beterbangan keluar tong: [fx, frame mulai, x mendarat, naik].
  // Pose nyelam: badan tegak (kepala di bawah) dengan pusat badan sedikit di atas bibir tong.
  const DIVE = { rot: 2.0, gx: 53, gy: -17 };
  const TRASH = [['soda', 18, 104, 16], ['fishbone', 22, 46, 22], ['paperBall', 26, 108, 12], ['paperBall', 29, 52, 18]];

  const RAKUN_ANIMS = {
    sampah: {
      label: 'Ngorek tong sampah', note: 'Tong sampah muncul, tutupnya disingkirkan, nyelam kepala duluan, sampah beterbangan, nongol lagi pakai kulit pisang', weird: true,
      frames: 48, fps: 8, w: 120, h: 88, ox: 0, oy: 24,
      frame: (f) => {
        const ox = 0, oy = 24, G = oy + GY;
        const bx = 80;
        const ops = [];
        const drop = f < 3 ? (3 - f) * 9 : 0;
        const inside = f >= 14 && f < 38;
        // tutup tong: di atas tong sampai disenggol (f10), terbang ke kanan, tergeletak di lantai
        let lid;
        if (f < 10) lid = lidPrims(bx, G - BIN.ht - 1.5 - drop, 0);
        else if (f < 14) { const t = (f - 10) / 4; lid = lidPrims(lerp(bx, bx + 22, t), lerp(G - BIN.ht - 2, G - 2, t) - sin(t * PI) * 12, t * 2.6); }
        else lid = lidPrims(bx + 23, G - 2.2, 0);
        let o;
        if (f < 4) {
          o = { eyes: f >= 2 ? 'wide' : 'open', look: [1, 0], tail: 0.7, earL: f >= 2 ? -0.2 : 0, earR: f >= 2 ? 0.2 : 0 };
        } else if (f < 8) {
          o = { gx: (f - 4) * 2, ht: 0.12, eyes: 'half', look: [1, 0], mouth: 'o', tail: wag(f, 2.2, 0.3), legs: { fn: { a: 0.2 * sin(f * 2) }, bf: { a: -0.2 * sin(f * 2) } },
            fx: (T, h) => { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'sparkleS', q[0] + 20, q[1] - 6 - (f % 2)); } };
        } else if (f < 12) {
          // berdiri dengan kaki belakang, tangan di bibir tong
          o = { gx: 10, tilt: -0.55, by: -1, ht: 0.25, eyes: 'open', look: [1, 1], mouth: f >= 10 ? 'open' : 'o', tail: 1.0,
            legs: { fn: { a: -1.55, len: 10 }, ff: { a: -1.45, len: 10 } } };
        } else if (f < 16) {
          // nyelam: berputar kepala ke bawah, melompat masuk
          // f13 masih melayang di atas tong; f14 sudah hampir tegak supaya badan pas di lubang tong
          const t = [0, 0.5, 0.93, 1][f - 12];
          o = { rot: DIVE.rot * t, gx: round(lerp(10, DIVE.gx, t)), gy: round(lerp(0, DIVE.gy, t) - [0, 18, 2, 0][f - 12]), eyes: 'closed', mouth: 'o', tail: 1.2,
            legs: { fn: { a: -1.5, len: 9 }, ff: { a: -1.4, len: 9 }, bn: { a: lerp(0.6, 1.5, t), len: 8 }, bf: { a: lerp(0.5, 1.4, t), len: 8 } } };
        } else if (f < 32) {
          // di dalam tong: cuma bokong, kaki belakang & ekor yang kelihatan, goyang-goyang
          const k = f - 16, kick = sin(k * 1.7);
          // badan tegak lurus kepala di bawah, jadi penampangnya di bibir tong lebih sempit dari lubang tong
          o = { rot: DIVE.rot + 0.07 * sin(k * 1.1), gx: DIVE.gx, gy: DIVE.gy + (k % 4 < 2 ? 0 : 1), eyes: 'closed', tail: 0.9 + 0.5 * sin(k * 1.3),
            legs: { fn: { a: -1.5, len: 6 }, ff: { a: -1.4, len: 6 }, bn: { a: 1.5 + 0.45 * kick, len: 8 }, bf: { a: 1.5 - 0.45 * kick, len: 8 } } };
        } else if (f < 38) {
          // nongol tegak dari dalam tong, kepala pakai kulit pisang
          const k = f - 32;
          // badan diputar tegak di dalam tong, kepala diputar balik supaya wajah tetap lurus;
          // pusat kepala 7 piksel di atas bibir, jadi dagu pas di bibir dan kepala tidak terpotong
          const up = [4, 1, 0, 0, 0, 0][k];
          o = { rot: -0.72, gx: 51, gy: 3 + up, ht: 0.68 + 0.06 * sin(k * 1.5), eyes: k < 2 ? 'wide' : 'happy', mouth: 'open', blush: k >= 2, tail: null,
            legs: { fn: { a: -0.4, len: 9 }, ff: { a: -0.2, len: 9 } } };
        } else {
          // loncat keluar, balik ke tempat semula, bangga
          const t = clamp01((f - 38) / 4);
          const air = f < 42;
          o = air
            ? { gx: round(lerp(48, 0, ease(t))), gy: -round(lerp(22, 0, t) + sin(t * PI) * 12), eyes: 'happy', mouth: 'open', tail: 1.1,
                legs: { fn: { a: -0.8, len: 7 }, ff: { a: -0.7, len: 7 }, bn: { a: 0.8, len: 7 }, bf: { a: 0.7, len: 7 } } }
            : Object.assign({}, SIT, { eyes: 'happy', mouth: 'smile', blush: true, tail: wag(f, 2, 0.3, 0.7) });
        }
        const peelOn = f >= 32;
        const userFx = o.fx;
        o.fx = (T, h) => {
          if (userFx) userFx(T, h);
          if (peelOn) { const q = h.X.pt(h.Hc[0], h.Hc[1]); fx(T, 'peel', q[0] + 1, q[1] - 14); }
          if (f >= 44) { const q = h.X.pt(h.H[0], h.H[1]); fx(T, f % 2 ? 'sparkle' : 'sparkleS', q[0] + 18, q[1] - 12); }
        };
        // urutan lapisan: tong di belakang rakun, kecuali saat rakun di dalam tong.
        // Saat di dalam, bagian rakun di bawah bibir tong dihapus (masuk ke dalam tong).
        if (inside) ops.push({ layer: { group: 'bin', prims: binPrims(bx, G - drop, 'back') } });
        else ops.push({ layer: { group: 'bin', prims: binPrims(bx, G - drop, 'all') } });
        ops.push({ corgi: pose(o) });
        if (inside) {
          // hapus bagian yang sudah lewat bibir depan tong (mengikuti lengkung elips bibir)
          const top = G - BIN.ht, rw = BIN.hw + 1.5;
          ops.push({ paint: (T) => {
            for (let x = 0; x < T.w; x++) {
              const u = (x + 0.5 - bx) / rw;
              // di luar lubang: waktu nyelam semua yang lebih rendah dari 6 piksel di atas bibir dihapus
              // (ubun-ubun & telinga yang sudah di dalam tong); waktu nongol pipi boleh menutupi bibir
              const yb = abs(u) < 1 ? top + 2.6 * Math.sqrt(1 - u * u) : f < 32 ? top - 6 : top + 3;
              for (let y = Math.ceil(yb); y < T.h; y++) T.color[y * T.w + x] = null;
            }
          } });
          ops.push({ layer: { group: 'binF', prims: binPrims(bx, G, 'front') } });
          // waktu nongol, kedua tangan memegang bibir tong
          if (f >= 33) ops.push({ layer: { group: 'grip', prims: [
            { kind: 'ell', cx: bx - 10.5, cy: G - BIN.ht + 1, rx: 2.6, ry: 1.9, a: 0.2, mat: 'hand' },
            { kind: 'ell', cx: bx + 10.5, cy: G - BIN.ht + 1, rx: 2.6, ry: 1.9, a: -0.2, mat: 'hand' },
          ] } });
        }
        ops.push({ layer: { group: 'lid', prims: lid } });
        if (f === 3) ops.push({ layer: { group: 'poof', prims: puff(bx, G - 1, 7, 'dust', 4, 6) } });
        if (f >= 13 && f < 16) ops.push({ fx: 'bang', x: bx + 4, y: G - BIN.ht - 16 });
        // sampah beterbangan keluar lalu tergeletak di lantai
        for (const [name, start, tx, hgt] of TRASH) {
          if (f < start) continue;
          const t = clamp01((f - start) / 5);
          const x = lerp(bx, tx, t), y = lerp(G - BIN.ht - 2, G - 3, t) - sin(t * PI) * hgt;
          ops.push({ fx: name, x: round(x), y: round(y) });
        }
        if (inside && f >= 17 && f < 32 && f % 3 === 0) ops.push({ layer: { group: 'dust', prims: puff(bx + (f % 2 ? 6 : -6), G - BIN.ht - 3, 3, 'dust', f, 4) } });
        return ops;
      },
    },
    cuci: {
      label: 'Nyuci permen kapas', note: 'Permen kapas dicuci dulu sebelum dimakan... larut, tangannya kosong, sedih', weird: true,
      frames: 44, fps: 8, w: 88, h: 64, ox: 0, oy: 0,
      frame: (f) => {
        const ops = [];
        const wx = 66;
        ops.push({ layer: { group: 'tub', prims: [
          { kind: 'ell', cx: wx, cy: GY - 2.5, rx: 11, ry: 4.2, a: 0, mat: 'bowl', pw: 3 },
          { kind: 'ell', cx: wx, cy: GY - 5.4, rx: 9.6, ry: 1.7, a: 0, mat: 'water', clip: true },
        ] } });
        // posisi tangan (koordinat kotak) & ukuran permen
        const HOLD = [55, 43], WASH = [63, 52];
        let cc, r;
        if (f < 8) { cc = HOLD; r = 5.6; }
        else if (f < 12) { const t = ease((f - 8) / 3); cc = [lerp(HOLD[0], WASH[0], t), lerp(HOLD[1], WASH[1], t)]; r = 5.6; }
        else if (f < 28) { const k = f - 12; cc = [WASH[0] + (k % 2 ? 1.5 : -1.5), WASH[1] + (k % 4 < 2 ? 0 : 0.6)]; r = lerp(5.6, 0, clamp01(k / 15)); }
        else { const t = ease(clamp01((f - 28) / 3)); cc = [lerp(WASH[0], HOLD[0], t), lerp(WASH[1], HOLD[1], t)]; r = 0; }
        const scrub = f >= 12 && f < 28;
        let o;
        if (f < 8) o = { eyes: 'happy', mouth: 'smile', blush: true, tail: wag(f, 2, 0.3, 0.7), ht: -0.05 };
        else if (f < 28) o = { eyes: scrub && f % 6 === 3 ? 'half' : 'open', look: [1, 1], mouth: scrub ? (f % 4 < 2 ? 'flat' : 'chew') : 'smile', ht: 0.12, tail: 0.6 };
        else if (f < 36) o = { eyes: 'wide', look: [1, 1], mouth: 'o', ht: 0.15, tail: 0.5, earL: -0.2, earR: 0.2 };
        else o = { eyes: 'half', look: [1, 1], mouth: 'wavy', brows: 'worried', ht: 0.18, tail: 0.3, earL: -0.35, earR: 0.35 };
        o = Object.assign({}, SIT, o, {
          legs: Object.assign({}, SIT.legs, { fn: { a: -1.0, len: 9 }, ff: { a: -0.9, len: 9 } }),
          layers: {
            top: (h) => {
              const prims = [];
              // permen kapas di atas, kedua telapak memegang dari bawah
              if (r > 0.4) prims.push(h.E([cc[0], cc[1] - r * 0.55], r * 1.15, r, 0, 'candy', { fuzz: 0.3 }));
              const gap = max(r * 0.55, 1.4);
              prims.push(h.E([cc[0] - gap, cc[1] + 1], 2.2, 1.9, 0.3, 'hand'), h.E([cc[0] + gap, cc[1] + 1.2], 2.2, 1.9, -0.3, 'hand'));
              return [{ group: 'hands', prims }];
            },
          },
          fx: (T, h) => {
            const q = h.X.pt(h.Hc[0], h.Hc[1]);
            if (f < 8 && f % 4 < 2) fx(T, 'sparkleS', q[0] + 22, q[1] - 6);
            if (f >= 30 && f < 36) fx(T, 'question', q[0] + 4, q[1] - 22 - (f % 2));
            if (f >= 37) fx(T, 'drop', q[0] - 6, q[1] + 3 + (f - 37));
          },
        });
        ops.push({ corgi: pose(o) });
        if (scrub && f % 2 === 0) {
          ops.push({ fx: 'drop', x: wx - 9 - (f % 3), y: GY - 9 - (f % 4) });
          ops.push({ fx: 'drop', x: wx + 9 + (f % 3), y: GY - 8 - ((f + 2) % 4) });
        }
        return ops;
      },
    },
    ngendap: {
      label: 'Mengendap-endap', note: 'Jinjit pelan-pelan nyolong kue, ketahuan kamu, mematung... lalu mundur cepat sambil gigit kuenya', weird: true,
      frames: 40, fps: 8, w: 112, h: 72, ox: 8, oy: 8,
      frame: (f) => {
        const ox = 8, oy = 8;
        const ops = [];
        const D = 26;
        const has = f >= 18;
        if (!has) ops.push({ layer: { group: 'cookie', prims: [
          { kind: 'ell', cx: ox + 79, cy: oy + GY - 2, rx: 3.6, ry: 2, a: 0, mat: 'cookie', pw: 3 },
          { kind: 'ell', cx: ox + 78, cy: oy + GY - 2.6, rx: 0.7, ry: 0.5, a: 0, mat: 'choc', tone: 1 },
          { kind: 'ell', cx: ox + 80.5, cy: oy + GY - 1.6, rx: 0.7, ry: 0.5, a: 0, mat: 'choc', tone: 1 },
        ] } });
        let o;
        const tip = (ph, amp) => ({
          fn: { a: 0.35 * sin(ph), plant: true, lift: max(0, cos(ph)) * amp }, bf: { a: 0.35 * sin(ph), plant: true, lift: max(0, cos(ph)) * amp },
          ff: { a: -0.35 * sin(ph), plant: true, lift: max(0, -cos(ph)) * amp }, bn: { a: -0.35 * sin(ph), plant: true, lift: max(0, -cos(ph)) * amp },
        });
        if (f < 16) {
          const ph = (f / 8) * TAU;
          o = { gx: round(D * f / 15), by: 1.5, hy: 2, eyes: 'half', look: [f % 8 < 4 ? -1 : 1, 0], brows: 'angry', mouth: 'flat', tail: 0.35,
            legs: tip(ph, 3.5), gy: -round(abs(sin(ph)) * 1.5),
            fx: (T, h) => { if (f % 8 >= 4) { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sweat', q[0] - 16, q[1] - 2); } } };
        } else if (f < 18) {
          o = { gx: D, hy: 8, ht: 0.38, eyes: 'half', look: [1, 1], mouth: 'open', tail: 0.5 };
        } else if (f < 22) {
          o = { gx: D, eyes: 'wide', look: [0, 0], mouth: 'flat', earL: -0.25, earR: 0.25, tail: 0.9,
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'bang', q[0] + 2, q[1] - 22 - (f % 2)); } };
        } else if (f < 30) {
          o = { gx: D, eyes: f === 26 ? 'blink' : 'wide', look: [0, 0], mouth: 'flat', earL: -0.25, earR: 0.25, tail: 0.9,
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sweat', q[0] - 16, q[1] - 2 + ((f - 22) >> 1)); } };
        } else if (f < 38) {
          // mundur cepat (masih menghadap kanan)
          const t = (f - 30) / 7, ph = f * 1.6;
          o = { gx: round(D * (1 - ease(t))), gy: -round(abs(sin(ph)) * 2), eyes: 'sq', mouth: 'flat', earL: -0.4, earR: 0.4, tail: 0.2,
            legs: { fn: { a: 0.7 * sin(ph), plant: false, len: 7 }, ff: { a: -0.7 * sin(ph), len: 7 }, bn: { a: -0.7 * sin(ph), len: 7 }, bf: { a: 0.7 * sin(ph), len: 7 } },
            fx: (T) => { fx(T, 'dash', ox + 62 + round(D * (1 - ease(t))), oy + 30); } };
        } else {
          o = { eyes: 'half', look: [0, 0], mouth: 'smile', tail: wag(f, 3, 0.3, 0.8),
            fx: (T, h) => { const q = h.X.pt(h.H[0], h.H[1]); fx(T, 'sparkle', q[0] + 18, q[1] - 12 + (f % 2)); } };
        }
        if (has) {
          o.layers = { top: (h) => [{ group: 'cookie', prims: [
            h.E(h.hw(11, 9.5), 3.6, 3.4, 0, 'cookie', { pw: 3 }),
            h.E(h.hw(10, 8.5), 0.8, 0.7, 0, 'choc', { tone: 0 }), h.E(h.hw(12.5, 10.5), 0.8, 0.7, 0, 'choc', { tone: 0 }), h.E(h.hw(9.8, 11), 0.6, 0.6, 0, 'choc', { tone: 0 }),
          ] }] };
          if (o.mouth === 'smile' || o.mouth === 'open') o.mouth = 'flat';
        }
        ops.push({ corgi: pose(o) });
        return ops;
      },
    },
  };

  C.registerSpecies({
    id: 'rakun', label: 'Rakun', shape: 'rakun', shapeDef: rakunShape,
    variants: RAKUN_VARIANTS, basic: C.BASIC, weird: Object.keys(RAKUN_ANIMS), anims: RAKUN_ANIMS,
    say: { sampah: 'Treasure!', cuci: '...where did it go?', ngendap: 'You saw nothing.' },
  });

  return { CAT_VARIANTS, CAPY_VARIANTS, DINO_VARIANTS, PANDA_VARIANTS, RAKUN_VARIANTS };
});
