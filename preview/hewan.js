/* Preview semua hewan: kartu kenalan, galeri animasi per hewan, desktop mini berisi 4 hewan. */
(() => {
  'use strict';

  const C = window.CorgiArt;
  const SP = C.SPECIES;
  const ORDER = ['corgi', 'kucing', 'capybara', 'dino', 'panda', 'rakun'];
  const dpr = () => window.devicePixelRatio || 1;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const CORGI_SAY = {
    koran: 'Shh, reading the news', backflip: 'Watch this!', tarung: 'Come at me!', kentut: "Wasn't me!",
    gitar: 'Strum strum~', selfie: 'Say cheese!', joget: "Let's dance!",
  };
  const sayOf = (sp, id) => (SP[sp].say && SP[sp].say[id]) || CORGI_SAY[id] || '';
  const animOf = (sp, id) => (SP[sp].anims && SP[sp].anims[id]) || C.ANIMS[id];

  // ---------------------------------------------------------------------------
  // Grid → canvas 1× (di-cache), lalu digambar dengan skala tanpa blur.
  // ---------------------------------------------------------------------------

  const imgCache = new Map();
  function toCanvas(grid, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const col = grid[i];
      if (!col) continue;
      const n = parseInt(col.slice(1), 16);
      img.data[i * 4] = (n >> 16) & 255; img.data[i * 4 + 1] = (n >> 8) & 255; img.data[i * 4 + 2] = n & 255; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function frameOf(sp, v, anim, f) {
    const key = sp + '/' + v + '/' + anim + '/' + f;
    let e = imgCache.get(key);
    if (!e) { const fr = C.compose(v, anim, f, SP[sp].shape); e = { fr, img: toCanvas(fr.grid, fr.w, fr.h) }; imgCache.set(key, e); }
    return e;
  }
  function blit(g, img, x, y, s, flip) {
    g.save();
    g.imageSmoothingEnabled = false;
    if (flip) { g.translate(x + img.width * s, y); g.scale(-1, 1); g.drawImage(img, 0, 0, img.width * s, img.height * s); }
    else g.drawImage(img, x, y, img.width * s, img.height * s);
    g.restore();
  }
  /** cx = tengah kotak 64×64, gy = garis tanah. */
  function drawPet(g, sp, v, anim, f, cx, gy, s, flip) {
    const { fr, img } = frameOf(sp, v, anim, f);
    const left = flip ? fr.w - fr.ox - C.SIZE : fr.ox;
    const x = Math.round(cx - (left + C.SIZE / 2) * s);
    const y = Math.round(gy - (fr.oy + C.GROUND) * s);
    blit(g, img, x, y, s, flip);
    return { x, y, s, fr, flip };
  }
  const loopFrame = (sp, anim, t) => { const a = animOf(sp, anim); return Math.floor(t * a.fps) % a.frames; };
  function fitCanvas(c, w, h) {
    c.style.width = w + 'px'; c.style.height = h + 'px';
    c.width = Math.round(w * dpr()); c.height = Math.round(h * dpr());
    const g = c.getContext('2d');
    g.setTransform(dpr(), 0, 0, dpr(), 0, 0);
    return g;
  }
  function segment(el, onPick) {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      el.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      onPick(b.dataset.v);
    });
  }

  const painters = [];
  let galleryPainters = [];
  let current = 'corgi';
  let variant = Object.keys(SP.corgi.variants)[0];

  // ---------------------------------------------------------------------------
  // Kartu kenalan
  // ---------------------------------------------------------------------------

  const lineup = document.getElementById('lineup');
  for (const sp of ORDER) {
    const vs = Object.keys(SP[sp].variants);
    const el = document.createElement('div');
    el.className = 'cmp';
    el.style.cursor = 'pointer';
    const names = vs.map((v) => SP[sp].variants[v].name).join(' & ');
    el.innerHTML = `<canvas></canvas><div class="name">${SP[sp].label}</div><div class="desc">${names}</div>`;
    const g = fitCanvas(el.querySelector('canvas'), 210, 120);
    painters.push((t) => {
      g.clearRect(0, 0, 210, 120);
      drawPet(g, sp, vs[0], 'idle', loopFrame(sp, 'idle', t), 58, 112, 1.5, false);
      drawPet(g, sp, vs[1], 'idle', loopFrame(sp, 'idle', t + 0.4), 152, 112, 1.5, true);
    });
    el.addEventListener('click', () => { selectSpecies(sp); document.getElementById('tabs').scrollIntoView({ behavior: 'smooth' }); });
    lineup.appendChild(el);
  }

  // ---------------------------------------------------------------------------
  // Tab hewan + galeri
  // ---------------------------------------------------------------------------

  const tabs = document.getElementById('tabs');
  for (const sp of ORDER) {
    const b = document.createElement('button');
    b.className = 'tab';
    b.dataset.v = sp;
    const cv = document.createElement('canvas');
    b.appendChild(cv);
    b.appendChild(document.createTextNode(SP[sp].label));
    const g = fitCanvas(cv, 40, 40);
    const v0 = Object.keys(SP[sp].variants)[0];
    painters.push((t) => { g.clearRect(0, 0, 40, 40); drawPet(g, sp, v0, 'idle', loopFrame(sp, 'idle', t), 20, 38, 0.6, false); });
    tabs.appendChild(b);
  }
  tabs.addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) selectSpecies(b.dataset.v); });

  function card(parent, sp, id) {
    const a = animOf(sp, id);
    const s = 2;
    const jump = a.guide === 'jump';
    const roam = id === 'hangMove';   // gelantungan pindah: kartu lebar, pet bergeser bolak-balik di bawah tepi
    const ballCard = a.guide === 'ball'; // sundul bola: bola menggelinding menjauh lalu kembali
    const w = (jump || roam || ballCard ? 150 : a.w || 64) * s, h = (jump ? 112 : a.h || 64) * s;
    const el = document.createElement('div');
    el.className = 'card' + (a.duo || jump || roam || ballCard || (a.w || 64) >= 128 ? ' wide' : '');
    const draft = (C.DRAFT || []).includes(id) ? ' <span class="badge">baru · belum di app</span>' : '';
    el.innerHTML = `<div class="stage"></div><div class="label">${a.label}${draft}</div><div class="note">${a.note}</div>`;
    const cv = document.createElement('canvas');
    el.querySelector('.stage').appendChild(cv);
    const g = fitCanvas(cv, w, h);
    parent.appendChild(el);
    // Manjat / gelantungan: gambar dinding (kanan) atau tepi atas yang dipegang.
    let grip = null;
    if (a.guide === 'ceil') {
      grip = 1e9;
      for (let f = 0; f < a.frames; f++) {
        const fr = C.compose(Object.keys(SP[sp].variants)[0], id, f, SP[sp].shape);
        const i = fr.grid.findIndex((c) => c);
        if (i >= 0) grip = Math.min(grip, Math.floor(i / fr.w));
      }
    }
    if (jump) {
      galleryPainters.push((t) => { g.clearRect(0, 0, w, h); jumpScene(g, sp, id, t, s); });
      return;
    }
    if (ballCard) {
      galleryPainters.push((t) => { g.clearRect(0, 0, w, h); ballScene(g, sp, id, t, s, h); });
      return;
    }
    galleryPainters.push((t) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = 'rgba(70, 80, 110, .35)';
      if (a.guide === 'wall') g.fillRect(w - 3, 0, 3, h);
      if (grip != null) g.fillRect(0, Math.max(0, grip * s - 3), w, 3);
      const { img } = frameOf(sp, variant, id, loopFrame(sp, id, t));
      if (roam) {
        // Sama dengan app: 24 piksel sprite per detik, balik arah di ujung kartu.
        const span = 150 - (a.w || 64), per = span / 24, k = t % (2 * per);
        const right = k < per, x = right ? k * 24 : span - (k - per) * 24;
        blit(g, img, Math.round(x) * s, 0, s, !right);
        return;
      }
      blit(g, img, 0, 0, s, false);
    });
  }

  // Adegan kartu lompat: dari lantai naik ke atap jendela, diam sebentar, lalu loncat turun lagi.
  function jumpScene(g, sp, id, t, s) {
    const FLOOR = 106, TOP = 64, WX = 78, A = 34, B = 112;
    g.fillStyle = 'rgba(70, 80, 110, .25)';
    g.fillRect(0, FLOOR * s, 150 * s, s);
    g.fillStyle = '#9AA1AE'; g.fillRect(WX * s, TOP * s, (150 - WX) * s, (FLOOR - TOP) * s);
    g.fillStyle = '#DADDE4'; g.fillRect((WX + 1) * s, (TOP + 1) * s, (148 - WX) * s, 8 * s);
    g.fillStyle = '#F4F5F8'; g.fillRect((WX + 1) * s, (TOP + 9) * s, (148 - WX) * s, (FLOOR - TOP - 9) * s);
    ['#FF5F57', '#FEBC2E', '#28C840'].forEach((c, k) => { g.fillStyle = c; g.fillRect((WX + 5 + k * 6) * s, (TOP + 4) * s, 3 * s, 3 * s); });
    const lerp = (a, b, p) => a + (b - a) * p;
    const air = (p, hop) => (p < 0.12 ? 2 : p < 0.42 && hop ? 3 : p < 0.58 && hop ? 4 : p < 0.3 ? 3 : 5);
    const k = t % 4.2;
    let f, cx, gy, flip = false, anim = id;
    if (k < 0.5) { f = k < 0.25 ? 0 : 1; cx = A; gy = FLOOR; }
    else if (k < 1.1) { const p = (k - 0.5) / 0.6; f = air(p, true); cx = lerp(A, B, p); gy = lerp(FLOOR, TOP, p) - 30 * 4 * p * (1 - p); }
    else if (k < 1.4) { f = k < 1.25 ? 6 : 7; cx = B; gy = TOP; }
    else if (k < 2.3) { anim = 'idle'; f = loopFrame(sp, 'idle', k); cx = B; gy = TOP; }
    else if (k < 2.7) { f = k < 2.5 ? 0 : 1; cx = B; gy = TOP; flip = true; }
    else if (k < 3.2) { const p = (k - 2.7) / 0.5; f = air(p, false); cx = lerp(B, A, p); gy = lerp(TOP, FLOOR, p) - 10 * 4 * p * (1 - p); flip = true; }
    else if (k < 3.5) { f = k < 3.35 ? 6 : 7; cx = A; gy = FLOOR; flip = true; }
    else { anim = 'idle'; f = loopFrame(sp, 'idle', k); cx = A; gy = FLOOR; flip = true; }
    drawPet(g, sp, variant, anim, f, Math.round(cx) * s, Math.round(gy) * s, s, flip);
  }

  // Adegan kartu sundul bola: kuda-kuda, sundul, bola menggelinding ke kanan dan pelan-pelan balik.
  const ballImg = (() => { const it = C.composeItem('bola'); return toCanvas(it.grid, it.w, it.h); })();
  function ballScene(g, sp, id, t, s, h) {
    const a = animOf(sp, id), dur = a.frames / a.fps, per = dur + 2.2;
    const k = t % per;
    const f = k < dur ? Math.floor(k * a.fps) : a.frames - 1;
    const fr = frameOf(sp, variant, id, f).fr;
    const gy = (fr.oy + C.GROUND) * s;
    const hit = 5 / a.fps;                 // frame sundul
    const x0 = 58;                         // bola diam di depan moncong
    let bx = x0, spin = 0;
    if (k > hit) {
      const u = k - hit, T = per - hit;
      const out = Math.min(1, u / (T * 0.45)), back = Math.max(0, (u - T * 0.55) / (T * 0.45));
      bx = x0 + 74 * (1 - (1 - out) ** 2) - 74 * back * back * (3 - 2 * back) * 1;
      spin = bx / 4;
    }
    g.fillStyle = 'rgba(70, 80, 110, .25)';
    g.fillRect(0, gy, 150 * s, s);
    blit(g, frameOf(sp, variant, k < dur ? id : 'idle', k < dur ? f : loopFrame(sp, 'idle', t)).img, 0, 0, s, false);
    g.save();
    g.imageSmoothingEnabled = false;
    const cx = (bx + 12) * s, cy = gy - 4 * s;
    g.translate(cx, cy); g.rotate(spin); g.drawImage(ballImg, -12 * s, -11 * s, 24 * s, 16 * s);
    g.restore();
  }

  // Galeri item Tahap 3: makanan favorit tiap hewan + bola (ukuran asli 24×16, diperbesar 4×).
  (function itemGallery() {
    const box = document.getElementById('grid-items');
    if (!box) return;
    const list = ORDER.map((sp) => {
      const food = C.FOOD_OF[SP[sp].shape];
      return { id: food, label: C.FOOD_LABEL[food], note: 'Favorit ' + SP[sp].label };
    }).concat([{ id: 'bola', label: 'Bola', note: 'Mainan untuk semua hewan' }]);
    for (const it of list) {
      const el = document.createElement('div');
      el.className = 'card';
      el.innerHTML = `<div class="stage"></div><div class="label">${it.label}</div><div class="note">${it.note}</div>`;
      const cv = document.createElement('canvas');
      el.querySelector('.stage').appendChild(cv);
      const g = fitCanvas(cv, 96, 64);
      const im = C.composeItem(it.id);
      blit(g, toCanvas(im.grid, im.w, im.h), 0, 0, 4, false);
      box.appendChild(el);
    }
  })();

  function selectSpecies(sp) {
    current = sp;
    tabs.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.v === sp));
    const segV = document.getElementById('seg-variant');
    segV.innerHTML = '';
    Object.entries(SP[sp].variants).forEach(([id, v], i) => {
      const b = document.createElement('button');
      b.dataset.v = id; b.textContent = `${v.name} · ${v.desc}`;
      if (i === 0) b.classList.add('active');
      segV.appendChild(b);
    });
    variant = Object.keys(SP[sp].variants)[0];
    galleryPainters = [];
    const gb = document.getElementById('grid-basic'), gw = document.getElementById('grid-weird');
    gb.innerHTML = ''; gw.innerHTML = '';
    SP[sp].basic.concat(C.DRAFT || []).forEach((id) => card(gb, sp, id));
    SP[sp].weird.forEach((id) => card(gw, sp, id));
    document.getElementById('weird-title').textContent = `Animasi random yang aneh — ${SP[sp].label} (${SP[sp].weird.length})`;
    buildWeirdButtons();
  }
  segment(document.getElementById('seg-variant'), (v) => { variant = v; });

  // ---------------------------------------------------------------------------
  // Desktop mini
  // ---------------------------------------------------------------------------

  const pg = document.getElementById('playground');
  const cv = document.getElementById('play');
  let g = null, W = 0, H = 0;
  let S = 2;
  let freq = 'often';
  const ground = () => H - 14;
  const HAPPY = ['Hehe', 'More please', 'That feels nice', 'Hi!'];
  const now = () => performance.now() / 1000;

  const pets = [
    { sp: 'corgi', v: 'merah', xFrac: 0.1, dir: 1 },
    { sp: 'kucing', v: 'oren', xFrac: 0.3, dir: -1 },
    { sp: 'capybara', v: 'coklat', xFrac: 0.5, dir: 1 },
    { sp: 'dino', v: 'hijau', xFrac: 0.7, dir: -1 },
    { sp: 'panda', v: 'hitam', xFrac: 0.85, dir: -1 },
    { sp: 'rakun', v: 'abu', xFrac: 0.95, dir: -1 },
  ].map((p) => Object.assign(p, { x: 0, y: 0, anim: 'idle', state: 'idle', t0: 0, until: 0, vx: 0, vy: 0, air: false, drag: false, rub: 0, bubble: null }));
  const weirdOf = (p) => SP[p.sp].weird.filter((id) => !animOf(p.sp, id).duo);
  const poops = [];
  let nextWeird = 0;
  let lastWeird = null;
  const weirdGap = () => (freq === 'often' ? rand(4, 7) : rand(25, 50));

  function layout() {
    const r = pg.getBoundingClientRect();
    W = r.width; H = r.height;
    g = fitCanvas(cv, W, H);
    for (const p of pets) { p.x = clamp(p.x, 34 * S, W - 34 * S); if (!p.air && !p.drag) p.y = ground(); }
  }
  function setState(p, state, anim, dur) { p.state = state; p.anim = anim; p.t0 = now(); p.until = now() + dur; }
  function say(p, text, secs) { if (text) p.bubble = { text, until: now() + (secs || 2.2) }; }
  const animDur = (p, id) => { const a = animOf(p.sp, id); return a.frames / a.fps; };
  const busy = (p) => p.drag || p.air || p.state === 'weird';

  function choose(p) {
    const r = Math.random();
    if (r < 0.45) { p.dir = Math.random() < 0.5 ? -1 : 1; setState(p, 'walk', 'walk', rand(2, 5)); }
    else if (r < 0.7) setState(p, 'idle', 'idle', rand(2, 4));
    else if (r < 0.9) setState(p, 'sit', 'sit', rand(3, 6));
    else setState(p, 'sleep', 'sleep', rand(5, 8));
  }
  function startWeird(p, id) {
    if (busy(p)) return;
    setState(p, 'weird', id, animDur(p, id));
    say(p, sayOf(p.sp, id), 1.8);
  }
  function makeHappy(p) { setState(p, 'happy', 'happy', 1.4); say(p, pick(HAPPY), 1.6); }

  function update(p, dt, t) {
    if (p.drag) return;
    if (p.air) {
      p.vy += 1500 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const lo = 30 * S, hi = W - 30 * S;
      if (p.x < lo || p.x > hi) { p.x = clamp(p.x, lo, hi); p.vx *= -0.55; }
      if (p.y < 80 * S) { p.y = 80 * S; p.vy = Math.abs(p.vy) * 0.3; }
      if (p.y >= ground()) { p.y = ground(); p.air = false; p.vx = 0; p.vy = 0; setState(p, 'idle', 'idle', rand(1, 2)); }
      return;
    }
    if (p.state === 'walk') {
      p.x += p.dir * 18 * S * dt;
      if (p.x < 34 * S) { p.x = 34 * S; p.dir = 1; }
      if (p.x > W - 34 * S) { p.x = W - 34 * S; p.dir = -1; }
    }
    if (t >= p.until) {
      if (p.state === 'weird' && p.anim === 'koran') poops.push({ x: p.x - p.dir * 38.5 * S, t });
      choose(p);
    }
  }
  function scheduleWeird(t) {
    if (t < nextWeird) return;
    nextWeird = t + weirdGap();
    const free = pets.filter((p) => !busy(p));
    if (!free.length) return;
    const p = pick(free);
    const id = pick(weirdOf(p).filter((x) => x !== lastWeird));
    lastWeird = id;
    startWeird(p, id);
  }
  function frameFor(p, t) {
    const a = animOf(p.sp, p.anim);
    const f = Math.floor((t - p.t0) * a.fps);
    return p.state === 'weird' ? Math.min(f, a.frames - 1) : f % a.frames;
  }
  function drawBubble(p, top) {
    if (!p.bubble || now() > p.bubble.until) { p.bubble = null; return; }
    g.font = '600 12.5px -apple-system, BlinkMacSystemFont, sans-serif';
    const tw = g.measureText(p.bubble.text).width;
    const bw = tw + 18, bh = 24;
    const x = clamp(p.x - bw / 2, 6, W - bw - 6), y = Math.max(30, top - bh - 6);
    g.fillStyle = 'rgba(255,255,255,.96)';
    g.strokeStyle = 'rgba(60,40,30,.18)';
    g.beginPath(); g.roundRect(x, y, bw, bh, 10); g.fill(); g.stroke();
    const tx = clamp(p.x, x + 10, x + bw - 10);
    g.beginPath(); g.moveTo(tx - 5, y + bh); g.lineTo(tx, y + bh + 6); g.lineTo(tx + 5, y + bh); g.fill();
    g.fillStyle = '#2B2522';
    g.fillText(p.bubble.text, x + 9, y + 16.5);
  }
  function shadow(x, h) {
    const k = clamp(1 - h / (200 * S), 0.35, 1);
    g.fillStyle = `rgba(40, 30, 60, ${0.16 * k})`;
    g.beginPath(); g.ellipse(x, ground() + 1, 20 * S * k, 3.2 * S * k, 0, 0, Math.PI * 2); g.fill();
  }
  function render(t) {
    g.clearRect(0, 0, W, H);
    for (let i = poops.length - 1; i >= 0; i--) {
      const age = t - poops[i].t;
      if (age > 12) { poops.splice(i, 1); continue; }
      if (!imgCache.has('poop')) { const pp = C.composePoop(); imgCache.set('poop', { img: toCanvas(pp.grid, pp.w, pp.h) }); }
      g.globalAlpha = clamp((12 - age) / 2, 0, 1);
      blit(g, imgCache.get('poop').img, Math.round(poops[i].x - 8 * S), Math.round(ground() - 16 * S), S, false);
      g.globalAlpha = 1;
    }
    for (const p of pets) shadow(p.x, ground() - p.y);
    const order = pets.slice().sort((a, b) => (a.drag ? 1 : 0) - (b.drag ? 1 : 0));
    for (const p of order) {
      const anim = p.drag ? 'drag' : p.air ? 'fall' : p.anim;
      const f = p.drag || p.air ? loopFrame(p.sp, anim, t) : frameFor(p, t);
      p.drawn = drawPet(g, p.sp, p.v, anim, f, p.x, p.y, S, p.dir < 0);
    }
    for (const p of pets) drawBubble(p, p.y - 60 * S);
  }

  // --- input
  function local(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function hit(mx, my) {
    for (let i = pets.length - 1; i >= 0; i--) {
      const p = pets[i];
      const d = p.drawn;
      if (!d) continue;
      let sx = Math.floor((mx - d.x) / d.s), sy = Math.floor((my - d.y) / d.s);
      if (sx < 0 || sy < 0 || sx >= d.fr.w || sy >= d.fr.h) continue;
      if (d.flip) sx = d.fr.w - 1 - sx;
      if (d.fr.grid[sy * d.fr.w + sx]) return p;
    }
    return null;
  }
  let grab = null;
  cv.addEventListener('pointerdown', (e) => {
    const [mx, my] = local(e);
    const p = hit(mx, my);
    if (!p || (busy(p) && !p.air)) return;
    cv.setPointerCapture(e.pointerId);
    grab = { p, sx: mx, sy: my, moved: false, lx: mx, ly: my, lt: now(), vx: 0, vy: 0 };
  });
  cv.addEventListener('pointermove', (e) => {
    const [mx, my] = local(e);
    if (grab) {
      const p = grab.p;
      if (!grab.moved && Math.hypot(mx - grab.sx, my - grab.sy) > 5) {
        grab.moved = true; p.drag = true; p.air = false; p.bubble = null;
        say(p, 'Whoa whoa whoa!', 1.2);
      }
      if (grab.moved) {
        const dt = Math.max(1 / 240, now() - grab.lt);
        grab.vx = grab.vx * 0.5 + ((mx - grab.lx) / dt) * 0.5;
        grab.vy = grab.vy * 0.5 + ((my - grab.ly) / dt) * 0.5;
        grab.lx = mx; grab.ly = my; grab.lt = now();
        p.x = mx - p.dir * 8 * S;
        p.y = my + 50 * S;
      }
      return;
    }
    const p = hit(mx, my);
    cv.style.cursor = p ? 'grab' : 'default';
    if (p && !busy(p) && p.state !== 'happy') {
      p.rub += Math.hypot(e.movementX || 0, e.movementY || 0);
      if (p.rub > 260) { p.rub = 0; makeHappy(p); }
    }
  });
  function release() {
    if (!grab) return;
    const p = grab.p;
    if (!grab.moved) makeHappy(p);
    else {
      p.drag = false;
      if (p.y < ground() - 2) { p.air = true; p.vx = clamp(grab.vx, -1400, 1400); p.vy = clamp(grab.vy, -1600, 1400); }
      else { p.y = ground(); setState(p, 'idle', 'idle', 1); }
    }
    grab = null;
  }
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);

  // --- toolbar
  segment(document.getElementById('seg-size'), (v) => { S = Number(v); layout(); });
  segment(document.getElementById('seg-freq'), (v) => { freq = v; nextWeird = now() + weirdGap(); });
  segment(document.getElementById('seg-wall'), (v) => pg.classList.toggle('dark', v === 'dark'));
  function buildWeirdButtons() {
    const bar = document.getElementById('weird-buttons');
    const p = pets.find((q) => q.sp === current);
    bar.innerHTML = `<span class="group">Suruh ${SP[p.sp].variants[p.v].name} (${SP[p.sp].label.toLowerCase()}):</span>`;
    for (const id of weirdOf(p)) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = animOf(p.sp, id).label;
      b.addEventListener('click', () => startWeird(p, id));
      bar.appendChild(b);
    }
  }
  function tickClock() {
    document.getElementById('clock').textContent = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  // --- mulai
  selectSpecies('corgi');
  layout();
  for (const p of pets) { p.x = W * p.xFrac; p.y = ground(); choose(p); }
  nextWeird = now() + 2.5;
  window.addEventListener('resize', layout);
  tickClock(); setInterval(tickClock, 15000);

  let last = now();
  function loop() {
    const t = now();
    const dt = Math.min(0.05, t - last);
    last = t;
    for (const fn of painters) fn(t);
    for (const fn of galleryPainters) fn(t);
    for (const p of pets) update(p, dt, t);
    scheduleWeird(t);
    render(t);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  window.__hewanPreview = { pets, startWeird, selectSpecies };
})();
