// Ping Pong Brawl website: the playable table on the first screen, the skill path and the parade.
{
const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- parade ---------- */
const FOES = [['rogue-ball', 'Rogue Ball'], ['angry-paddle', 'Angry Paddle'], ['ball-machine', 'Ball Machine'], ['fetch-pup', 'Fetch Pup'],
  ['stomping-table', 'Stomping Table'], ['bow-racket', 'Bow Racket'], ['slime-ball', 'Slime Ball'], ['pounce-cat', 'Pounce Cat'],
  ['shy-router', 'Shy Router'], ['pogo-paddle', 'Pogo Paddle'], ['rocket-wizard', 'Rocket Wizard'], ['snowplow-table', 'Snowplow Table']];
const row = (copy) => `<ul${copy ? ' aria-hidden="true"' : ''}>${FOES.map(([id, name], i) =>
  `<li style="--i:${i}"><img src="img/foe-${id}.webp" width="480" height="480" alt="">${name}</li>`).join('')}</ul>`;
$('parade').innerHTML = row(false) + row(true); // two copies, so the loop has no seam

/* ---------- dotted ball path through the skills ---------- */
const rally = $('rally');
function drawPath() {
  const box = rally.getBoundingClientRect();
  const p = [...rally.querySelectorAll('img')].map((el) => {
    let x = 0, y = 0; // offsets, not client rects, so a hover animation can't bend the path
    for (let e = el; e && e !== rally; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return [x + el.offsetWidth / 2, y + el.offsetHeight / 2];
  });
  const wide = innerWidth > 1000;
  let d = wide ? `M-40 ${p[0][1] - 160}L${p[0]}` : `M${p[0][0]} 0L${p[0]}`;
  for (let i = 1; i < p.length; i++) d += `L${p[i]}`;
  d += wide ? `L${box.width + 40} ${p.at(-1)[1] - 160}` : '';
  rally.querySelector('path').setAttribute('d', d);
}
drawPath();
const pathWatch = new ResizeObserver(drawPath);
pathWatch.observe(rally);

/* ---------- the table ---------- */
const cv = $('table'), g = cv.getContext('2d');
const img = (n) => Object.assign(new Image(), { src: `img/${n}.webp` });
const heroSheet = img('smash'), saucer = img('play-saucer');
const FRAMES = 8, FW = 400, FH = 440;
const KINDS = { // size = height in table units, r = hit radius
  rogue: { im: img('play-rogue-ball'), size: 1.15, r: .7, hp: 1, v: 1.5, hop: .5, col: '#ff8a2a' },
  dodge: { im: img('play-dodgeball'), size: 1.6, r: .75, hp: 1, v: 1.9, hop: .8, col: '#e8443a' },
  slime: { im: img('play-slime-ball'), size: 1.5, r: .85, hp: 2, v: 1.1, hop: .35, col: '#7ce84a' },
  paddle: { im: img('play-angry-paddle'), size: 2.1, r: .75, hp: 2, v: 1.6, hop: .3, col: '#e8443a' },
  table: { im: img('play-stomping-table'), size: 2.4, r: 1.25, hp: 4, v: .8, hop: .2, col: '#3e9b4f' },
};
const SKILLS = {
  'double-shot': ['Double Shot', 'Two balls for every smash'],
  'laser-ball': ['Laser Ball', 'Goes straight through'],
  splitter: ['Splitter', 'One knockout, three balls'],
  bouncy: ['Bouncy', 'Ricochets to the next one'],
  'side-shot': ['Side Shot', 'Two extra balls, left and right'],
  'giant-ball': ['Giant Ball', 'Bigger ball, bigger hit'],
  boom: ['Boom Ball', 'The first hit explodes'],
};
const DEPTH = 9, FAR = 14, NET = 14.6, POCKET = 12, SPEED = 17;

let W = 0, H = 0, hor = 0, K = 0, cam = 0, half = 5, backdrop = null;
let foes = [], balls = [], bits = [], spawns = [];
let wave = 0, score = 0, left = POCKET, skills = new Set(), swing = 9, cool = 0, aimX = 0, refill = 0;
let played = false, lastInput = -1e9, now = 0, drafting = false, visible = true, sound = false, keyAim = 0;

const sc = (z) => K / (z + DEPTH);
const px = (x, z) => W / 2 + x * sc(z);
const py = (z) => hor + cam * sc(z);

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = cv.clientWidth; H = cv.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const phone = W < 900;
  hor = H * (phone ? .3 : .33);
  const unit = clamp(H * .135, 72, 128) * (phone ? .86 : 1); // pixels per table unit where the hero stands
  K = unit * DEPTH;
  cam = (H * (phone ? .84 : .93) - hor) / unit;
  half = clamp(W / unit * .47, 3.4, 6.2);
  backdrop = paintBackdrop(dpr);
}

function quad(c, x0, z0, x1, z1, col) {
  c.fillStyle = col; c.beginPath();
  c.moveTo(px(x0, z0), py(z0)); c.lineTo(px(x1, z0), py(z0)); c.lineTo(px(x1, z1), py(z1)); c.lineTo(px(x0, z1), py(z1)); c.fill();
}

function paintBackdrop(dpr) { // everything that never moves is painted once
  const b = document.createElement('canvas'); b.width = cv.width; b.height = cv.height;
  const c = b.getContext('2d'); c.scale(dpr, dpr);
  c.fillStyle = '#2862d0'; c.fillRect(0, 0, W, H);
  const cx = W / 2, cy = hor + H * .04, R = Math.hypot(W, H);
  c.fillStyle = '#3a7bf0';
  for (let i = 0; i < 24; i += 2) {
    const a = (i / 24) * Math.PI * 2 + .065; c.beginPath(); c.moveTo(cx, cy);
    c.arc(cx, cy, R, a, a + Math.PI / 12); c.fill();
  }
  const glow = c.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W * .5, 380));
  glow.addColorStop(0, '#bfe0ff'); glow.addColorStop(.35, '#7fb4ff88'); glow.addColorStop(1, '#2862d000');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  // the crowd: a row of visitors from the Paddleverse behind the far end
  const gy = py(NET + 11) + 10;
  for (let layer = 0; layer < 2; layer++) {
    c.fillStyle = c.strokeStyle = layer ? '#1c3a86' : '#2450b0';
    const r = clamp(W * .022, 13, 28) * (layer ? 1.15 : 1);
    for (let i = -1, x = layer ? 0 : -r; x < W + r * 2; i++, x += r * 2.15) {
      const y = gy - r * (layer ? .35 : 1.35) - ((i * 7919) % 5) * r * .09;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillRect(x - r, y, r * 2, r * 2);
      if (i % 3 === 0) continue; // some have antennae
      c.lineWidth = r * .14;
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(x + d * r * .3, y - r * .8); c.lineTo(x + d * r * .55, y - r * 1.5); c.stroke(); c.beginPath(); c.arc(x + d * r * .55, y - r * 1.55, r * .17, 0, 7); c.fill(); }
    }
  }
  // floor, then the table: dark edge, blue top, white lines
  const back = NET + 11, near = -DEPTH * .42;
  const floor = c.createLinearGradient(0, py(back), 0, H);
  floor.addColorStop(0, '#24305e'); floor.addColorStop(1, '#141a33');
  c.fillStyle = floor; c.fillRect(0, py(back) + 10, W, H);
  quad(c, -half - .35, near, half + .35, back, '#0e1328');
  const top = c.createLinearGradient(0, py(back), 0, H);
  top.addColorStop(0, '#2f6fe4'); top.addColorStop(.5, '#1f55c0'); top.addColorStop(1, '#17408f');
  quad(c, -half, near, half, back, top);
  const line = '#ffffff', t = .16;
  quad(c, -half, near, -half + t, back, line); quad(c, half - t, near, half, back, line);
  quad(c, -half, back - t * 3, half, back, line); quad(c, -t / 3, near, t / 3, back, '#ffffffb0');
  // net
  const s = sc(NET), x0 = px(-half - .5, NET), x1 = px(half + .5, NET), y1 = py(NET), y0 = y1 - 1.5 * s;
  c.fillStyle = '#0e13288c'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  c.strokeStyle = '#ffffff40'; c.lineWidth = 1; c.beginPath();
  for (let x = x0; x < x1; x += s * .32) { c.moveTo(x, y0); c.lineTo(x, y1); }
  for (let y = y0; y < y1; y += s * .32) { c.moveTo(x0, y); c.lineTo(x1, y); }
  c.stroke();
  c.fillStyle = '#fff'; c.fillRect(x0, y0 - s * .1, x1 - x0, s * .24);
  c.fillStyle = '#0e1328'; for (const x of [x0, x1]) c.fillRect(x - s * .12, y0 - s * .25, s * .24, y1 - y0 + s * .3);
  return b;
}

