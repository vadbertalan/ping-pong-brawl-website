// Ping Pong Brawl website: everything that moves with the scroll. Without this script, or when the visitor
// asks for less motion, the page stays as it is: the worlds become a sideways scroller and nothing else moves.
(() => {
if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - (1 - t) ** 3;

/* ---------- worlds: the page holds still while you travel through all ten ---------- */
const worlds = $('#worlds'), pin = $('.pin'), strip = $('.strip'), stops = $('.stops'), panels = [...strip.children];
worlds.classList.add('tour');
$('.panels').removeAttribute('tabindex');
stops.hidden = false;
stops.innerHTML = panels.map((p, i) => `<button type="button" aria-label="${i + 1}: ${p.querySelector('h3').textContent}">${i + 1}</button>`).join('') + '<i></i>';
const ball = stops.querySelector('i'), buttons = [...stops.querySelectorAll('button')];
let travel = 0, panelW = 0, stopX = [];
const tourTop = () => pin.parentElement.getBoundingClientRect().top + scrollY;
buttons.forEach((b, i) => b.addEventListener('click', () => scrollTo({ top: tourTop() + travel * i / (panels.length - 1) })));

// a finger that swipes sideways expects the worlds to follow
let drag = null;
strip.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') drag = { x: e.clientX, t: e.timeStamp, v: 0 }; });
strip.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = drag.x - e.clientX, dt = Math.max(e.timeStamp - drag.t, 1);
  drag = { x: e.clientX, t: e.timeStamp, v: drag.v * .6 + dx / dt * .4 };
  scrollBy({ top: dx, behavior: 'instant' });
});
strip.addEventListener('pointerup', () => { if (drag && Math.abs(drag.v) > .2) scrollBy({ top: clamp(drag.v * 260, -panelW, panelW), behavior: 'smooth' }); drag = null; });
strip.addEventListener('pointercancel', () => { drag = null; });

