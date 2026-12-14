/*
 * Virtual Pet — gaya "kartun halus" (vektor).
 *
 * Hewan digambar langsung dengan path Canvas 2D: bentuk bulat, garis tepi
 * tebal, bayangan lembut. Animasi berupa fungsi waktu (bukan frame), jadi
 * gerakannya mulus dengan squash & stretch.
 *
 * Koordinat: kotak 100×100 unit, titik (0,0) = tengah bawah (telapak kaki),
 * y ke atas bernilai negatif. Hewan menghadap kanan; menghadap kiri = dicerminkan.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.VectorPets = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const LW = 2.4; // tebal garis tepi (unit)
  const FX_INK = '#3A2630';

  // ---------------------------------------------------------------------------
  // Alat gambar
  // ---------------------------------------------------------------------------

  function ell(g, cx, cy, rx, ry, rot) {
    g.beginPath();
    g.ellipse(cx, cy, Math.max(rx, 0.01), Math.max(ry, 0.01), rot || 0, 0, TAU);
  }
  function fill(g, c) { g.fillStyle = c; g.fill(); }
  function stroke(g, c, w) { g.strokeStyle = c; g.lineWidth = w || LW; g.stroke(); }
  function blob(g, x, y, rx, ry, fillC, ol, rot, lw) {
    ell(g, x, y, rx, ry, rot);
    if (fillC) fill(g, fillC);
    if (ol) stroke(g, ol, lw);
  }
  function clipped(g, pathFn, drawFn) {
    g.save();
    pathFn();
    g.clip();
    drawFn();
    g.restore();
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  // ---------------------------------------------------------------------------
  // Wajah
  // ---------------------------------------------------------------------------

  function eye(g, P, C, x, y, isLeft, style) {
    g.lineCap = 'round';
    const st = P.eyes;
    if (st === 'open') {
      const small = style === 'calm'; // capybara: mata kecil yang kalem
      const rx = small ? 2.5 : 3.3;
      const ry = small ? 2.9 : 4.2;
      const open = 1 - P.blink;
      if (open < 0.3) {
        g.strokeStyle = C.eye;
        g.lineWidth = 1.8;
        g.beginPath();
        g.moveTo(x - 3, y + 0.8);
        g.lineTo(x + 3, y + 0.8);
        g.stroke();
        return;
      }
      blob(g, x, y + (1 - open) * 2, rx, ry * open, C.eye);
      if (open > 0.6) {
        blob(g, x - rx * 0.33, y - ry * 0.36, rx * 0.4, ry * 0.33, '#FFFFFF');
        blob(g, x + rx * 0.4, y + ry * 0.4, rx * 0.18, rx * 0.18, '#FFFFFF');
      }
      return;
    }
    g.strokeStyle = C.eye;
    g.lineWidth = 1.9;
    g.beginPath();
    if (st === 'closed') {
      g.moveTo(x - 3, y + 0.8);
      g.lineTo(x + 3, y + 0.8);
    } else if (st === 'happy') {
      g.arc(x, y + 2.4, 3.3, Math.PI * 1.12, Math.PI * 1.88);
    } else if (st === 'sleep') {
      g.arc(x, y - 1.4, 3.3, Math.PI * 0.12, Math.PI * 0.88);
    } else if (st === 'squeeze') {
      const d = isLeft ? 1 : -1;
      g.moveTo(x - 2.4 * d, y - 3);
      g.lineTo(x + 2.2 * d, y);
      g.lineTo(x - 2.4 * d, y + 3);
    }
    g.stroke();
  }

  function nose(g, C, F) {
    const [x, y] = F.nose;
    if (F.noseKind === 'cat') {
      g.beginPath();
      g.moveTo(x - 2.4, y - 1);
      g.quadraticCurveTo(x, y - 2.1, x + 2.4, y - 1);
      g.quadraticCurveTo(x + 1, y + 1.9, x, y + 2);
      g.quadraticCurveTo(x - 1, y + 1.9, x - 2.4, y - 1);
      fill(g, C.nose);
    } else if (F.noseKind === 'dog') {
      blob(g, x, y, 3.4, 2.4, C.nose);
      blob(g, x - 1.1, y - 0.9, 1.1, 0.6, 'rgba(255,255,255,.7)');
    } else if (F.noseKind === 'rabbit') {
      blob(g, x, y, 2, 1.4, C.nose);
    }
  }

  function mouth(g, P, C, F) {
    const at = F.mouthAt || [F.nose[0], F.mouthY];
    const kind = P.mouth || F.mouthKind;
    const [mx, my] = at;
    g.lineCap = 'round';
    if (kind === 'w') {
      const r = F.mouthR || 1.9;
      g.strokeStyle = C.ol;
      g.lineWidth = 1.3;
      g.beginPath();
      g.moveTo(mx, F.nose[1] + 1.8);
      g.lineTo(mx, my);
      g.stroke();
      g.beginPath();
      g.arc(mx - r, my, r, 0, Math.PI);
      g.stroke();
      g.beginPath();
      g.arc(mx + r, my, r, 0, Math.PI);
      g.stroke();
    } else if (kind === 'open' || kind === 'tongue') {
      const path = () => ell(g, mx, my + 2, 2.9, 2.7);
      path();
      fill(g, '#7A2E3A');
      clipped(g, path, () => blob(g, mx, my + 4.2, 2.5, 1.7, '#F47C93'));
      if (kind === 'tongue') {
        g.beginPath();
        g.roundRect(mx - 2, my + 3.2, 4, 4.8, 2);
        fill(g, '#F47C93');
        stroke(g, C.ol, 1.1);
      }
    } else if (kind === 'small') {
      blob(g, mx, my + 1.5, 1.5, 1.7, '#7A2E3A');
    }
  }

  function face(g, P, C, F) {
    if (P.blush) for (const [x, y] of F.blush) blob(g, x, y, 3.5, 2.1, 'rgba(255,110,145,.42)');
    F.eyes.forEach(([x, y], i) => eye(g, P, C, x, y, i === 0, F.eyeStyle));
    nose(g, C, F);
    mouth(g, P, C, F);
  }

  function catEar(g, s) {
    const tx = 1.6 * s;
    g.beginPath();
    g.moveTo(-6.5, 5);
    g.quadraticCurveTo(-4, -3, tx - 1.5, -10.5);
    g.quadraticCurveTo(tx, -12.8, tx + 1.5, -10.5);
    g.quadraticCurveTo(4, -3, 6.5, 5);
    g.closePath();
  }

  // ---------------------------------------------------------------------------
  // Hewan
  // ---------------------------------------------------------------------------

  const SPECIES = {
    cat: {
      name: 'Kucing',
      C: { body: '#F4A748', dark: '#D9812C', belly: '#FFF3E2', pink: '#F7A1B5', nose: '#E46F8C', ol: '#4A2A1C', eye: '#2A1912' },
      gait: 'walk',
      body: { cx: -4, cy: -20, rx: 20, ry: 12.5 },
      legs: { y: -13, len: 13, w: 7.5, x: { bn: -14, bf: -10, fn: 6, ff: 10 }, paw: 'belly' },
      head: [13, -42],
      sit: { kind: 'sit', head: [6, -41], tailBase: [-15, -4] },
      lie: { kind: 'lie', head: [13, -20], tailBase: [-24, -5] },
      tail: { base: [-21, -26], w: 5.6, up: [-7, -4, -10, -16, -4, -23], rest: [-5, 4, -12, 5, -19, 0], tip: 'dark' },
      eat: { dx: 4, dy: 17, bowlX: 20 },
      shadow: 22,
      marks(g, C, b) {
        g.strokeStyle = C.dark;
        g.lineWidth = 2.1;
        g.lineCap = 'round';
        for (const x of [b.cx - 10, b.cx - 4, b.cx + 2]) {
          g.beginPath();
          g.moveTo(x, b.cy - b.ry);
          g.quadraticCurveTo(x + 1.6, b.cy - b.ry + 3.5, x + 0.6, b.cy - b.ry + 6.5);
          g.stroke();
        }
      },
      drawHead(g, P, C) {
        for (const s of [-1, 1]) {
          g.save();
          g.translate(s * 9.5, -9.5);
          g.rotate(s * (0.16 + (P.ear || 0)));
          catEar(g, s);
          fill(g, C.body);
          stroke(g, C.ol);
          g.save();
          g.translate(0, 1.8);
          g.scale(0.52, 0.52);
          catEar(g, s);
          fill(g, C.pink);
          g.restore();
          g.restore();
        }
        const head = () => ell(g, 0, 0, 17.5, 15);
        head();
        fill(g, C.body);
        clipped(g, head, () => {
          blob(g, -6, -8, 9, 4.5, 'rgba(255,255,255,.22)', null, -0.35);
          g.strokeStyle = C.dark;
          g.lineWidth = 1.8;
          g.lineCap = 'round';
          for (const [x0, x1] of [[-4.6, -3.8], [0, 0], [4.6, 3.8]]) {
            g.beginPath();
            g.moveTo(x0, -15.5);
            g.lineTo(x1, -10.8);
            g.stroke();
          }
          blob(g, 0, 7.5, 9.5, 6.5, C.belly);
        });
        head();
        stroke(g, C.ol);
        face(g, P, C, {
          eyes: [[-7, -1.5], [7, -1.5]], nose: [0, 3.4], noseKind: 'cat',
          mouthY: 5.4, mouthKind: 'w', mouthR: 1.9, blush: [[-11.5, 4.8], [11.5, 4.8]],
        });
      },
    },

    dog: {
      name: 'Anjing',
      C: {
        body: '#FBF2E4', dark: '#E3CFB4', belly: '#FFFFFF', ear: '#9A5C33', patch: '#C98A55',
        nose: '#3A2620', ol: '#3E2A20', eye: '#2A1C15',
      },
      gait: 'walk',
      happyMouth: 'tongue',
      body: { cx: -4, cy: -20, rx: 20, ry: 12.5 },
      legs: { y: -13, len: 13, w: 7.5, x: { bn: -14, bf: -10, fn: 6, ff: 10 }, paw: null },
      head: [12, -42],
      sit: { kind: 'sit', head: [5, -41], tailBase: [-15, -4] },
      lie: { kind: 'lie', head: [12, -20], tailBase: [-24, -5] },
      tail: { base: [-21, -27], w: 5.2, up: [-5, -3, -8, -10, -4, -15], rest: [-4, 3, -9, 4, -14, 1] },
      eat: { dx: 4, dy: 17, bowlX: 19 },
      shadow: 22,
      marks(g, C, b) {
        blob(g, b.cx - 3, b.cy - b.ry + 2.5, 7.5, 5, C.patch, null, 0.15);
      },
      drawHead(g, P, C) {
        const head = () => ell(g, 0, 0, 17, 15.5);
        head();
        fill(g, C.body);
        clipped(g, head, () => {
          blob(g, -6, -8.5, 9, 4.5, 'rgba(255,255,255,.5)', null, -0.35);
          blob(g, 7.6, -2.6, 6.8, 6.4, C.patch, null, 0.2);
          blob(g, 0, 7.5, 10, 7, C.belly);
        });
        head();
        stroke(g, C.ol);
        for (const s of [-1, 1]) {
          g.save();
          g.translate(s * 14.2, -8.5);
          g.rotate(s * (-0.2 - (P.ear || 0)));
          blob(g, 0, 8.5, 6, 11, C.ear, C.ol);
          g.restore();
        }
        face(g, P, C, {
          eyes: [[-7, -1.5], [7.6, -1.5]], nose: [0, 3.2], noseKind: 'dog',
          mouthY: 6.2, mouthKind: 'w', mouthR: 2.1, blush: [[-10, 5.8], [10.5, 5.8]],
        });
      },
    },

    capybara: {
      name: 'Capybara',
      C: {
        body: '#B98250', dark: '#94603A', belly: '#C99466', muzzle: '#A06C44', nose: '#4A2E1C',
        ol: '#3A2416', eye: '#24160E', yuzu: '#FFB833', yuzuLight: '#FFE08A', leaf: '#5DB64A',
      },
      gait: 'walk',
      body: { cx: -6, cy: -17, rx: 23, ry: 13 },
      legs: { y: -10, len: 10, w: 8, x: { bn: -19, bf: -15, fn: 7, ff: 11 }, paw: 'dark' },
      head: [15, -32],
      sit: { kind: 'loaf', head: [15, -28] },
      lie: { kind: 'loaf', head: [16, -25] },
      tail: null,
      eat: { dx: 3, dy: 12, bowlX: 30 },
      shadow: 26,
      drawHead(g, P, C) {
        blob(g, -8, -11.8, 3.6, 3, C.dark, C.ol, -0.3);
        const head = () => {
          g.beginPath();
          g.moveTo(-15, -2);
          g.bezierCurveTo(-15, -11, -9, -13.5, -2, -13.5);
          g.lineTo(8, -12.5);
          g.bezierCurveTo(14, -12, 18, -8, 18, -1);
          g.lineTo(18, 5);
          g.bezierCurveTo(18, 10, 15, 11.5, 11, 11.5);
          g.lineTo(-6, 11.5);
          g.bezierCurveTo(-12, 11.5, -15, 7, -15, -2);
          g.closePath();
        };
        head();
        fill(g, C.body);
        clipped(g, head, () => {
          blob(g, -4, -9, 9, 3.4, 'rgba(255,255,255,.16)', null, -0.1);
          blob(g, 14.5, 3, 7.5, 10.5, C.muzzle);
        });
        head();
        stroke(g, C.ol);
        blob(g, 16, -3, 1.1, 1.7, C.nose);
        if (!P.mouth) {
          g.strokeStyle = C.ol;
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(17.4, 7.2);
          g.quadraticCurveTo(15.8, 8.8, 13.6, 8.2);
          g.stroke();
        }
        face(g, P, C, {
          eyes: [[3, -4.5]], eyeStyle: 'calm', nose: [16, -3], noseKind: 'none',
          mouthAt: [14.5, 6], mouthKind: 'none', blush: [[7.5, 3.5]],
        });
        // jeruk di kepala
        g.save();
        g.translate(-1, -18);
        blob(g, 0, 0, 5.4, 5, C.yuzu, C.ol, 0, 1.9);
        blob(g, -1.8, -1.7, 1.8, 1.1, C.yuzuLight, null, -0.5);
        g.strokeStyle = C.ol;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(0, -5);
        g.lineTo(0.3, -6.4);
        g.stroke();
        blob(g, 2.7, -6.5, 2.9, 1.4, C.leaf, C.ol, -0.45, 1.2);
        g.restore();
      },
    },

    rabbit: {
      name: 'Kelinci',
      C: { body: '#CFC8DD', dark: '#ADA4C2', belly: '#FBF9FF', pink: '#F7AFC2', nose: '#E87C95', ol: '#3B3449', eye: '#2B2536' },
      gait: 'hop',
      body: { cx: -4, cy: -17, rx: 17, ry: 12 },
      legs: { y: -9, len: 9, w: 7, x: { bn: -12, bf: -9, fn: 5, ff: 8 }, paw: 'belly' },
      puff: [-20, -20, 5.5],
      head: [10, -37],
      sit: { kind: 'loaf', head: [10, -32] },
      lie: { kind: 'loaf', head: [11, -29] },
      tail: null,
      eat: { dx: 4, dy: 14, bowlX: 19 },
      shadow: 20,
      drawHead(g, P, C) {
        for (const s of [-1, 1]) {
          g.save();
          g.translate(s * 5.5, -9.5);
          g.rotate(s * (0.15 + (P.ear || 0)));
          blob(g, 0, -12, 4.7, 12.5, C.body, C.ol);
          blob(g, 0, -11, 2.2, 9, C.pink);
          g.restore();
        }
        const head = () => ell(g, 0, 0, 15.5, 13.5);
        head();
        fill(g, C.body);
        clipped(g, head, () => {
          blob(g, -5, -7, 8, 4, 'rgba(255,255,255,.3)', null, -0.3);
          blob(g, 0, 6.5, 7.8, 5.4, C.belly);
        });
        head();
        stroke(g, C.ol);
        face(g, P, C, {
          eyes: [[-6.3, -1.5], [6.3, -1.5]], nose: [0, 3], noseKind: 'rabbit',
          mouthY: 4.6, mouthKind: 'w', mouthR: 1.5, blush: [[-9.8, 4.2], [9.8, 4.2]],
        });
      },
    },
  };

  // ---------------------------------------------------------------------------
  // Badan, kaki, ekor
  // ---------------------------------------------------------------------------

  function bodyBlob(g, sp, cx, cy, rx, ry, belly) {
    const C = sp.C;
    const path = () => ell(g, cx, cy, rx, ry);
    path();
    fill(g, C.body);
    clipped(g, path, () => {
      if (belly) blob(g, belly[0], belly[1], belly[2], belly[3], C.belly);
      else blob(g, cx + rx * 0.15, cy + ry * 0.92, rx * 0.68, ry * 0.5, C.belly);
      blob(g, cx - rx * 0.25, cy - ry * 0.6, rx * 0.5, ry * 0.22, 'rgba(255,255,255,.2)', null, -0.08);
      if (sp.marks) sp.marks(g, C, { cx, cy, rx, ry });
    });
    path();
    stroke(g, C.ol);
  }

  function leg(g, sp, hx, hy, a, len, far) {
    const C = sp.C;
    const w = sp.legs.w;
    const pawC = sp.legs.paw ? C[sp.legs.paw] : null;
    const path = () => { g.beginPath(); g.roundRect(-w / 2, -w, w, len + w, w / 2); };
    g.save();
    g.translate(hx, hy);
    g.rotate(-a);
    path();
    fill(g, far ? C.dark : C.body);
    if (pawC) clipped(g, path, () => blob(g, 0, len - 0.6, w / 2 + 1, 2.7, far ? shade(pawC, 0.9) : pawC));
    path();
    stroke(g, C.ol);
    g.restore();
  }

  function drawTail(g, sp, base, p, angle) {
    const C = sp.C;
    const w = sp.tail.w;
    const path = () => {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
    };
    g.save();
    g.translate(base[0], base[1]);
    g.rotate(angle || 0);
    g.lineCap = 'round';
    path();
    stroke(g, C.ol, w + LW * 2);
    path();
    stroke(g, C.body, w);
    if (sp.tail.tip) blob(g, p[4], p[5], w / 2, w / 2, C[sp.tail.tip]);
    g.restore();
  }

  function pawColor(sp) { return sp.legs.paw ? sp.C[sp.legs.paw] : sp.C.body; }

  function drawStand(g, sp, P) {
    const L = sp.legs;
    const len = L.len * P.legStretch;
    if (sp.tail) drawTail(g, sp, sp.tail.base, sp.tail.up, P.tail);
    if (sp.puff) blob(g, sp.puff[0], sp.puff[1], sp.puff[2], sp.puff[2], sp.C.belly, sp.C.ol);
    leg(g, sp, L.x.bf, L.y, P.legs.bf, len, true);
    leg(g, sp, L.x.ff, L.y, P.legs.ff, len, true);
    leg(g, sp, L.x.bn, L.y, P.legs.bn, len, false);
    leg(g, sp, L.x.fn, L.y, P.legs.fn, len, false);
    const b = sp.body;
    bodyBlob(g, sp, b.cx, b.cy, b.rx, b.ry);
  }

  function drawSit(g, sp, P) {
    const C = sp.C;
    if (sp.tail) drawTail(g, sp, sp.sit.tailBase, sp.tail.rest, P.tail);
    leg(g, sp, 1.5, -15, 0, 15, true);
    bodyBlob(g, sp, -5, -17, 13.5, 14.5, [4, -15, 6.5, 11]);
    blob(g, -11, -9, 10, 8.5, C.body, C.ol, -0.25);
    blob(g, -3, -2.7, 6, 2.8, pawColor(sp), C.ol);
    leg(g, sp, 5.5, -15, 0, 15, false);
  }

  function drawLie(g, sp, P) {
    const C = sp.C;
    const br = P.breathe || 0;
    if (sp.tail) drawTail(g, sp, sp.lie.tailBase, sp.tail.rest, P.tail);
    bodyBlob(g, sp, -5, -9.5 - br * 0.5, 21, 9.5 + br * 0.5);
    blob(g, 10.5, -2.4, 5.6, 2.7, pawColor(sp), C.ol);
    blob(g, 17, -2.6, 5.3, 2.6, pawColor(sp), C.ol);
  }

  function drawLoaf(g, sp, P) {
    const C = sp.C;
    const b = sp.body;
    const br = P.breathe || 0;
    const ry = b.ry * (1 + br * 0.035);
    const cy = -ry + 0.4;
    if (sp.puff) blob(g, sp.puff[0], sp.puff[1] + (cy - b.cy), sp.puff[2], sp.puff[2], C.belly, C.ol);
    bodyBlob(g, sp, b.cx, cy, b.rx + 1, ry);
    blob(g, b.cx + b.rx * 0.62, -2.4, 5.4, 2.6, pawColor(sp), C.ol);
  }

  // ---------------------------------------------------------------------------
  // Efek & properti
  // ---------------------------------------------------------------------------

  function heartPath(g, cx, top, s) {
    g.beginPath();
    g.moveTo(cx, top + s * 0.3);
    g.bezierCurveTo(cx, top, cx - s * 0.5, top, cx - s * 0.5, top + s * 0.3);
    g.bezierCurveTo(cx - s * 0.5, top + s * 0.6, cx, top + s * 0.78, cx, top + s);
    g.bezierCurveTo(cx, top + s * 0.78, cx + s * 0.5, top + s * 0.6, cx + s * 0.5, top + s * 0.3);
    g.bezierCurveTo(cx + s * 0.5, top, cx, top, cx, top + s * 0.3);
    g.closePath();
  }

  function bowlUnits(g, x) {
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(x - 13, -9);
    g.lineTo(x + 13, -9);
    g.quadraticCurveTo(x + 12, 0, x + 6, 0);
    g.lineTo(x - 6, 0);
    g.quadraticCurveTo(x - 12, 0, x - 13, -9);
    g.closePath();
    fill(g, '#E5484D');
    stroke(g, FX_INK, 2);
    for (const [dx, dy] of [[-7, -10], [-3, -11.2], [1.5, -10.6], [5.5, -11], [8.5, -9.8], [-0.5, -12.8], [4, -13.2]]) {
      blob(g, x + dx, dy, 2.4, 1.9, '#B86A2E', FX_INK, 0, 1.2);
    }
    blob(g, x, -9, 13, 1.6, '#FF8C8C', FX_INK, 0, 1.6);
    blob(g, x - 6, -5, 3, 1.4, 'rgba(255,255,255,.35)');
  }

  function ballUnits(g, r) {
    const path = () => ell(g, 0, 0, r, r);
    path();
    fill(g, '#FF5A5A');
    clipped(g, path, () => {
      g.fillStyle = '#FFFFFF';
      g.fillRect(-r, -r * 0.22, r * 2, r * 0.44);
      blob(g, -r * 0.35, -r * 0.5, r * 0.28, r * 0.18, 'rgba(255,255,255,.9)', null, -0.5);
    });
    path();
    stroke(g, FX_INK, 2);
  }

  function drawFx(g, f, hx, hy, flip) {
    const a = f.a == null ? 1 : Math.max(0, Math.min(1, f.a));
    if (a <= 0.01) return;
    g.save();
    g.globalAlpha = a;
    if (f.type === 'bowl') {
      bowlUnits(g, f.x);
    } else {
      const x = hx + f.dx;
      const y = hy + f.dy;
      if (f.type === 'heart') {
        heartPath(g, x, y, f.s);
        fill(g, '#FF5577');
        stroke(g, FX_INK, 1.6);
        blob(g, x - f.s * 0.24, y + f.s * 0.24, f.s * 0.1, f.s * 0.07, 'rgba(255,255,255,.8)', null, -0.6);
      } else if (f.type === 'z') {
        g.translate(x, y);
        if (flip) g.scale(-1, 1);
        g.font = `900 ${f.s}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineJoin = 'round';
        g.lineWidth = 2.4;
        g.strokeStyle = FX_INK;
        g.strokeText('z', 0, 0);
        g.fillStyle = '#DCE6FF';
        g.fillText('z', 0, 0);
      } else if (f.type === 'sweat') {
        const s = f.s;
        g.beginPath();
        g.moveTo(x, y - s);
        g.quadraticCurveTo(x + s * 0.75, y, x + s * 0.55, y + s * 0.45);
        g.arc(x, y + s * 0.4, s * 0.55, 0.1, Math.PI - 0.1);
        g.quadraticCurveTo(x - s * 0.75, y, x, y - s);
        fill(g, '#7FD0FF');
        stroke(g, FX_INK, 1.4);
      }
    }
    g.restore();
  }

  // ---------------------------------------------------------------------------
  // Pose & animasi
  // ---------------------------------------------------------------------------

  function pose(extra) {
    return Object.assign({
      mode: 'stand', y: 0, sx: 1, sy: 1, rot: 0, pivot: [0, -25],
      legs: { bn: 0, bf: 0, fn: 0, ff: 0 }, legStretch: 1, tail: 0,
      head: { dx: 0, dy: 0, tilt: 0 }, eyes: 'open', blink: 0, mouth: null,
      blush: false, ear: 0, shadow: 1, breathe: 0, fx: [],
    }, extra);
  }

  function blinkAt(t, period, off) {
    const u = (((t + (off || 0)) % period) + period) % period;
    return u < 0.16 ? Math.sin((u / 0.16) * Math.PI) : 0;
  }

  function earTwitch(t) {
    const u = ((t % 4.3) + 4.3) % 4.3;
    return u < 0.3 ? 0.12 * Math.sin((u / 0.3) * TAU) : 0;
  }

  const phase = (t, period) => ((t % period) + period) % period / period;

  function walk(sp, t, period) {
    const ph = TAU * t / period;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    const a = 0.42 * s;
    return pose({
      y: -1.4 * c * c, legs: { fn: a, bf: a, bn: -a, ff: -a },
      head: { dx: 0, dy: 0.8 * Math.cos(2 * ph), tilt: 0.04 * s },
      tail: 0.25 * s, blink: blinkAt(t, 3.6),
    });
  }

  function gallop(sp, t, period) {
    const ph = TAU * t / period;
    return pose({
      y: -3.5 * Math.max(0, Math.sin(ph + 1.3)), rot: 0.08 * Math.sin(ph + 0.4),
      sx: 1 + 0.05 * Math.sin(ph), sy: 1 - 0.045 * Math.sin(ph),
      legs: {
        fn: 0.75 * Math.sin(ph), ff: 0.75 * Math.sin(ph - 0.35),
        bn: 0.75 * Math.sin(ph + 2.5), bf: 0.75 * Math.sin(ph + 2.85),
      },
      head: { dx: 0, dy: 1.3 * Math.sin(ph + 0.6), tilt: -0.05 },
      tail: -0.4 + 0.15 * Math.sin(ph), ear: -0.15,
    });
  }

  function hop(sp, t, period, H) {
    const u = phase(t, period);
    let y = 0;
    let sx = 1;
    let sy = 1;
    let rot = 0;
    let back = 0;
    let front = 0;
    let shadow = 1;
    if (u < 0.2) {
      const k = Math.sin((u / 0.2) * Math.PI);
      sy = 1 - 0.13 * k;
      sx = 1 + 0.07 * k;
    } else if (u < 0.82) {
      const v = (u - 0.2) / 0.62;
      const c = Math.cos(v * Math.PI);
      y = -H * Math.sin(v * Math.PI);
      sy = 1 + 0.07 * c;
      sx = 1 - 0.035 * c;
      rot = -0.13 * c;
      back = -0.75 * (1 - v) + 0.15 * v;
      front = 0.55 * (1 - v) + 0.25 * v;
      shadow = 1 + (y / H) * 0.5;
    } else {
      const k = Math.sin(((u - 0.82) / 0.18) * Math.PI);
      sy = 1 - 0.1 * k;
      sx = 1 + 0.05 * k;
    }
    return pose({
      y, sx, sy, rot, shadow, legs: { bn: back, bf: back * 0.85, fn: front, ff: front * 0.85 },
      head: { dx: 0, dy: 0, tilt: rot * 0.5 }, ear: -rot * 1.2, blink: blinkAt(t, 3.6),
    });
  }

  const ANIMS = {
    idle: {
      label: 'Diam',
      pose: (sp, t) => {
        const br = Math.sin(TAU * t / 2.4);
        return pose({
          sy: 1 + 0.025 * br, sx: 1 - 0.012 * br,
          head: { dx: 0, dy: 0.7 * br, tilt: 0.05 * Math.sin(TAU * t / 5.5) },
          tail: 0.2 * Math.sin(TAU * t / 1.9), blink: blinkAt(t, 3.6), ear: earTwitch(t),
        });
      },
    },
    walk: { label: 'Jalan', pose: (sp, t) => (sp.gait === 'hop' ? hop(sp, t, 0.8, 11) : walk(sp, t, 0.62)) },
    run: { label: 'Lari', pose: (sp, t) => (sp.gait === 'hop' ? hop(sp, t, 0.5, 18) : gallop(sp, t, 0.36)) },
    sit: {
      label: 'Duduk',
      pose: (sp, t) => {
        const br = Math.sin(TAU * t / 2.6);
        return pose({
          mode: 'sit', breathe: br, sy: 1 + 0.02 * br,
          head: { dx: 0, dy: 0.5 * br, tilt: 0.1 * Math.sin(TAU * t / 6) },
          tail: 0.12 * Math.sin(TAU * t / 2.2), blink: blinkAt(t, 4.1, 1), ear: earTwitch(t + 1),
        });
      },
    },
    sleep: {
      label: 'Tidur',
      pose: (sp, t) => {
        const br = Math.sin(TAU * t / 3.4);
        const fx = [];
        for (let k = 0; k < 3; k++) {
          const ph = phase(t / 2.7 + k / 3, 1);
          fx.push({ type: 'z', dx: 12 + ph * 9, dy: -16 - ph * 22, s: 7 + ph * 5, a: Math.sin(ph * Math.PI) * 1.3 });
        }
        return pose({
          mode: 'lie', breathe: br, sy: 1 + 0.025 * br,
          head: { dx: 0, dy: 0.6 * br, tilt: 0.12 }, eyes: 'sleep', fx,
        });
      },
    },
    eat: {
      label: 'Makan',
      pose: (sp, t) => {
        const chew = Math.sin(TAU * t * 2.6);
        return pose({
          head: { dx: sp.eat.dx, dy: sp.eat.dy + 1.4 * chew, tilt: 0.12 }, eyes: 'happy',
          tail: 0.3 * Math.sin(TAU * t * 2), sy: 1 - 0.01 * chew, fx: [{ type: 'bowl', x: sp.eat.bowlX }],
        });
      },
    },
    happy: {
      label: 'Senang',
      pose: (sp, t) => {
        const u = phase(t, 0.8);
        let y = 0;
        let sx = 1;
        let sy = 1;
        let lg = 0;
        if (u < 0.2) {
          const k = Math.sin((u / 0.2) * Math.PI);
          sy = 1 - 0.12 * k;
          sx = 1 + 0.08 * k;
        } else if (u < 0.8) {
          const v = (u - 0.2) / 0.6;
          const c = Math.cos(v * Math.PI);
          y = -12 * Math.sin(v * Math.PI);
          sy = 1 + 0.08 * c;
          sx = 1 - 0.04 * c;
          lg = 0.35 * Math.sin(v * Math.PI);
        } else {
          const k = Math.sin(((u - 0.8) / 0.2) * Math.PI);
          sy = 1 - 0.1 * k;
          sx = 1 + 0.06 * k;
        }
        const fx = [];
        for (let k = 0; k < 2; k++) {
          const ph = phase(t / 1.4 + k * 0.5, 1);
          fx.push({
            type: 'heart', dx: (k ? -17 : 12) + 3 * Math.sin(ph * TAU), dy: -22 - ph * 24,
            s: k ? 8 : 12, a: Math.sin(ph * Math.PI) * 1.4,
          });
        }
        return pose({
          y, sx, sy, legs: { fn: lg, ff: lg, bn: -lg, bf: -lg }, eyes: 'happy', blush: true,
          mouth: sp.happyMouth || 'open', tail: 0.45 * Math.sin(TAU * t * 4.5), ear: 0.12,
          head: { dx: 0, dy: 0, tilt: 0.08 * Math.sin(TAU * t * 1.6) }, shadow: 1 + y / 24, fx,
        });
      },
    },
    drag: {
      label: 'Dibawa',
      pose: (sp, t) => {
        const sw = Math.sin(TAU * t / 1.3);
        const drip = phase(t * 1.2, 1);
        return pose({
          y: -14, rot: 0.15 * sw, pivot: [sp.head[0] - 6, sp.head[1] + 6], legStretch: 1.15,
          legs: { fn: 0.1 - 0.15 * sw, ff: -0.05 - 0.15 * sw, bn: -0.1 - 0.15 * sw, bf: 0.05 - 0.15 * sw },
          tail: sp.tail ? -2.5 + 0.2 * sw : 0, blink: blinkAt(t, 2.8), mouth: 'small', ear: 0.25, shadow: 0,
          fx: [{ type: 'sweat', dx: 18, dy: -9 + 6 * drip, s: 4.5, a: 1.4 - drip * 1.4 }],
        });
      },
    },
    fall: {
      label: 'Jatuh',
      pose: (sp, t) => {
        const w = Math.sin(TAU * t * 3);
        return pose({
          y: -12, rot: -0.07 + 0.03 * w, legStretch: 1.05,
          legs: { fn: 0.95 + 0.08 * w, ff: 0.8 - 0.08 * w, bn: -0.95 - 0.08 * w, bf: -0.8 + 0.08 * w },
          tail: sp.tail ? 0.5 : 0, eyes: 'squeeze', mouth: 'open', ear: 0.35, shadow: 0,
          head: { dx: 0, dy: -1, tilt: 0 },
        });
      },
    },
    climb: { label: 'Manjat dinding', from: 'walk' },
    ceiling: { label: 'Jalan terbalik', from: 'walk' },
  };

  // ---------------------------------------------------------------------------
  // Gambar satu hewan
  // ---------------------------------------------------------------------------

  function drawPet(g, sp, P, flip, noFx) {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (P.shadow > 0.02) {
      blob(g, 1, -0.4, sp.shadow * (0.55 + 0.45 * P.shadow), 3, `rgba(40,30,20,${(0.14 * P.shadow).toFixed(3)})`);
    }
    const mode = P.mode === 'stand' ? null : sp[P.mode];
    const kind = mode ? mode.kind : 'stand';
    const h = mode ? mode.head : sp.head;

    g.save();
    g.translate(0, P.y);
    if (P.rot) {
      g.translate(P.pivot[0], P.pivot[1]);
      g.rotate(P.rot);
      g.translate(-P.pivot[0], -P.pivot[1]);
    }
    g.scale(P.sx, P.sy);
    if (kind === 'sit') drawSit(g, sp, P);
    else if (kind === 'lie') drawLie(g, sp, P);
    else if (kind === 'loaf') drawLoaf(g, sp, P);
    else drawStand(g, sp, P);
    g.save();
    g.translate(h[0] + P.head.dx, h[1] + P.head.dy);
    g.rotate(P.head.tilt);
    sp.drawHead(g, P, sp.C);
    g.restore();
    g.restore();

    const hx = h[0] + P.head.dx;
    const hy = h[1] + P.head.dy + P.y;
    if (!noFx) for (const f of P.fx) drawFx(g, f, hx, hy, flip);
  }

  /**
   * Gambar hewan di kotak (x, y, size×size) dalam piksel kanvas.
   * bodyOnly: tanpa efek & bayangan (dipakai untuk cek kursor kena badan).
   */
  function draw(g, id, anim, t, x, y, size, flip, bodyOnly) {
    const sp = SPECIES[id];
    const def = ANIMS[anim];
    const k = size / 100;
    g.save();
    g.translate(x + size / 2, y + size);
    g.scale(flip ? -k : k, k);
    let P;
    if (def.from) {
      g.translate(0, -50);
      if (anim === 'climb') g.rotate(-Math.PI / 2);
      else g.scale(1, -1);
      g.translate(0, 50);
      P = ANIMS[def.from].pose(sp, t);
      P.shadow = 0;
    } else {
      P = def.pose(sp, t);
    }
    if (bodyOnly) P.shadow = 0;
    drawPet(g, sp, P, flip, bodyOnly);
    g.restore();
  }

  function drawBowl(g, cx, floorY, size) {
    const k = size / 100;
    g.save();
    g.translate(cx, floorY);
    g.scale(k, k);
    bowlUnits(g, 0);
    g.restore();
  }

  function drawBall(g, cx, cy, size) {
    const k = size / 100;
    g.save();
    g.translate(cx, cy);
    g.scale(k, k);
    ballUnits(g, (3.5 / 32) * 100);
    g.restore();
  }

  /** Jarak tengah kotak ke tengah mangkuk saat makan, dalam unit (kotak = 100). */
  function eatOffset(id) { return SPECIES[id].eat.bowlX; }

  return { SPECIES, ANIMS, draw, drawBowl, drawBall, eatOffset };
});