/* ---------- waves and skills ---------- */
function nextWave() {
  wave++; left = POCKET; refill = 0;
  const n = Math.min(7 + wave * 2, 18);
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    const kind = wave > 2 && i % 7 === 6 ? 'table' : wave > 1 && r < .22 ? 'paddle' : r < .42 ? 'dodge' : wave > 1 && r < .58 ? 'slime' : 'rogue';
    spawns.push({ kind, x: rand(-half + 1.1, half - 1.1), z: rand(7.5, FAR - .6), at: now + .25 + i * .16 });
  }
  hud();
}
function openDraft() {
  const pool = Object.keys(SKILLS).filter((s) => !skills.has(s)).sort(() => Math.random() - .5).slice(0, 3);
  if (!pool.length) return nextWave();
  if (!manual()) { if (skills.size > 2) skills.clear(); skills.add(pool[0]); return nextWave(); } // demo mode picks for itself
  drafting = true;
  $('cards').innerHTML = pool.map((s, i) => `<button type="button" data-skill="${s}" style="--i:${i}"><img src="img/skill-${s}.webp" alt="" width="192" height="192"><b>${SKILLS[s][0]}</b><span>${SKILLS[s][1]}</span></button>`).join('');
  $('draft').hidden = false;
  if (document.activeElement === cv) $('cards').firstElementChild.focus({ preventScroll: true });
}
$('cards').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  skills.add(b.dataset.skill); drafting = false; $('draft').hidden = true; lastInput = now;
  cv.focus({ preventScroll: true, focusVisible: false }); nextWave();
});
function hud() { $('balls').textContent = left; $('score').textContent = score; }
const manual = () => played && now - lastInput < 14;