function drawTour(p) {
  const x = p * travel, view = innerWidth, at = p * (panels.length - 1);
  strip.style.transform = `translate3d(${-x}px,0,0)`;
  panels.forEach((el, i) => {
    const near = clamp(1 - Math.abs(i - at)), off = (i + .5) * panelW - x - view / 2;
    el.firstElementChild.style.transform = `translateX(${clamp(off / view, -1, 1) * -9}%) scale(${.86 + ease(near) * .2})`;
  });
  const i = Math.min(Math.floor(at), panels.length - 2), k = at - i;
  ball.style.transform = `translate(${stopX[i] + (stopX[i + 1] - stopX[i]) * k}px,${-Math.sin(k * Math.PI) * 12}px)`;
  const now = Math.round(at);
  buttons.forEach((b, n) => { b.classList.toggle('been', n <= now); if (n === now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
}

/* ---------- skills: the ball flies along the dotted path and wakes each skill up ---------- */
const rally = $('#rally'), path = rally.querySelector('path'), skills = [...rally.querySelectorAll('li')];
const NS = 'http://www.w3.org/2000/svg';
const trail = path.cloneNode(), reveal = path.cloneNode(), dot = document.createElementNS(NS, 'circle'), mask = document.createElementNS(NS, 'mask');
mask.id = 'flown'; mask.setAttribute('maskUnits', 'userSpaceOnUse');
reveal.setAttribute('class', 'reveal'); mask.append(reveal);
trail.setAttribute('mask', 'url(#flown)'); dot.setAttribute('r', 17);
path.after(mask, trail, dot);
rally.classList.add('live');
let length = 0, marks = [];
function measureRally() {
  const d = path.getAttribute('d'); if (!d) return;
  trail.setAttribute('d', d); reveal.setAttribute('d', d);
  length = path.getTotalLength();
  const box = rally.getBoundingClientRect();
  for (const [k, v] of Object.entries({ x: -200, y: -200, width: box.width + 400, height: box.height + 400 })) mask.setAttribute(k, v);
  reveal.style.strokeDasharray = length;
  // how far along the path each skill sits
  const pts = Array.from({ length: 301 }, (_, i) => path.getPointAtLength(length * i / 300));
  marks = skills.map((li) => {
    const r = li.querySelector('img').getBoundingClientRect(), x = r.left + r.width / 2 - box.left, y = r.top + r.height / 2 - box.top;
    let best = 0, near = Infinity;
    pts.forEach((q, i) => { const n = Math.hypot(q.x - x, q.y - y); if (n < near) { near = n; best = i; } });
    return best / 300;
  });
}
function drawRally(p) {
  if (!length) return; // game.js has not drawn the path yet; its resize watcher does, then ours measures again
  const q = path.getPointAtLength(length * p);
  dot.setAttribute('cx', q.x); dot.setAttribute('cy', q.y);
  reveal.style.strokeDashoffset = length * (1 - p);
  skills.forEach((li, i) => li.classList.toggle('hit', p >= marks[i] - .015));
}

/* ---------- the rest ---------- */
const heroes = $('#heroes'), heroItems = all('.heroes li'), coach = $('.families img'), parade = $('#parade');
const march = () => parade.getAnimations()[0];

const now = { tour: -1, rally: -1, sun: -1 }; // what is drawn; it glides towards where the page is
let last = 0, lastY = scrollY, speed = 0, running = false;

function measure() {
  panelW = panels[0].getBoundingClientRect().width; travel = Math.max(panelW * panels.length - innerWidth, 1);
  pin.parentElement.style.height = `${pin.offsetHeight + travel}px`;
  stopX = buttons.map((b) => b.offsetLeft + b.offsetWidth / 2);
  measureRally(); now.tour = now.rally = now.sun = -1; wake();
}
function frame(t) {
  const dt = Math.min((t - last) / 1000 || .016, .05), vh = innerHeight; last = t;
  // read first, then write
  const top = (el) => el.getBoundingClientRect();
  const tr = top(pin.parentElement), rr = top(rally), hr = top(heroes), cr = top($('.families'));
  const lis = heroItems.map(top);
  const goal = {
    tour: clamp(-tr.top / travel),
    rally: clamp((vh * .8 - rr.top) / (rr.height + vh * .25)),
    sun: clamp((vh - hr.top) / (vh + hr.height)),
  };
  const pull = 1 - Math.exp(-dt * 13);
  let moving = false;
  for (const k in goal) {
    const gap = goal[k] - now[k];
    if (now[k] < 0 || Math.abs(gap) < .0004) now[k] = goal[k]; else { now[k] += gap * pull; moving = true; }
  }
  drawTour(now.tour); drawRally(now.rally);
  heroes.style.setProperty('--turn', `${now.sun * 60 - 30}deg`);
  lis.forEach((r, i) => {
    const k = ease(clamp((vh - r.top - (innerWidth > 760 ? i * vh * .07 : 0)) / (vh * .55)));
    heroItems[i].firstElementChild.style.translate = `0 ${(1 - k) * 34}%`;
    heroItems[i].firstElementChild.style.rotate = `${(1 - k) * (i - 1) * 14}deg`;
  });
  const c = innerWidth > 860 ? clamp((vh * .75 - cr.top) / (vh * .45)) : clamp((vh - (cr.bottom - coach.offsetHeight)) / (coach.offsetHeight * .8));
  coach.style.translate = `0 ${(1 - ease(c)) * 100}%`;
  // the invaders hurry along while you scroll
  const v = Math.abs(scrollY - lastY) / dt; lastY = scrollY;
  speed += (Math.min(v / 260, 9) - speed) * (1 - Math.exp(-dt * 5));
  if (speed < .02) speed = 0; else moving = true;
  const m = march(); if (m) m.playbackRate = 1 + speed;
  if (moving) requestAnimationFrame(frame); else running = false;
}
function wake() { if (!running) { running = true; last = performance.now(); lastY = scrollY; requestAnimationFrame(frame); } }

new ResizeObserver(measure).observe(rally); // created after the one in game.js, so it runs after it
addEventListener('resize', measure);
addEventListener('scroll', wake, { passive: true });
measure();
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
})();
