/*
 * Virtual Pet — pixel art & penyusun frame.
 *
 * Satu sumber untuk semua sprite: dipakai halaman preview (browser) dan nanti
 * oleh script ekspor sprite sheet untuk aplikasi Mac (Node).
 *
 * Cara kerja: tiap hewan digambar sebagai potongan (kepala, badan, kaki, ekor)
 * dalam peta karakter berisi warna isi saja. Garis tepi (outline) dibuat
 * otomatis di sekeliling tiap lapisan, jadi potongan yang digabung tetap rapi.
 * Animasi = posisi potongan yang digeser per frame.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PetArt = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 32;
  const H = 32;
  const GROUND = 30; // baris isi paling bawah; baris 31 = outline telapak kaki

  const SHARED = {
    eyeHighlight: '#FFFFFF',
    mouth: '#7A2E3A',
    tongue: '#F47C93',
    blush: '#FF93AE',
  };

  // ---------------------------------------------------------------------------
  // Hewan
  // ---------------------------------------------------------------------------

  const SPECIES = {
    cat: {
      name: 'Kucing',
      palette: { b: '#F4A748', s: '#D9812C', w: '#FFF3E2', p: '#F7A1B5', n: '#E46F8C' },
      outline: '#4A2A1C',
      eye: '#2A1912',
      eyeStyle: 'big',
      gait: 'walk',
      sitMode: 'sit',
      head: [
        'b........b',
        'bb......bb',
        'bpb....bpb',
        'bbbbbbbbbb',
        'bbbsbbsbbb',
        'bbbbbbbbbb',
        'bbbbbbbbbb',
        'bbbwnnwbbb',
        'bbwwwwwwbb',
        '.bbwwwwbb.',
      ],
      eyes: [[1, 5], [7, 5]],
      blush: [[1, 7], [8, 7]],
      mouth: [4, 8],
      body: [
        '.bbsbbsbbbb.',
        'bbbsbbsbbbbb',
        'bbbbbbbbbbbb',
        'bbbbbbbbbbbb',
        '.wwwwwwwwww.',
      ],
      leg: ['bb', 'bb', 'ww'],
      tails: {
        up1: { at: [-2, -5], map: ['sb..', 'bb..', '.bb.', '.bb.', '..bb', '..bb'] },
        up2: { at: [-2, -5], map: ['..bs', '..bb', '.bb.', '.bb.', '..bb', '..bb'] },
        rest1: { at: [-5, 3], map: ['s....', '.bbbb'] },
        rest2: { at: [-5, 3], map: ['.....', 'sbbbb'] },
        hang: { at: [-1, 3], map: ['bb', 'bb', 'bb', 'ss'] },
      },
      stand: { pos: [9, 23], head: [6, -7], legs: { bn: 1, bf: 3, fn: 8, ff: 10 } },
      sit: {
        pos: [10, 24],
        head: [2, -8],
        tail: [-4, 5],
        map: [
          '..bbbbbbb.',
          '.bbbbbbbbb',
          'bbbbsbbwwb',
          'bbbsbbbwwb',
          'bbsbbbbwwb',
          'bbsbbbb.bb',
          'bwwwbbb.ww',
        ],
      },
      lie: { pos: [9, 26], head: [6, -5], loafHead: [6, -7] },
    },

    dog: {
      name: 'Anjing',
      palette: {
        b: '#FBF2E4', s: '#E3CFB4', w: '#FFFFFF', e: '#9A5C33', f: '#C98A55',
        p: '#F59AAE', n: '#3A2620',
      },
      outline: '#3E2A20',
      eye: '#2A1C15',
      eyeStyle: 'big',
      gait: 'walk',
      sitMode: 'sit',
      happyMouth: 'tongue',
      head: [
        '..bbbbbbbb..',
        '.bbbbbbbbbb.',
        'eebbbbbbfbee',
        'eebbbbbfffee',
        'eebbbbbfffee',
        'eebbbbbfffee',
        'eebbwwwwbbee',
        'e.bwwnnwwb.e',
        '..bwwwwwwb..',
        '...bwwwwb...',
      ],
      eyes: [[3, 4], [7, 4]],
      blush: [[2, 6], [9, 6]],
      mouth: [5, 8],
      body: [
        '.bbbbffbbbb.',
        'bbbbfffbbbbb',
        'bbbbbfbbbbbb',
        'bbbbbbbbbbbb',
        '.ssssssssss.',
      ],
      leg: ['bb', 'bb', 'bb'],
      tails: {
        up1: { at: [-2, -4], map: ['bb..', '.bb.', '..bb', '..bb'] },
        up2: { at: [-2, -4], map: ['.bb.', '.bb.', '..bb', '..bb'] },
        rest1: { at: [-4, 3], map: ['b...', '.bbb'] },
        rest2: { at: [-4, 3], map: ['....', 'bbbb'] },
        hang: { at: [-1, 3], map: ['bb', 'bb', '.b'] },
      },
      stand: { pos: [9, 23], head: [5, -7], legs: { bn: 1, bf: 3, fn: 8, ff: 10 } },
      sit: {
        pos: [10, 24],
        head: [1, -8],
        tail: [-4, 5],
        map: [
          '..bbbbbbb.',
          '.bbbffbbbb',
          'bbbbfbbwwb',
          'bbbsbbbwwb',
          'bbsbbbbwwb',
          'bbsbbbb.bb',
          'bssbbbb.bb',
        ],
      },
      lie: { pos: [9, 26], head: [5, -5], loafHead: [5, -7] },
    },

    capybara: {
      name: 'Capybara',
      palette: {
        b: '#B98250', s: '#94603A', h: '#D3A06D', m: '#A06C44', d: '#4A2E1C',
        y: '#FFB833', l: '#FFE08A', g: '#5DB64A',
      },
      outline: '#3A2416',
      eye: '#24160E',
      eyeStyle: 'calm',
      gait: 'walk',
      sitMode: 'loaf',
      // Kepala capybara dilihat dari samping (moncong kotak khas capybara).
      head: [
        '.ss.........',
        'sbbbbbbbb...',
        'bbbbbbbbbbb.',
        'bbbbbbbbbbbb',
        'bbbbbbbbbbbb',
        'bbbbbbbbbmmm',
        'bbbbbbbbmmdm',
        'bbbbbbbbmmmm',
        '.bbbbbbbbmm.',
      ],
      eyes: [[6, 2]],
      blush: [[7, 5]],
      mouth: [9, 8],
      hat: { at: [3, -4], map: ['..g..', '.yly.', 'yyyyy', '.yyy.'] },
      body: [
        '..bbbbbbbbbb..',
        '.bbhbbbbbhbbbb',
        'bbbbbbbbbbbbbb',
        'bbbbbbbbbbbbbb',
        'bbbbbbbbbbbbbb',
        '.ssssssssssss.',
      ],
      leg: ['bb', 'ss'],
      tails: null,
      stand: { pos: [7, 23], head: [6, -6], legs: { bn: 1, bf: 3, fn: 10, ff: 12 } },
      sit: null,
      lie: { pos: [7, 25], head: [6, -4], loafHead: [6, -6] },
    },

    rabbit: {
      name: 'Kelinci',
      palette: { b: '#CFC8DD', s: '#ADA4C2', w: '#FBF9FF', p: '#F7AFC2', n: '#E87C95' },
      outline: '#3B3449',
      eye: '#2B2536',
      eyeStyle: 'big',
      gait: 'hop',
      sitMode: 'loaf',
      head: [
        'bb......bb',
        'bpb....bpb',
        'bpb....bpb',
        'bpb....bpb',
        '.bb....bb.',
        '.bbbbbbbb.',
        'bbbbbbbbbb',
        'bbbbbbbbbb',
        'bbbbbbbbbb',
        'bbbwnnwbbb',
        '.bwwwwwwb.',
        '..bbbbbb..',
      ],
      eyes: [[1, 7], [7, 7]],
      blush: [[1, 9], [8, 9]],
      mouth: [4, 10],
      body: [
        '..bbbbbbb..',
        '.bbbbbbbbbb',
        'bbbbbbbbbbb',
        'bbbbbbbbbbb',
        '.wwwwwwwww.',
      ],
      leg: ['bb', 'ww'],
      tails: {
        puff: { at: [-1, 1], map: ['ww', 'ww'] },
      },
      defaultTail: 'puff',
      stand: { pos: [10, 24], head: [5, -9], legs: { bn: 1, bf: 3, fn: 7, ff: 9 } },
      sit: null,
      lie: { pos: [10, 26], head: [5, -7], loafHead: [5, -9] },
    },
  };

  // ---------------------------------------------------------------------------
  // Efek & properti (hati, zzz, mangkuk makanan, bola, ...)
  // ---------------------------------------------------------------------------

  const FX_OUTLINE = '#3A2630';

  const EFFECTS = {
    heart: {
      palette: { r: '#FF5577', h: '#FFC2D0' },
      map: ['.rr.rr.', 'rhrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
    },
    heartSmall: { palette: { r: '#FF7A94' }, map: ['r.r', 'rrr', '.r.'] },
    z: { palette: { z: '#DCE6FF' }, map: ['zzzz', '..z.', '.z..', 'zzzz'] },
    sweat: { palette: { d: '#7FD0FF', h: '#E6F7FF' }, map: ['.d.', 'dhd', 'ddd', '.d.'] },
    bowl: {
      palette: { k: '#B86A2E', r: '#FF8C8C', c: '#E5484D' },
      map: ['.kkkkkkk.', 'rrrrrrrrr', '.ccccccc.', '..ccccc..'],
    },
    ball: {
      palette: { r: '#FF5A5A', h: '#FFFFFF' },
      map: ['.rrr.', 'rhrrr', 'rrrrr', 'rrrrr', '.rrr.'],
    },
  };

  // ---------------------------------------------------------------------------
  // Mata & mulut
  // ---------------------------------------------------------------------------

  // E = pupil, H = kilau mata, S = kelopak (warna bayangan bulu)
  function eyeShape(style, state, isLeft) {
    switch (state) {
      case 'closed': return [[0, 1, 'E'], [1, 1, 'E']];
      case 'happy': return [[0, 0, 'E'], [1, 0, 'E'], [-1, 1, 'E'], [2, 1, 'E']];
      case 'sleep': return [[-1, 0, 'E'], [2, 0, 'E'], [0, 1, 'E'], [1, 1, 'E']];
      case 'squeeze':
        return isLeft
          ? [[0, -1, 'E'], [1, 0, 'E'], [0, 1, 'E']]
          : [[1, -1, 'E'], [0, 0, 'E'], [1, 1, 'E']];
      default:
        return style === 'calm'
          ? [[0, 0, 'S'], [1, 0, 'S'], [0, 1, 'E'], [1, 1, 'E']]
          : [[0, 0, 'H'], [1, 0, 'E'], [0, 1, 'E'], [1, 1, 'E']];
    }
  }

  const MOUTHS = {
    small: [[0, 0, 'M'], [1, 0, 'M']],
    open: [[0, 0, 'M'], [1, 0, 'M'], [0, 1, 'T'], [1, 1, 'T']],
    tongue: [[0, 0, 'M'], [1, 0, 'M'], [0, 1, 'T'], [1, 1, 'T'], [1, 2, 'T']],
  };

  // ---------------------------------------------------------------------------
  // Animasi
  // ---------------------------------------------------------------------------

  // Kaki: [geser x, panjang] untuk bn (belakang dekat), bf (belakang jauh),
  // fn (depan dekat), ff (depan jauh). Panjang: -1 pendek, 0 normal, 1 panjang.
  const L = (bn, bf, fn, ff) => ({ bn, bf, fn, ff });
  const ALL = (dx, len) => L([dx, len], [dx, len], [dx, len], [dx, len]);
  const STILL = ALL(0, 0);

  const WALK = [
    { dy: 0, legs: L([-1, 0], [1, 0], [1, 0], [-1, 0]) },
    { dy: -1, legs: L([0, 0], [0, 1], [0, 0], [0, 1]) },
    { dy: 0, legs: L([1, 0], [-1, 0], [-1, 0], [1, 0]) },
    { dy: -1, legs: L([0, 1], [0, 0], [0, 1], [0, 0]) },
  ];

  const RUN = [
    { dy: -1, legs: L([-2, 0], [-1, 0], [2, 0], [1, 0]) },
    { dy: 0, legs: L([-1, 0], [0, 0], [1, 0], [0, 0]) },
    { dy: 0, legs: L([1, 0], [2, 0], [-1, 0], [0, 0]) },
    { dy: -1, legs: L([1, 1], [1, 1], [-1, -1], [-1, -1]) },
  ];

  const HOP = [
    { dy: 1, legs: ALL(0, -1) },
    { dy: -2, legs: L([-1, 1], [-1, 1], [1, 0], [1, 0]) },
    { dy: -3, legs: ALL(1, -1) },
    { dy: -1, legs: L([0, 0], [0, 0], [1, 1], [1, 1]) },
  ];

  const JUMP = [
    { dy: 1, legs: ALL(0, -1) },
    { dy: -3, legs: ALL(0, 1) },
    { dy: -5, legs: STILL },
    { dy: -3, legs: STILL },
    { dy: 1, legs: ALL(0, -1) },
    { dy: 0, legs: STILL },
  ];

  function wagTail(sp, f, every) {
    if (!sp.tails) return null;
    if (sp.defaultTail) return sp.defaultTail;
    return Math.floor(f / (every || 1)) % 2 === 0 ? 'up1' : 'up2';
  }
  function restTail(sp, f) {
    if (!sp.tails) return null;
    if (sp.defaultTail) return sp.defaultTail;
    return Math.floor(f / 2) % 2 === 0 ? 'rest1' : 'rest2';
  }
  function hangTail(sp) {
    if (!sp.tails) return null;
    return sp.defaultTail || 'hang';
  }

  const ANIMS = {
    idle: {
      label: 'Diam', frames: 8, fps: 5,
      pose: (sp, f) => ({
        mode: 'stand', legs: STILL, hdy: f >= 4 ? 1 : 0,
        tail: wagTail(sp, f, 4), eyes: f === 6 ? 'closed' : 'open',
      }),
    },
    walk: {
      label: 'Jalan', frames: 4, fps: 8,
      pose: (sp, f) => {
        const step = sp.gait === 'hop' ? HOP[f] : WALK[f];
        return { mode: 'stand', dy: step.dy, legs: step.legs, tail: wagTail(sp, f, 2), eyes: 'open' };
      },
    },
    run: {
      label: 'Lari', frames: 4, fps: 12,
      pose: (sp, f) => {
        const hop = HOP[f];
        const step = sp.gait === 'hop'
          ? { dy: hop.dy < 0 ? Math.round(hop.dy * 1.6) : hop.dy, legs: hop.legs }
          : RUN[f];
        return { mode: 'stand', dy: step.dy, legs: step.legs, tail: wagTail(sp, f, 1), eyes: 'open' };
      },
    },
    sit: {
      label: 'Duduk', frames: 8, fps: 4,
      pose: (sp, f) => ({
        mode: sp.sitMode, hdy: f >= 4 ? 1 : 0, tail: restTail(sp, f),
        eyes: f === 5 ? 'closed' : 'open',
      }),
    },
    sleep: {
      label: 'Tidur', frames: 4, fps: 2,
      pose: (sp, f) => ({
        mode: 'lie', hdy: f >= 2 ? 1 : 0, tail: restTail(sp, 0), eyes: 'sleep',
        fx: (P) => {
          const out = [];
          const headW = sp.head[0].length;
          for (const phase of [f, (f + 2) % 4]) {
            out.push({ name: 'z', x: P.hx + headW - 3 + phase, y: P.hy - 7 - phase * 3 });
          }
          return out;
        },
      }),
    },
    eat: {
      label: 'Makan', frames: 4, fps: 5,
      pose: (sp, f) => ({
        mode: 'stand', legs: STILL, hdx: 1, hdy: f % 2 === 0 ? 3 : 4,
        tail: wagTail(sp, f, 1), eyes: 'happy',
        props: (P) => [{ name: 'bowl', x: P.hx + sp.mouth[0] - 3, y: GROUND - 3 }],
      }),
    },
    happy: {
      label: 'Senang', frames: 6, fps: 10,
      pose: (sp, f) => ({
        mode: 'stand', dy: JUMP[f].dy, legs: JUMP[f].legs, tail: wagTail(sp, f, 1),
        eyes: 'happy', blush: true, mouth: sp.happyMouth || 'open',
        fx: (P) => {
          const hy0 = P.hy - P.dy;
          return [
            { name: 'heart', x: P.hx + 7, y: hy0 - 7 - f },
            { name: 'heartSmall', x: P.hx - 3, y: hy0 - 2 - Math.floor(f / 2) },
          ];
        },
      }),
    },
    drag: {
      label: 'Dibawa', frames: 4, fps: 6,
      pose: (sp, f) => {
        const swing = [1, 0, -1, 0][f];
        return {
          mode: 'stand', dy: -6,
          legs: L([swing, 1], [-swing, 1], [swing, 1], [-swing, 1]),
          tail: hangTail(sp), eyes: 'open', mouth: 'small',
          fx: (P) => (f < 2 ? [{ name: 'sweat', x: P.hx + sp.head[0].length, y: P.hy + 1 + f }] : []),
        };
      },
    },
    fall: {
      label: 'Jatuh', frames: 2, fps: 8,
      pose: (sp, f) => ({
        mode: 'stand', dy: -4,
        legs: f === 0 ? L([-2, -1], [-1, -1], [2, -1], [1, -1]) : L([-2, 0], [-1, 0], [2, 0], [1, 0]),
        tail: sp.tails && !sp.defaultTail ? 'up2' : wagTail(sp, 0), eyes: 'squeeze', mouth: 'open',
      }),
    },
    climb: { label: 'Manjat dinding', from: 'walk', transform: 'rotCCW' },
    ceiling: { label: 'Jalan terbalik', from: 'walk', transform: 'vflip' },
  };

  // Lengkapi frames/fps animasi turunan dari animasi asalnya.
  for (const a of Object.values(ANIMS)) {
    if (a.from) {
      a.frames = ANIMS[a.from].frames;
      a.fps = ANIMS[a.from].fps;
    }
  }

  // ---------------------------------------------------------------------------
  // Penyusun frame
  // ---------------------------------------------------------------------------

  function blank() { return new Array(W * H).fill(null); }

  function darken(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  function stamp(tmp, part) {
    const { map, x: x0, y: y0, pal, shade } = part;
    for (let r = 0; r < map.length; r++) {
      const row = map[r];
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        const x = x0 + c;
        const y = y0 + r;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const col = pal[ch];
        tmp[y * W + x] = shade ? darken(col, 0.82) : col;
      }
    }
  }

  // Gambar satu lapisan: semua potongan digabung, lalu diberi outline 4-arah
  // di sekeliling gabungannya, ditimpa ke kanvas utama.
  function drawLayer(grid, parts, outline) {
    const tmp = blank();
    for (const p of parts) stamp(tmp, p);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (tmp[i]) continue;
        if ((x > 0 && tmp[i - 1]) || (x < W - 1 && tmp[i + 1]) ||
            (y > 0 && tmp[i - W]) || (y < H - 1 && tmp[i + W])) {
          grid[i] = outline;
        }
      }
    }
    for (let i = 0; i < tmp.length; i++) if (tmp[i]) grid[i] = tmp[i];
  }

  function put(grid, x, y, color) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    grid[y * W + x] = color;
  }

  function legMap(sp, len) {
    const leg = sp.leg;
    if (len > 0) return [leg[0]].concat(leg);
    if (len < 0) return leg.slice(0, leg.length - 2).concat(leg.slice(-1));
    return leg;
  }

  function drawFace(grid, sp, hx, hy, o) {
    const colors = {
      E: sp.eye, H: SHARED.eyeHighlight, S: sp.palette.s,
      M: SHARED.mouth, T: SHARED.tongue,
    };
    if (o.blush) for (const [x, y] of sp.blush) put(grid, hx + x, hy + y, SHARED.blush);
    sp.eyes.forEach(([ex, ey], i) => {
      for (const [x, y, k] of eyeShape(sp.eyeStyle, o.eyes || 'open', i === 0)) {
        put(grid, hx + ex + x, hy + ey + y, colors[k]);
      }
    });
    if (o.mouth) {
      for (const [x, y, k] of MOUTHS[o.mouth]) put(grid, hx + sp.mouth[0] + x, hy + sp.mouth[1] + y, colors[k]);
    }
  }

  function effectPart(p) {
    const fx = EFFECTS[p.name];
    return { map: fx.map, x: p.x, y: p.y, pal: fx.palette };
  }

  function buildPose(sp, o) {
    const pal = sp.palette;
    const dx = o.dx || 0;
    const dy = o.dy || 0;
    let bodyMap = sp.body;
    let base;
    let headRel;
    let tailAt = null;
    let withLegs = false;

    if (o.mode === 'sit' && sp.sit) {
      bodyMap = sp.sit.map;
      base = sp.sit.pos;
      headRel = sp.sit.head;
      tailAt = sp.sit.tail;
    } else if (o.mode === 'lie' || o.mode === 'loaf' || o.mode === 'sit') {
      base = sp.lie.pos;
      headRel = o.mode === 'lie' ? sp.lie.head : sp.lie.loafHead;
    } else {
      base = sp.stand.pos;
      headRel = sp.stand.head;
      withLegs = true;
    }

    const bx = base[0] + dx;
    const by = base[1] + dy;
    const hx = bx + headRel[0] + (o.hdx || 0);
    const hy = by + headRel[1] + (o.hdy || 0);
    const P = { bx, by, hx, hy, dy };

    const grid = blank();
    const far = [];
    const main = [];

    if (o.tail && sp.tails && sp.tails[o.tail]) {
      const t = sp.tails[o.tail];
      const at = (tailAt && o.tail.startsWith('rest')) ? tailAt : t.at;
      main.push({ map: t.map, x: bx + at[0], y: by + at[1], pal });
    }
    main.push({ map: bodyMap, x: bx, y: by, pal });

    if (withLegs) {
      const legs = o.legs || STILL;
      const ly = by + bodyMap.length;
      const slot = sp.stand.legs;
      const leg = (k) => ({
        map: legMap(sp, legs[k][1]), x: bx + slot[k] + legs[k][0], y: ly, pal, shade: k[1] === 'f',
      });
      far.push(leg('bf'), leg('ff'));
      main.push(leg('bn'), leg('fn'));
    }

    if (far.length) drawLayer(grid, far, sp.outline);
    drawLayer(grid, main, sp.outline);
    drawLayer(grid, [{ map: sp.head, x: hx, y: hy, pal }], sp.outline);
    if (sp.hat) drawLayer(grid, [{ map: sp.hat.map, x: hx + sp.hat.at[0], y: hy + sp.hat.at[1], pal }], sp.outline);
    drawFace(grid, sp, hx, hy, o);

    const props = typeof o.props === 'function' ? o.props(P) : (o.props || []);
    for (const p of props) drawLayer(grid, [effectPart(p)], FX_OUTLINE);
    const fx = typeof o.fx === 'function' ? o.fx(P) : (o.fx || []);
    for (const p of fx) drawLayer(grid, [effectPart(p)], FX_OUTLINE);

    return grid;
  }

  function transform(grid, kind) {
    const out = blank();
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const v = grid[y * W + x];
        if (!v) continue;
        let nx = x;
        let ny = y;
        if (kind === 'rotCCW') { nx = y; ny = W - 1 - x; }
        else if (kind === 'vflip') { ny = H - 1 - y; }
        else if (kind === 'hflip') { nx = W - 1 - x; }
        out[ny * W + nx] = v;
      }
    }
    return out;
  }

  const cache = new Map();

  /** Susun satu frame → array W*H berisi '#RRGGBB' atau null (transparan). */
  function compose(speciesId, animId, frame) {
    const key = speciesId + '/' + animId + '/' + frame;
    if (cache.has(key)) return cache.get(key);
    const sp = SPECIES[speciesId];
    const anim = ANIMS[animId];
    if (!sp) throw new Error('Hewan tidak dikenal: ' + speciesId);
    if (!anim) throw new Error('Animasi tidak dikenal: ' + animId);
    const f = ((frame % anim.frames) + anim.frames) % anim.frames;
    const grid = anim.from
      ? transform(compose(speciesId, anim.from, f), anim.transform)
      : buildPose(sp, anim.pose(sp, f));
    cache.set(key, grid);
    return grid;
  }

  /** Gambar frame ke canvas 2D (browser). */
  function draw(ctx, grid, x, y, scale, flip) {
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const c = grid[py * W + px];
        if (!c) continue;
        ctx.fillStyle = c;
        const dx = flip ? (W - 1 - px) : px;
        ctx.fillRect(x + dx * scale, y + py * scale, scale, scale);
      }
    }
  }

  /** Gambar efek tunggal (mis. hati, bola) ke grid kecil sendiri. */
  function composeEffect(name) {
    const fx = EFFECTS[name];
    const w = fx.map[0].length + 2;
    const h = fx.map.length + 2;
    const grid = new Array(w * h).fill(null);
    const ink = (x, y) => x >= 1 && y >= 1 && x <= w - 2 && y <= h - 2 && fx.map[y - 1][x - 1] !== '.';
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (ink(x, y)) grid[y * w + x] = fx.palette[fx.map[y - 1][x - 1]];
        else if (ink(x - 1, y) || ink(x + 1, y) || ink(x, y - 1) || ink(x, y + 1)) grid[y * w + x] = FX_OUTLINE;
      }
    }
    return { w, h, grid };
  }

  // ---------------------------------------------------------------------------
  // Validasi peta: semua baris sama panjang & semua huruf ada di palet.
  // ---------------------------------------------------------------------------

  function checkMap(where, map, pal) {
    const width = map[0].length;
    map.forEach((row, i) => {
      if (row.length !== width) throw new Error(`${where}: baris ${i} panjangnya ${row.length}, harusnya ${width}`);
      for (const ch of row) {
        if (ch !== '.' && !pal[ch]) throw new Error(`${where}: huruf '${ch}' tidak ada di palet`);
      }
    });
  }

  for (const [id, sp] of Object.entries(SPECIES)) {
    checkMap(id + '.head', sp.head, sp.palette);
    checkMap(id + '.body', sp.body, sp.palette);
    checkMap(id + '.leg', sp.leg, sp.palette);
    if (sp.sit) checkMap(id + '.sit', sp.sit.map, sp.palette);
    if (sp.hat) checkMap(id + '.hat', sp.hat.map, sp.palette);
    if (sp.tails) for (const [k, t] of Object.entries(sp.tails)) checkMap(`${id}.tails.${k}`, t.map, sp.palette);
  }
  for (const [id, fx] of Object.entries(EFFECTS)) checkMap('fx.' + id, fx.map, fx.palette);

  return { W, H, GROUND, SPECIES, ANIMS, EFFECTS, compose, composeEffect, draw };
});