/* ---------- smashing ---------- */
function smash(tx, tz) {
  if (cool > 0 || drafting || left < 1) return;
  cool = .3; swing = 0; left--; aimX = tx;
  const a = Math.atan2(tx, Math.max(tz, .4));
  const shots = skills.has('double-shot') ? [[a, -.28], [a, .28]] : [[a, 0]];
  if (skills.has('side-shot')) shots.push([a - .6, 0], [a + .6, 0]);
  for (const [ang, off] of shots) fire(ang, off + .3, .6);
  play('smash', rand(.94, 1.06)); hud();
}
function fire(ang, x, z, extra = {}) {
  const giant = skills.has('giant-ball');
  balls.push({ x, z, vx: Math.sin(ang) * SPEED, vz: Math.cos(ang) * SPEED, r: giant ? .48 : .26, dmg: giant ? 2 : 1,
    hits: new Set(), bounce: skills.has('bouncy') ? 3 : 0, wall: 2, split: skills.has('splitter'), boom: skills.has('boom'), t: 0, trail: [], ...extra });
}
function hurt(f, dmg, dx, dz) {
  f.hp -= dmg; f.flash = .12; f.z += dz * .25; f.x += dx * .25;
  if (f.hp > 0) return false;
  f.dead = true; score++;
  const y = py(f.z) - f.k.size * .5 * sc(f.z), x = px(f.x, f.z), s = sc(f.z);
  bits.push({ ring: true, x, y, s: s * f.k.size, t: 0, life: .35 });
  for (let i = 0; i < 12; i++) {
    const a = rand(0, 6.28), v = rand(2, 6) * s;
    bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3 * s, s: s * rand(.1, .26), t: 0, life: rand(.35, .7), col: i % 4 === 0 ? '#ffc233' : i % 4 === 1 ? '#fff' : f.k.col });
  }
  play('kill_pop', rand(.9, 1.25)); hud();
  return true;
}
function strike(b, f) {
  b.hits.add(f);
  const n = Math.hypot(b.vx, b.vz), dead = hurt(f, b.dmg, b.vx / n, b.vz / n);
  if (b.boom) {
    b.boom = false;
    bits.push({ ring: true, x: px(f.x, f.z), y: py(f.z) - sc(f.z) * .6, s: sc(f.z) * 5, t: 0, life: .4 });
    for (const o of foes) if (!o.dead && o !== f && Math.hypot(o.x - f.x, o.z - f.z) < 2.7) hurt(o, 1, 0, 0);
  }
  if (dead && b.split) {
    b.split = false; const a = Math.atan2(b.vx, b.vz);
    for (const d of [-.7, .7]) fire(a + d, f.x, f.z, { hits: new Set(b.hits), split: false, boom: false });
  }
  if (skills.has('laser-ball')) return;
  if (b.bounce > 0) {
    const next = foes.filter((o) => !o.dead && !b.hits.has(o)).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
    if (next) { const a = Math.atan2(next.x - b.x, next.z - b.z); b.bounce--; b.vx = Math.sin(a) * SPEED; b.vz = Math.cos(a) * SPEED; return; }
  }
  b.gone = true;
}

