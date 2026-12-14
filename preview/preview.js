/* Halaman preview: galeri animasi + desktop mini untuk mencoba interaksi. */
(() => {
  'use strict';

  const A = window.PetArt;
  const IDS = Object.keys(A.SPECIES);
  const dpr = () => window.devicePixelRatio || 1;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const INFO = {
    cat: 'Oranye, kalem, hobi tiduran.',
    dog: 'Ceria, ekornya goyang terus.',
    capybara: 'Santai banget, bawa jeruk di kepala.',
    rabbit: 'Lompat-lompat, telinganya panjang.',
  };

  const NOTES = {
    idle: 'Santai, napas & kedip',
    walk: 'Jalan-jalan di layar',
    run: 'Ngejar bola atau kursor',
    sit: 'Istirahat sebentar',
    sleep: 'Saat kamu lama nggak pakai laptop',
    eat: 'Waktu dikasih makan',
    happy: 'Saat dielus atau diklik',
    drag: 'Saat kamu pegang pakai kursor',
    fall: 'Dilempar atau jatuh dari jendela',
    climb: 'Manjat tepi layar',
    ceiling: 'Jalan di tepi atas layar',
  };

  const CHATTER = [
    'You got this!', "Don't forget to drink water~", 'Pet me pls', 'Hehe',
    "Let's take a break", "I'm hungry...", 'Whatcha working on?',
  ];

  // ---------------------------------------------------------------------------
  // Cache sprite → canvas kecil 1×, digambar ulang dengan skala tanpa blur.
  // ---------------------------------------------------------------------------

  const imgCache = new Map();

  function toCanvas(grid, w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const col = grid[y * w + x];
        if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
      }
    }
    return c;
  }

  function frameImg(id, anim, f) {
    const key = id + '/' + anim + '/' + f;
    let c = imgCache.get(key);
    if (!c) { c = toCanvas(A.compose(id, anim, f), A.W, A.H); imgCache.set(key, c); }
    return c;
  }

  function fxImg(name) {
    const key = 'fx/' + name;
    let c = imgCache.get(key);
    if (!c) { const e = A.composeEffect(name); c = toCanvas(e.grid, e.w, e.h); imgCache.set(key, c); }
    return c;
  }

  const frameAt = (anim, t) => Math.floor(t * A.ANIMS[anim].fps) % A.ANIMS[anim].frames;

  function blit(g, img, x, y, s, flip) {
    g.save();
    g.imageSmoothingEnabled = false;
    if (flip) {
      g.translate(x + img.width * s, y);
      g.scale(-1, 1);
      g.drawImage(img, 0, 0, img.width * s, img.height * s);
    } else {
      g.drawImage(img, x, y, img.width * s, img.height * s);
    }
    g.restore();
  }

  // ---------------------------------------------------------------------------
  // Dua gaya gambar dengan cara pakai yang sama.
  // Semua ukuran dalam "kotak" size×size piksel; kaki di tengah bawah kotak.
  // ---------------------------------------------------------------------------

  const V = window.VectorPets;
  const STYLES = {
    pixel: {
      intro: 'Gaya pixel art: digambar 32×32 piksel lalu diperbesar tanpa blur, seperti game retro.',
      note: 'Kotak-kotak retro, animasi per frame.',
      draw: (g, id, anim, t, x, y, size, flip) => blit(g, frameImg(id, anim, frameAt(anim, t)), x, y, size / A.W, flip),
      bowl: (g, cx, floorY, size) => {
        const s = size / A.W;
        blit(g, fxImg('bowl'), cx - 5.5 * s, floorY - 6 * s, s, false);
      },
      ball: (g, cx, cy, size) => {
        const s = size / A.W;
        blit(g, fxImg('ball'), cx - 3.5 * s, cy - 3.5 * s, s, false);
      },
      eatOffset: (id) => pixelEatOffset(id) / A.W,
    },
    vector: {
      intro: 'Gaya kartun halus: digambar dengan bentuk vektor, jadi tetap mulus di ukuran berapa pun dan gerakannya lentur tanpa patah-patah.',
      note: 'Bulat, mulus, gerakan lentur.',
      draw: (g, id, anim, t, x, y, size, flip, bodyOnly) => V.draw(g, id, anim, t, x, y, size, flip, bodyOnly),
      bowl: (g, cx, floorY, size) => V.drawBowl(g, cx, floorY, size),
      ball: (g, cx, cy, size) => V.drawBall(g, cx, cy, size),
      eatOffset: (id) => V.eatOffset(id) / 100,
    },
  };
  let style = 'vector';

  function fitCanvas(c) {
    const r = c.getBoundingClientRect();
    const w = Math.round(r.width * dpr());
    const h = Math.round(r.height * dpr());
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    return { w, h };
  }

  function paintLoop(cv, id, anim, t) {
    const { w, h } = fitCanvas(cv);
    const g = cv.getContext('2d');
    g.clearRect(0, 0, w, h);
    STYLES[style].draw(g, id, anim, t, 0, 0, w, false);
  }

  // ---------------------------------------------------------------------------
  // Kartu kenalan + galeri animasi
  // ---------------------------------------------------------------------------

  const lineupEls = [];
  let galleryEls = [];
  const lineupBox = document.getElementById('lineup');
  const tabsBox = document.getElementById('tabs');
  const gridBox = document.getElementById('anim-grid');

  for (const id of IDS) {
    const card = document.createElement('div');
    card.className = 'pet-card';
    card.innerHTML = `<canvas></canvas><div class="name">${A.SPECIES[id].name}</div><div class="desc">${INFO[id] || ''}</div>`;
    const entry = { id, card, cv: card.querySelector('canvas'), hover: false };
    card.addEventListener('mouseenter', () => { entry.hover = true; });
    card.addEventListener('mouseleave', () => { entry.hover = false; });
    card.addEventListener('click', () => {
      selectPet(id);
      document.getElementById('gallery-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    lineupBox.appendChild(card);
    lineupEls.push(entry);

    const tab = document.createElement('button');
    tab.className = 'tab';
    tab.textContent = A.SPECIES[id].name;
    tab.dataset.id = id;
    tab.addEventListener('click', () => selectPet(id));
    tabsBox.appendChild(tab);
  }

  function noteFor(id, anim) {
    if (id === 'rabbit' && (anim === 'walk' || anim === 'run')) return 'Kelinci geraknya lompat-lompat';
    return NOTES[anim] || '';
  }

  function selectPet(id) {
    for (const t of tabsBox.children) t.classList.toggle('active', t.dataset.id === id);
    for (const e of lineupEls) e.card.classList.toggle('active', e.id === id);
    document.getElementById('gallery-title').textContent = `Semua gerakan — ${A.SPECIES[id].name}`;
    gridBox.innerHTML = '';
    galleryEls = [];
    for (const anim of Object.keys(A.ANIMS)) {
      const a = A.ANIMS[anim];
      const card = document.createElement('div');
      card.className = 'anim-card';
      card.innerHTML = `<canvas></canvas><div class="label">${a.label}</div><div class="note">${noteFor(id, anim)}</div>`;
      gridBox.appendChild(card);
      galleryEls.push({ id, anim, cv: card.querySelector('canvas') });
    }
  }
  selectPet('cat');

  // ---------------------------------------------------------------------------
  // Desktop mini
  // ---------------------------------------------------------------------------

  const pg = document.getElementById('playground');
  const pcv = document.getElementById('play');
  const pctx = pcv.getContext('2d');
  const MENU_H = 24;
  const GRAVITY = 2200;
  let S = 3;
  let PW = 0;
  let PH = 0;
  let floor = { x0: -1e9, x1: 1e9, y: 400, kind: 'floor' };
  let winPlat = { x0: 0, x1: 0, y: 0, kind: 'window' };
  const pets = [];
  let bowl = null;
  let ball = null;
  let drag = null;
  let lastMouse = null;

  const half = () => 10 * S;

  function layout() {
    const r = pg.getBoundingClientRect();
    PW = r.width;
    PH = r.height;
    pcv.width = Math.round(PW * dpr());
    pcv.height = Math.round(PH * dpr());
    const w = document.getElementById('mockwin').getBoundingClientRect();
    const k = document.getElementById('dock').getBoundingClientRect();
    floor.y = Math.round(k.top - r.top);
    winPlat.x0 = w.left - r.left + 4;
    winPlat.x1 = w.right - r.left - 4;
    winPlat.y = Math.round(w.top - r.top);
    for (const p of pets) {
      if (p.plat) p.y = p.plat.y;
      p.x = clamp(p.x, half(), PW - half());
    }
  }

  function setState(p, state, dur) {
    p.state = state;
    p.anim = state;
    p.st = 0;
    p.at = 0;
    p.dur = dur || 0;
  }

  function say(p, text, secs) {
    p.bubble = { text, until: performance.now() + (secs || 2.4) * 1000 };
  }

  function addPet(id, x, plat) {
    const p = {
      id, x, y: plat.y, vx: 0, vy: 0, face: Math.random() < 0.5 ? 1 : -1,
      state: 'idle', anim: 'idle', st: 0, at: Math.random() * 5, dur: 1 + Math.random() * 2,
      plat, target: null, bubble: null, petAcc: 0, wall: 0, climbTop: 0, fallFrom: 0,
    };
    pets.push(p);
    return p;
  }

  function removePet(id) {
    const i = pets.findIndex((p) => p.id === id);
    if (i >= 0) pets.splice(i, 1);
  }

  function choose(p) {
    p.target = null;
    const r = Math.random();
    if (r < 0.42) { p.face = Math.random() < 0.5 ? -1 : 1; setState(p, 'walk', 2 + Math.random() * 4); }
    else if (r < 0.62) setState(p, 'idle', 2 + Math.random() * 3);
    else if (r < 0.82) setState(p, 'sit', 4 + Math.random() * 5);
    else if (r < 0.9) { p.face = Math.random() < 0.5 ? -1 : 1; setState(p, 'run', 1 + Math.random() * 1.5); }
    else setState(p, 'sleep', 8 + Math.random() * 8);
    if (p.state !== 'sleep' && Math.random() < 0.14) say(p, pick(CHATTER));
  }

  function makeHappy(p, text) {
    p.target = null;
    setState(p, 'happy', 1.2);
    if (text) say(p, text);
  }

  function startFall(p, vx, vy) {
    p.plat = null;
    p.target = null;
    p.vx = vx;
    p.vy = vy;
    p.fallFrom = p.y;
    setState(p, 'fall', 99);
  }

  function land(p, plat) {
    p.y = plat.y;
    p.plat = plat;
    p.vx = 0;
    p.vy = 0;
    setState(p, 'idle', 0.8 + Math.random());
    if (p.y - p.fallFrom > 120) say(p, pick(['Hup!', 'Nailed it!', 'Hehe, fun']), 1.6);
  }

  function startClimb(p, side) {
    p.wall = side;
    p.plat = null;
    p.target = null;
    setState(p, 'climb', 99);
    p.x = side < 0 ? 16 * S : PW - 16 * S;
    p.y = floor.y - 16 * S;
    const top = MENU_H + 20 + 16 * S;
    const bottom = floor.y - 16 * S - 60;
    p.climbTop = bottom > top ? top + Math.random() * (bottom - top) : top;
  }

  // Jarak dari tengah sprite ke mangkuk di animasi makan (dalam piksel sprite).
  function pixelEatOffset(id) {
    const sp = A.SPECIES[id];
    return sp.stand.pos[0] + sp.stand.head[0] + 1 + sp.mouth[0] - 3 + 4.5 - A.W / 2;
  }

  function targetPoint(p) {
    if (p.target === 'bowl' && bowl) {
      p.face = bowl.x >= p.x ? 1 : -1;
      return bowl.x - p.face * STYLES[style].eatOffset(p.id) * 32 * S;
    }
    if (p.target === 'ball' && ball) {
      p.face = ball.x >= p.x ? 1 : -1;
      return ball.x - p.face * 7 * S;
    }
    return null;
  }

  function arrive(p) {
    if (p.target === 'bowl' && bowl) {
      bowl = null;
      p.target = null;
      setState(p, 'eat', 3.2);
      say(p, 'Nom nom~');
    } else if (p.target === 'ball' && ball) {
      if (ball.y > floor.y - 14 * S) {
        ball.vx = p.face * (220 + Math.random() * 240);
        ball.vy = -(280 + Math.random() * 240);
        makeHappy(p, Math.random() < 0.4 ? pick(['Got it!', 'Hiyaa!']) : null);
      } else {
        p.target = null;
        setState(p, 'idle', 0.25);
      }
    } else {
      choose(p);
    }
  }

  const BUSY = new Set(['drag', 'fall', 'climb', 'eat', 'happy']);

  function assignChores() {
    if (bowl && !pets.some((p) => p.target === 'bowl')) {
      let best = null;
      for (const p of pets) {
        if (p.plat !== floor || BUSY.has(p.state)) continue;
        if (!best || Math.abs(p.x - bowl.x) < Math.abs(best.x - bowl.x)) best = p;
      }
      if (best) {
        if (best.state === 'sleep') say(best, 'Ooh, food!');
        best.target = 'bowl';
        setState(best, Math.abs(best.x - bowl.x) > 220 ? 'run' : 'walk', 99);
      }
    }
    if (ball) {
      for (const p of pets) {
        if (p.target || p.plat !== floor || BUSY.has(p.state) || p.state === 'sleep') continue;
        p.target = 'ball';
        setState(p, 'run', 99);
      }
    }
  }

  function updatePet(p, dt, now) {
    p.st += dt;
    p.at += dt;
    p.petAcc = Math.max(0, p.petAcc - 140 * dt);
    if (p.bubble && now > p.bubble.until) p.bubble = null;

    switch (p.state) {
      case 'idle':
      case 'sit':
      case 'sleep':
      case 'happy':
      case 'eat':
        if (p.st >= p.dur) {
          if (p.state === 'eat') say(p, 'So full!');
          choose(p);
        }
        break;

      case 'walk':
      case 'run': {
        const speed = (p.state === 'run' ? 32 : 11) * S;
        if (p.target) {
          const tx = targetPoint(p);
          if (tx === null) { choose(p); break; }
          if (Math.abs(tx - p.x) <= speed * dt + 1) { p.x = clamp(tx, half(), PW - half()); arrive(p); break; }
          p.face = tx >= p.x ? 1 : -1;
        }
        p.x += p.face * speed * dt;

        if (p.plat && p.plat.kind === 'window' && (p.x < p.plat.x0 || p.x > p.plat.x1)) {
          if (!p.target && Math.random() < 0.5) {
            p.x = clamp(p.x, p.plat.x0, p.plat.x1);
            p.face *= -1;
          } else {
            startFall(p, p.face * speed * 0.8, -120);
          }
          break;
        }
        if (p.x < half() || p.x > PW - half()) {
          const side = p.x < half() ? -1 : 1;
          p.x = clamp(p.x, half(), PW - half());
          if (p.plat === floor && !p.target && Math.random() < 0.45) startClimb(p, side);
          else p.face = -side;
          break;
        }
        if (!p.target && p.st >= p.dur) choose(p);
        break;
      }

      case 'climb':
        p.y -= 9 * S * dt;
        if (p.y <= p.climbTop) {
          p.y += 16 * S;
          p.x = p.wall < 0 ? half() + 2 : PW - half() - 2;
          if (Math.random() < 0.35) say(p, 'Wheee~', 1.4);
          startFall(p, -p.wall * (60 + Math.random() * 90), -60);
        }
        break;

      case 'fall': {
        const prevY = p.y;
        p.vy += GRAVITY * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < half()) { p.x = half(); p.vx = -p.vx * 0.5; }
        if (p.x > PW - half()) { p.x = PW - half(); p.vx = -p.vx * 0.5; }
        if (p.y - 24 * S < MENU_H && p.vy < 0) { p.y = MENU_H + 24 * S; p.vy = 0; }
        for (const pl of [winPlat, floor]) {
          if (p.vy >= 0 && prevY <= pl.y && p.y >= pl.y && p.x >= pl.x0 && p.x <= pl.x1) { land(p, pl); break; }
        }
        if (p.state === 'fall' && p.y > floor.y) land(p, floor);
        break;
      }

      default:
        break;
    }
  }

  function updateBall(dt, now) {
    if (!ball) return;
    const r = 3.5 * S;
    const prevY = ball.y;
    ball.vy += GRAVITY * 0.8 * dt;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < r) { ball.x = r; ball.vx = Math.abs(ball.vx) * 0.7; }
    if (ball.x > PW - r) { ball.x = PW - r; ball.vx = -Math.abs(ball.vx) * 0.7; }
    if (ball.y - r < MENU_H) { ball.y = MENU_H + r; ball.vy = Math.abs(ball.vy) * 0.5; }
    for (const pl of [winPlat, floor]) {
      if (ball.vy > 0 && prevY + r <= pl.y && ball.y + r >= pl.y && ball.x >= pl.x0 && ball.x <= pl.x1) {
        ball.y = pl.y - r;
        ball.vy = Math.abs(ball.vy) < 90 ? 0 : -ball.vy * 0.55;
      }
    }
    if (ball.y + r > floor.y) { ball.y = floor.y - r; ball.vy = Math.abs(ball.vy) < 90 ? 0 : -Math.abs(ball.vy) * 0.55; }
    if (ball.vy === 0) ball.vx *= Math.pow(0.35, dt);
    if (now - ball.born > 25000) {
      ball = null;
      for (const p of pets) if (p.target === 'ball') choose(p);
    }
  }

  // ----- gambar -----

  function spriteOrigin(p) {
    if (p.state === 'climb') return { x: p.x - 16 * S, y: p.y - 16 * S, flip: p.wall < 0 };
    return { x: p.x - 16 * S, y: p.y - 32 * S, flip: p.face < 0 };
  }

  function drawBubble(g, p) {
    const text = p.bubble.text;
    g.font = '600 12px -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif';
    const w = Math.ceil(g.measureText(text).width) + 16;
    const h = 22;
    const lift = p.state === 'climb' ? 16 : (p.state === 'drag' || p.state === 'fall' ? 24 : 18);
    const top = Math.max(MENU_H + 4, p.y - lift * S - h - 6);
    const left = clamp(p.x - w / 2, 4, PW - w - 4);
    const tipX = clamp(p.x, left + 10, left + w - 10);
    g.save();
    g.fillStyle = '#FFFFFF';
    g.strokeStyle = 'rgba(43, 37, 34, .18)';
    g.lineWidth = 1;
    g.beginPath();
    g.roundRect(left, top, w, h, 9);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(tipX - 5, top + h - 0.5);
    g.lineTo(tipX, top + h + 6);
    g.lineTo(tipX + 5, top + h - 0.5);
    g.fill();
    g.fillStyle = '#2B2522';
    g.textBaseline = 'middle';
    g.fillText(text, left + 8, top + h / 2 + 0.5);
    g.restore();
  }

  function renderPlay() {
    const d = dpr();
    pctx.setTransform(d, 0, 0, d, 0, 0);
    pctx.clearRect(0, 0, PW, PH);
    const st = STYLES[style];
    const size = 32 * S;
    if (bowl) st.bowl(pctx, bowl.x, floor.y, size);
    if (ball) st.ball(pctx, ball.x, ball.y, size);
    for (const p of pets) {
      const o = spriteOrigin(p);
      st.draw(pctx, p.id, p.anim, p.at, o.x, o.y, size, o.flip);
    }
    for (const p of pets) if (p.bubble) drawBubble(pctx, p);
  }

  // ----- mouse -----

  function local(e) {
    const r = pcv.getBoundingClientRect();
    return { mx: e.clientX - r.left, my: e.clientY - r.top };
  }

  // Cek apakah kursor kena badan hewan: gambar hewan ke kanvas kecil lalu
  // baca transparansi piksel di titik kursor (berlaku untuk kedua gaya).
  const hitCv = document.createElement('canvas');
  const hitG = hitCv.getContext('2d', { willReadFrequently: true });

  function hitPet(mx, my) {
    const size = 32 * S;
    for (let i = pets.length - 1; i >= 0; i--) {
      const p = pets[i];
      const o = spriteOrigin(p);
      const lx = mx - o.x;
      const ly = my - o.y;
      if (lx < 0 || ly < 0 || lx >= size || ly >= size) continue;
      hitCv.width = Math.ceil(size);
      hitCv.height = Math.ceil(size);
      STYLES[style].draw(hitG, p.id, p.anim, p.at, 0, 0, size, o.flip, true);
      if (hitG.getImageData(Math.floor(lx), Math.floor(ly), 1, 1).data[3] > 60) return p;
    }
    return null;
  }

  pcv.addEventListener('pointerdown', (e) => {
    const { mx, my } = local(e);
    const p = hitPet(mx, my);
    if (!p) return;
    pcv.setPointerCapture(e.pointerId);
    pets.splice(pets.indexOf(p), 1);
    pets.push(p);
    const now = performance.now();
    drag = { p, ox: 0, oy: 0, sx: mx, sy: my, moved: false, hist: [{ x: mx, y: my, t: now }] };
    if (p.state === 'climb') {
      p.y += 16 * S;
      drag.moved = true;
      p.plat = null;
      setState(p, 'drag', 99);
    }
    drag.ox = mx - p.x;
    drag.oy = my - p.y;
    pcv.style.cursor = 'grabbing';
  });

  pcv.addEventListener('pointermove', (e) => {
    const { mx, my } = local(e);
    if (drag) {
      const now = performance.now();
      drag.hist.push({ x: mx, y: my, t: now });
      if (drag.hist.length > 6) drag.hist.shift();
      const p = drag.p;
      if (!drag.moved && Math.hypot(mx - drag.sx, my - drag.sy) > 4) {
        drag.moved = true;
        p.plat = null;
        p.target = null;
        setState(p, 'drag', 99);
        if (Math.random() < 0.5) say(p, pick(['Waaa!', 'Where are we going?', 'Put me dowwn~']), 1.6);
      }
      if (drag.moved) {
        p.x = clamp(mx - drag.ox, half(), PW - half());
        p.y = clamp(my - drag.oy, MENU_H + 26 * S, PH + 10 * S);
      }
      return;
    }
    const p = hitPet(mx, my);
    pcv.style.cursor = p ? 'grab' : 'default';
    if (p && lastMouse && !BUSY.has(p.state)) {
      p.petAcc += Math.hypot(mx - lastMouse.x, my - lastMouse.y);
      if (p.petAcc > 260) {
        p.petAcc = 0;
        makeHappy(p, pick(['Hehe, that tickles~', 'That feels nice', 'More please']));
      }
    }
    lastMouse = { x: mx, y: my };
  });

  pcv.addEventListener('pointerleave', () => { lastMouse = null; });

  function endDrag() {
    if (!drag) return;
    const p = drag.p;
    if (!drag.moved) {
      if (p.state !== 'climb') makeHappy(p, pick(['Hi!', 'Hello~', "What's up?", 'You got this!']));
    } else {
      const h = drag.hist;
      const a = h[0];
      const b = h[h.length - 1];
      const stale = performance.now() - b.t > 90;
      const span = Math.max(16, b.t - a.t) / 1000;
      const vx = stale ? 0 : clamp((b.x - a.x) / span, -1600, 1600);
      const vy = stale ? 0 : clamp((b.y - a.y) / span, -1600, 1600);
      startFall(p, vx, vy);
    }
    drag = null;
    pcv.style.cursor = 'default';
  }
  pcv.addEventListener('pointerup', endDrag);
  pcv.addEventListener('pointercancel', endDrag);

  // ----- toolbar -----

  document.getElementById('btn-feed').addEventListener('click', () => {
    bowl = { x: 80 + Math.random() * Math.max(10, PW - 160) };
    for (const p of pets) if (p.target === 'bowl') p.target = null;
  });

  document.getElementById('btn-ball').addEventListener('click', () => {
    ball = {
      x: PW * (0.3 + Math.random() * 0.4), y: MENU_H + 20,
      vx: (Math.random() - 0.5) * 500, vy: 0, born: performance.now(),
    };
  });

  function segment(id, onPick) {
    const box = document.getElementById(id);
    for (const b of box.querySelectorAll('button')) {
      b.addEventListener('click', () => {
        for (const o of box.querySelectorAll('button')) o.classList.toggle('active', o === b);
        onPick(b.dataset.v);
      });
    }
  }
  segment('seg-size', (v) => {
    S = Number(v);
    for (const p of pets) if (p.state === 'climb') { p.y += 16 * S; startFall(p, 0, 0); }
    layout();
  });
  segment('seg-wall', (v) => {
    pg.classList.toggle('light', v === 'light');
    pg.classList.toggle('dark', v === 'dark');
  });

  function applyStyle(v) {
    style = v;
    document.getElementById('intro').textContent = STYLES[style].intro;
    document.getElementById('style-note').textContent = STYLES[style].note;
  }
  segment('seg-style', applyStyle);
  applyStyle(style);

  const checks = document.getElementById('pet-checks');
  checks.append('Hewan');
  for (const id of IDS) {
    const label = document.createElement('label');
    label.innerHTML = `<input type="checkbox" checked> ${A.SPECIES[id].name}`;
    label.querySelector('input').addEventListener('change', (e) => {
      if (e.target.checked) {
        const p = addPet(id, PW * (0.2 + Math.random() * 0.6), floor);
        p.y = MENU_H + 40;
        startFall(p, 0, 0);
      } else {
        removePet(id);
      }
    });
    checks.appendChild(label);
  }

  function tickClock() {
    const el = document.getElementById('clock');
    el.textContent = new Date().toLocaleString('id-ID', {
      weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    });
  }
  tickClock();
  setInterval(tickClock, 15000);

  // ----- mulai -----

  layout();
  new ResizeObserver(layout).observe(pg);
  addPet('cat', PW * 0.62, floor);
  addPet('dog', PW * 0.8, floor);
  addPet('capybara', (winPlat.x0 + winPlat.x1) / 2, winPlat);
  addPet('rabbit', PW * 0.35, floor);

  // Untuk debugging dari konsol browser.
  window.__playground = { pets, hit: hitPet, get style() { return style; }, get bowl() { return bowl; }, get ball() { return ball; }, get winPlat() { return winPlat; }, get floor() { return floor; } };

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    for (const e of lineupEls) paintLoop(e.cv, e.id, e.hover ? 'walk' : 'idle', t);
    for (const e of galleryEls) paintLoop(e.cv, e.id, e.anim, t);

    assignChores();
    for (const p of pets) updatePet(p, dt, now);
    updateBall(dt, now);
    renderPlay();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
