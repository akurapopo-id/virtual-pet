/* Preview corgi pixel art detail: perbandingan, galeri animasi, desktop mini. */
(() => {
  'use strict';

  const C = window.CorgiArt;
  const OLD = window.PetArt;
  const dpr = () => window.devicePixelRatio || 1;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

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

  function corgiFrame(v, anim, f) {
    const key = shape + '/' + v + '/' + anim + '/' + f;
    let e = imgCache.get(key);
    if (!e) { const fr = C.compose(v, anim, f, shape); e = { fr, img: toCanvas(fr.grid, fr.w, fr.h) }; imgCache.set(key, e); }
    return e;
  }

  function blit(g, img, x, y, s, flip) {
    g.save();
    g.imageSmoothingEnabled = false;
    if (flip) { g.translate(x + img.width * s, y); g.scale(-1, 1); g.drawImage(img, 0, 0, img.width * s, img.height * s); }
    else g.drawImage(img, x, y, img.width * s, img.height * s);
    g.restore();
  }

  /** Gambar frame corgi: cx = tengah kotak 64×64, gy = garis tanah (telapak). */
  function drawCorgi(g, v, anim, f, cx, gy, s, flip) {
    const { fr, img } = corgiFrame(v, anim, f);
    const left = flip ? fr.w - fr.ox - C.SIZE : fr.ox;
    const x = Math.round(cx - (left + C.SIZE / 2) * s);
    const y = Math.round(gy - (fr.oy + C.GROUND) * s);
    blit(g, img, x, y, s, flip);
    return { x, y, s, fr, flip };
  }

  const loopFrame = (anim, t) => Math.floor(t * C.ANIMS[anim].fps) % C.ANIMS[anim].frames;

  function fitCanvas(c, w, h) {
    c.style.width = w + 'px'; c.style.height = h + 'px';
    c.width = Math.round(w * dpr()); c.height = Math.round(h * dpr());
    const g = c.getContext('2d');
    g.setTransform(dpr(), 0, 0, dpr(), 0, 0);
    return g;
  }

  let variant = 'merah';
  let shape = 'bulat'; // B · Bulat imut (pilihanmu); 'klasik' = A
  const painters = [];

  // ---------------------------------------------------------------------------
  // Sebelum vs sesudah
  // ---------------------------------------------------------------------------

  (() => {
    const oldG = fitCanvas(document.getElementById('cmp-old'), 260, 230);
    const newG = fitCanvas(document.getElementById('cmp-new'), 260, 230);
    const oldImgs = [];
    for (let f = 0; f < OLD.ANIMS.idle.frames; f++) oldImgs.push(toCanvas(OLD.compose('dog', 'idle', f), OLD.W, OLD.H));
    painters.push((t) => {
      oldG.clearRect(0, 0, 260, 230);
      const fo = Math.floor(t * OLD.ANIMS.idle.fps) % OLD.ANIMS.idle.frames;
      blit(oldG, oldImgs[fo], 130 - 16 * 6, 214 - 32 * 6, 6, false);
      newG.clearRect(0, 0, 260, 230);
      drawCorgi(newG, variant, 'idle', loopFrame('idle', t), 126, 214, 3, false);
    });
  })();

  // ---------------------------------------------------------------------------
  // Galeri
  // ---------------------------------------------------------------------------

  function card(parent, id) {
    const a = C.ANIMS[id];
    const s = a.duo ? 2 : 2;
    const w = (a.w || 64) * s, h = (a.h || 64) * s;
    const el = document.createElement('div');
    el.className = 'card' + (a.duo ? ' wide' : '');
    el.innerHTML = `<div class="stage"></div><div class="label">${a.label}</div><div class="note">${a.note}</div>`;
    const cv = document.createElement('canvas');
    el.querySelector('.stage').appendChild(cv);
    const g = fitCanvas(cv, w, h);
    parent.appendChild(el);
    painters.push((t) => {
      g.clearRect(0, 0, w, h);
      const { img } = corgiFrame(variant, id, loopFrame(id, t));
      blit(g, img, 0, 0, s, false);
    });
  }

  C.BASIC.forEach((id) => card(document.getElementById('grid-basic'), id));
  C.WEIRD.forEach((id) => card(document.getElementById('grid-weird'), id));

  function segment(id, onPick) {
    const el = document.getElementById(id);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      el.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
      onPick(b.dataset.v);
    });
  }

  const segV = document.getElementById('seg-variant');
  Object.entries(C.VARIANTS).forEach(([id, v], i) => {
    const b = document.createElement('button');
    b.dataset.v = id; b.textContent = `${v.name} (${id === 'merah' ? 'merah' : 'tricolor'})`;
    if (i === 0) b.classList.add('active');
    segV.appendChild(b);
  });
  segment('seg-variant', (v) => { variant = v; });
  segment('seg-shape', (v) => { shape = v; });

  // ---------------------------------------------------------------------------
  // Desktop mini
  // ---------------------------------------------------------------------------

  const pg = document.getElementById('playground');
  const cv = document.getElementById('play');
  let g = null, W = 0, H = 0;
  let S = 2;
  let freq = 'often';
  const ground = () => H - 14;

  function layout() {
    const r = pg.getBoundingClientRect();
    W = r.width; H = r.height;
    g = fitCanvas(cv, W, H);
    for (const p of pets) { p.x = clamp(p.x, 34 * S, W - 34 * S); if (!p.air && !p.drag) p.y = ground(); }
  }

  const SAY = {
    koran: 'Shh, reading the news', backflip: 'Watch this!', tarung: 'Come at me!', kentut: "Wasn't me!",
    gitar: 'Strum strum~', selfie: 'Say cheese!', joget: "Let's dance!",
  };
  const HAPPY = ['Hehe', 'More please', 'That feels nice', 'Hi!'];

  const now = () => performance.now() / 1000;
  const pets = [
    { v: 'merah', x: 0, y: 0, dir: 1 },
    { v: 'tricolor', x: 0, y: 0, dir: -1 },
  ].map((p, i) => Object.assign(p, { anim: 'idle', state: 'idle', t0: 0, until: 0, vx: 0, vy: 0, air: false, drag: false, hidden: false, rub: 0, bubble: null, xFrac: i ? 0.72 : 0.3 }));
  const poops = [];
  let duo = null;
  let nextWeird = 0;
  let lastWeird = null;

  const weirdGap = () => (freq === 'often' ? rand(5, 9) : rand(25, 50));

  function setState(p, state, anim, dur) {
    p.state = state; p.anim = anim; p.t0 = now(); p.until = now() + dur;
  }
  function say(p, text, secs) { p.bubble = { text, until: now() + (secs || 2.2) }; }
  const animDur = (id) => C.ANIMS[id].frames / C.ANIMS[id].fps;
  const busy = (p) => p.drag || p.air || p.hidden || p.state === 'weird' || p.state === 'approach' || p.state === 'duo';

  function choose(p) {
    const r = Math.random();
    if (r < 0.45) { p.dir = Math.random() < 0.5 ? -1 : 1; setState(p, 'walk', 'walk', rand(2, 5)); }
    else if (r < 0.7) setState(p, 'idle', 'idle', rand(2, 4));
    else if (r < 0.9) setState(p, 'sit', 'sit', rand(3, 6));
    else setState(p, 'sleep', 'sleep', rand(5, 8));
  }

  function startWeird(p, id) {
    if (id === 'tarung') return startFight();
    if (busy(p)) return;
    setState(p, 'weird', id, animDur(id));
    say(p, SAY[id], 1.8);
  }

  function startFight() {
    if (pets.some(busy)) return false;
    for (const p of pets) { setState(p, 'approach', 'run', 99); }
    say(pets[0], SAY.tarung, 1.6);
    return true;
  }

  function beginDuo() {
    const [a, b] = pets[0].x <= pets[1].x ? [pets[0], pets[1]] : [pets[1], pets[0]];
    const mid = clamp((a.x + b.x) / 2, 64 * S, W - 64 * S);
    a.x = mid - 32 * S; b.x = mid + 32 * S;
    duo = { left: a, right: b, t0: now(), until: now() + animDur('tarung') };
    for (const p of pets) { p.state = 'duo'; p.hidden = true; }
  }

  function endDuo() {
    duo.left.dir = 1; duo.right.dir = -1;
    for (const p of pets) { p.hidden = false; setState(p, 'sit', 'sit', rand(1.5, 3)); }
    duo = null;
  }

  function makeHappy(p) {
    setState(p, 'happy', 'happy', 1.4);
    say(p, pick(HAPPY), 1.6);
  }

  function update(p, dt, t) {
    if (p.drag) return;
    if (p.air) {
      p.vy += 1500 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const lo = 30 * S, hi = W - 30 * S;
      if (p.x < lo || p.x > hi) { p.x = clamp(p.x, lo, hi); p.vx *= -0.55; }
      if (p.y < 80 * S) { p.y = 80 * S; p.vy = Math.abs(p.vy) * 0.3; }
      if (p.y >= ground()) {
        p.y = ground(); p.air = false; p.vx = 0; p.vy = 0;
        setState(p, 'idle', 'idle', rand(1, 2));
      }
      return;
    }
    if (p.state === 'walk') {
      p.x += p.dir * 18 * S * dt;
      if (p.x < 34 * S) { p.x = 34 * S; p.dir = 1; }
      if (p.x > W - 34 * S) { p.x = W - 34 * S; p.dir = -1; }
    } else if (p.state === 'approach') {
      const other = pets.find((q) => q !== p);
      const dx = other.x - p.x;
      p.dir = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) > 64 * S) p.x += p.dir * Math.min(40 * S * dt, Math.abs(dx) - 64 * S);
      if (pets.every((q) => q.state === 'approach') && Math.abs(pets[0].x - pets[1].x) <= 64 * S + 1) beginDuo();
      return;
    }
    if (p.state === 'duo') return;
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
    // Jangan ulang aksi yang sama dua kali berturut-turut.
    const id = pick(C.WEIRD.filter((x) => x !== lastWeird));
    lastWeird = id;
    if (id === 'tarung') { if (!startFight()) startWeird(pick(free), pick(C.WEIRD.filter((x) => x !== 'tarung'))); }
    else startWeird(pick(free), id);
  }

  function frameFor(p, t) {
    const a = C.ANIMS[p.anim];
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
    g.beginPath(); g.moveTo(clamp(p.x, x + 10, x + bw - 10) - 5, y + bh); g.lineTo(clamp(p.x, x + 10, x + bw - 10), y + bh + 6); g.lineTo(clamp(p.x, x + 10, x + bw - 10) + 5, y + bh); g.fill();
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
    // poop yang tertinggal (pudar setelah 10 detik)
    for (let i = poops.length - 1; i >= 0; i--) {
      const age = t - poops[i].t;
      if (age > 12) { poops.splice(i, 1); continue; }
      const key = 'poop';
      if (!imgCache.has(key)) { const pp = C.composePoop(); imgCache.set(key, { img: toCanvas(pp.grid, pp.w, pp.h) }); }
      g.globalAlpha = clamp((12 - age) / 2, 0, 1);
      blit(g, imgCache.get(key).img, Math.round(poops[i].x - 8 * S), Math.round(ground() - 16 * S), S, false);
      g.globalAlpha = 1;
    }
    for (const p of pets) if (!p.hidden) shadow(p.x, ground() - p.y);
    if (duo) {
      shadow(duo.left.x, 0); shadow(duo.right.x, 0);
      const f = Math.min(Math.floor((t - duo.t0) * C.ANIMS.tarung.fps), C.ANIMS.tarung.frames - 1);
      drawCorgi(g, duo.left.v, 'tarung', f, duo.left.x, ground(), S, false);
    }
    const order = pets.filter((p) => !p.hidden).sort((a, b) => (a.drag ? 1 : 0) - (b.drag ? 1 : 0));
    for (const p of order) {
      const anim = p.drag ? 'drag' : p.air ? 'fall' : p.anim;
      const f = p.drag || p.air ? Math.floor(t * C.ANIMS[anim].fps) % C.ANIMS[anim].frames : frameFor(p, t);
      p.drawn = drawCorgi(g, p.v, anim, f, p.x, p.y, S, p.dir < 0);
    }
    for (const p of pets) {
      const top = p.hidden ? ground() - 70 * S : p.y - 60 * S;
      drawBubble(p, top);
    }
  }

  // --- input
  function local(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  function hit(mx, my) {
    for (let i = pets.length - 1; i >= 0; i--) {
      const p = pets[i];
      const d = p.drawn;
      if (!d || p.hidden) continue;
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
    if (!p || busy(p) && !p.air) return;
    cv.setPointerCapture(e.pointerId);
    grab = { p, sx: mx, sy: my, t: now(), moved: false, lx: mx, ly: my, lt: now(), vx: 0, vy: 0 };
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
  segment('seg-size', (v) => { S = Number(v); layout(); });
  segment('seg-freq', (v) => { freq = v; nextWeird = now() + weirdGap(); });
  segment('seg-wall', (v) => pg.classList.toggle('dark', v === 'dark'));
  const btnBar = document.getElementById('weird-buttons');
  for (const id of C.WEIRD) {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = C.ANIMS[id].label;
    b.addEventListener('click', () => { if (id === 'tarung') startFight(); else startWeird(pets[0], id); });
    btnBar.appendChild(b);
  }

  function tickClock() {
    const d = new Date();
    document.getElementById('clock').textContent = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  // --- mulai
  layout();
  for (const p of pets) { p.x = W * p.xFrac; p.y = ground(); choose(p); }
  nextWeird = now() + 3;
  window.addEventListener('resize', layout);
  tickClock(); setInterval(tickClock, 15000);

  let last = now();
  function loop() {
    const t = now();
    const dt = Math.min(0.05, t - last);
    last = t;
    for (const fn of painters) fn(t);
    for (const p of pets) update(p, dt, t);
    if (duo && t >= duo.until) endDuo();
    scheduleWeird(t);
    render(t);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // Untuk debug dari konsol.
  window.__corgiPreview = { pets, startWeird, startFight, get duo() { return duo; } };
})();