/* ---------- input: tap or click to aim, or flick ---------- */
let down = null;
const touched = () => { if (!played) { played = true; skills.clear(); score = 0; $('hint').classList.add('gone'); } lastInput = now; };
function aimAt(sx, sy) {
  if (sy < py(NET)) sy = py(NET);
  const z = K * cam / (sy - hor) - DEPTH;
  let tx = (sx - W / 2) / sc(z), tz = z, best = 1.3; // light aim assist, as in the game
  for (const f of foes) { const d = Math.hypot(f.x - tx, f.z - tz); if (d < best) { best = d; tx = f.x; tz = f.z; } }
  smash(tx - .3, tz - .6);
}
cv.addEventListener('pointerdown', (e) => { down = { x: e.offsetX, y: e.offsetY }; });
cv.addEventListener('pointercancel', () => { down = null; }); // the finger is scrolling the page
cv.addEventListener('pointerup', (e) => {
  if (!down) return;
  const dx = e.offsetX - down.x, dy = e.offsetY - down.y, flick = Math.hypot(dx, dy) > 36;
  touched();
  if (flick) smash(dx / 40, Math.max(-dy / 40 * 1.5, .5)); else aimAt(e.offsetX, e.offsetY);
  down = null;
});
cv.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') keyAim = clamp(keyAim - .12, -1.1, 1.1);
  else if (e.key === 'ArrowRight') keyAim = clamp(keyAim + .12, -1.1, 1.1);
  else if (e.key === ' ' || e.key === 'Enter') smash(Math.tan(keyAim) * 10, 10);
  else return;
  touched(); keyTime = now; e.preventDefault();
});
let keyTime = -9;

/* ---------- sound (off until asked for) ---------- */
let audio = null; const clips = {};
$('sound').addEventListener('click', async () => {
  sound = !sound; $('sound').setAttribute('aria-pressed', sound);
  if (!sound || audio) return;
  audio = new AudioContext();
  for (const n of ['smash', 'kill_pop']) clips[n] = await audio.decodeAudioData(await (await fetch(`sound/${n}.mp3`)).arrayBuffer());
});
function play(n, rate) {
  if (!sound || !clips[n]) return;
  const s = audio.createBufferSource(), v = audio.createGain();
  s.buffer = clips[n]; s.playbackRate.value = rate; v.gain.value = n === 'smash' ? .8 : .5;
  s.connect(v).connect(audio.destination); s.start();
}

/* ---------- step ---------- */
function step(dt) {
  now += dt; cool -= dt; swing += dt * 26;
  for (const s of spawns) if (now >= s.at) {
    const k = KINDS[s.kind]; s.done = true;
    foes.push({ k, x: s.x, z: s.z, hp: k.hp, t: rand(0, 3), born: now, flash: 0, sway: rand(0, 6) });
  }
  spawns = spawns.filter((s) => !s.done);
  for (const f of foes) {
    f.t += dt; f.flash -= dt;
    if (now - f.born < .6 || calm.matches) continue;
    f.z -= f.k.v * dt * (manual() ? 1 : .6);
    f.x = clamp(f.x + Math.sin(f.t * 1.3 + f.sway) * dt * .7 - f.x * dt * .06, -half + .8, half - .8);
    if (f.z < 1.5) { f.x += (0 - f.x) * dt * 2; if (f.z < .7) { swing = 4; hurt(f, 99, 0, 0); } } // too close: a racket whack
  }
  for (const b of balls) {
    b.t += dt; b.trail.push([b.x, b.z, lift(b)]); if (b.trail.length > 9) b.trail.shift();
    b.x += b.vx * dt; b.z += b.vz * dt;
    if (Math.abs(b.x) > half - .2 && b.x * b.vx > 0) { if (b.wall-- > 0) b.vx *= -1; }
    for (const f of foes) if (!f.dead && !b.gone && !b.hits.has(f) && now - f.born > .3 && Math.hypot(f.x - b.x, f.z - b.z) < f.k.r + b.r) strike(b, f);
    if (b.z > NET + 9 || b.z < -4 || Math.abs(b.x) > half + 3) b.gone = true;
  }
  for (const p of bits) { p.t += dt; if (!p.ring) { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; } }
  foes = foes.filter((f) => !f.dead); balls = balls.filter((b) => !b.gone); bits = bits.filter((p) => p.t < p.life);
  if (left < 1 && !balls.length) { refill += dt; if (refill > .8) { left = POCKET; refill = 0; hud(); } }
  if (!manual() && !calm.matches && !drafting && cool < -.75 && foes.length) { // nobody is playing: show how it's done
    const f = foes.filter((o) => now - o.born > .5).sort((a, b) => a.z - b.z)[0];
    if (f) smash(f.x - .3 + rand(-.3, .3), f.z - .6);
  }
  if (!foes.length && !spawns.length && !balls.length && !drafting) { if (wave) openDraft(); else nextWave(); }
}
const lift = (b) => .75 + Math.abs(Math.cos(b.t * 5)) * .5;

/* ---------- draw ---------- */
function shadow(x, z, r) { g.fillStyle = '#0e132855'; g.beginPath(); g.ellipse(px(x, z), py(z), r * sc(z), r * sc(z) * .36, 0, 0, 7); g.fill(); }
function draw() {
  g.drawImage(backdrop, 0, 0, W, H);
  // two saucers, one each side of the title
  const sw = clamp(W * .15, 84, 210), sy = hor * (W < 900 ? 1.02 : .5);
  for (const side of [-1, 1]) {
    const x = W / 2 + side * Math.min(W * (W < 900 ? .37 : .36), 560), y = sy + Math.sin(now * 1.4 + side) * 8;
    if (saucer.complete) { g.save(); g.translate(x, y); g.rotate(Math.sin(now * .9 + side) * .07 + side * .1); g.drawImage(saucer, -sw / 2, -sw / 2, sw, sw); g.restore(); }
  }
  // landing beams
  for (const s of [...spawns, ...foes.filter((f) => now - f.born < .35)]) {
    const x = px(s.x, s.z), y = py(s.z), w = sc(s.z) * .8, k = s.at ? clamp(1 - (s.at - now) / .5, 0, 1) : 1 - (now - s.born) / .35;
    if (k <= 0) continue;
    const gr = g.createLinearGradient(0, 0, 0, y); gr.addColorStop(0, '#b6ff3c00'); gr.addColorStop(1, '#b6ff3ccc');
    g.globalAlpha = k; g.fillStyle = gr; g.fillRect(x - w * k, 0, w * 2 * k, y);
    g.fillStyle = '#d8ff9a'; g.beginPath(); g.ellipse(x, y, w * 1.2, w * .42, 0, 0, 7); g.fill(); g.globalAlpha = 1;
  }
  if (now - keyTime < 2) { g.strokeStyle = '#ffffffb0'; g.lineWidth = 5; g.setLineDash([2, 14]); g.lineCap = 'round'; g.beginPath(); g.moveTo(px(0, .6), py(.6)); g.lineTo(px(Math.tan(keyAim) * 10, 10.6), py(10.6)); g.stroke(); g.setLineDash([]); }
  const things = [...foes.map((f) => ({ z: f.z, f })), ...balls.map((b) => ({ z: b.z, b })), { z: 0, hero: 1 }].sort((a, b) => b.z - a.z);
  for (const o of things) {
    if (o.f) drawFoe(o.f); else if (o.b) drawBall(o.b); else drawHero();
  }
  for (const p of bits) {
    const k = p.t / p.life; g.globalAlpha = 1 - k * k;
    if (p.ring) { g.strokeStyle = '#fff'; g.lineWidth = 10 * (1 - k); g.beginPath(); g.arc(p.x, p.y, p.s * (.3 + k * .6), 0, 7); g.stroke(); }
    else { g.fillStyle = p.col; g.beginPath(); g.arc(p.x, p.y, p.s * (1 - k * .5), 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
}
function drawFoe(f) {
  const s = sc(f.z), grow = clamp((now - f.born) / .3, 0, 1), beat = Math.abs(Math.sin(f.t * 4)), up = beat * f.k.hop;
  const h = f.k.size * s * grow, sq = 1 + (.5 - beat) * .12, im = f.k.im;
  if (!im.complete || !h) return;
  shadow(f.x, f.z, f.k.r * grow * (1 - up * .3));
  g.save(); g.translate(px(f.x, f.z), py(f.z) - up * s + h * .04); g.rotate(Math.sin(f.t * 4) * .05); g.scale(sq, 1 / sq);
  if (f.flash > 0) g.filter = 'brightness(1.8)';
  g.drawImage(im, -h / 2, -h, h, h); g.restore();
}
function drawBall(b) {
  const laser = skills.has('laser-ball');
  b.trail.forEach(([x, z, y], i) => {
    const s = sc(z), k = i / b.trail.length; g.globalAlpha = k * .5; g.fillStyle = laser ? '#59e1ff' : '#fff';
    g.beginPath(); g.arc(px(x, z), py(z) - y * s, b.r * s * (.4 + k * .6), 0, 7); g.fill();
  });
  g.globalAlpha = 1; shadow(b.x, b.z, b.r);
  const s = sc(b.z), x = px(b.x, b.z), y = py(b.z) - lift(b) * s, r = b.r * s;
  g.fillStyle = laser ? '#59e1ff66' : '#ffffff55'; g.beginPath(); g.arc(x, y, r * 1.7, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
}
function drawHero() {
  if (!heroSheet.complete) return;
  const s = sc(0), h = 2.5 * s, w = h * FW / FH, fr = swing < FRAMES ? Math.floor(swing) : 0;
  shadow(0, 0, .55);
  g.save(); g.translate(px(0, 0), py(0) + h * .13 + (calm.matches ? 0 : Math.sin(now * 3) * 2)); g.transform(1, 0, clamp(-aimX * .015, -.12, .12) * (swing < FRAMES ? 1 : .3), 1, 0, 0);
  g.drawImage(heroSheet, fr * FW, 0, FW, FH, -w / 2, -h, w, h); g.restore();
}

let last = 0;
function frame(t) {
  const dt = Math.min((t - last) / 1000, .05); last = t;
  if (visible) { step(dt); draw(); }
  requestAnimationFrame(frame);
}
const sizeWatch = new ResizeObserver(() => { resize(); draw(); });
const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
if (matchMedia('(hover: hover)').matches) $('hint').textContent = 'Go on, click the table';
resize(); hud(); sizeWatch.observe(cv); seen.observe(cv);
requestAnimationFrame((t) => { last = t; frame(t); });
}
