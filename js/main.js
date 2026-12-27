/* main.js: moves the page. The simulator's attitude drives the horizon, the
   letters of the name and the small instrument in the menu bar. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const root = document.documentElement;
  // Devices set to reduce motion start still; pressing Play or a motion button turns movement on
  const less = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = { get matches() { return less.matches && !root.classList.contains('motion'); } };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const seen = (el, f, o) => new IntersectionObserver(e => f(e[e.length - 1].isIntersecting), o).observe(el);

  /* ---------- Menu ---------- */
  const nav = $('#nav'), menu = $('#menuBtn');
  const setMenu = open => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', open); menu.textContent = open ? 'Close' : 'Menu'; };
  menu.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  $('#links').addEventListener('click', () => setMenu(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { setMenu(false); menu.focus(); } });

  /* ---------- Name: every letter gets its own width ---------- */
  const letters = $$('#name span').flatMap(line => [...line.children].map((el, i, all) => ({ el, at: i / all.length })));

  /* ---------- Rolling words ---------- */
  const roll = $('#roll'), words = [...roll.children].map(b => b.textContent);
  while (roll.children.length > 1) roll.lastElementChild.remove();
  let word = 0;
  function nextWord() {
    if (paused || calm.matches || document.hidden) return;
    const b = document.createElement('b');
    b.textContent = words[word = (word + 1) % words.length];
    roll.append(b);
    const t = { duration: 520, easing: 'cubic-bezier(.7,0,.2,1)' };
    const old = roll.firstElementChild, k = [{ transform: 'none' }, { transform: 'translateY(-100%)' }];
    b.animate(k, t);
    old.animate(k, t).onfinish = () => old.remove();
  }
  setInterval(nextWord, 2300);

  /* ---------- Simulator ---------- */
  const canvas = $('#sim'), stage = $('#stage'), hero = $('.hero'), bars = $$('.legs i');
  const pose = { pitch: 5, roll: -5, heave: 0.2, surge: 0, sway: 0, yaw: 0 };
  let paused = false, mode = 'idle', modeAt = 0, clock = 0, heroOn = true;
  const stick = { x: 0, y: 0, tx: 0, ty: 0, held: false };
  let view = null;

  function build() {
    if (!window.Sim) return;
    const S = window.Sim, T = S.T;
    let r;
    try { r = S.makeRenderer(canvas); } catch (e) { return; }      // no WebGL: the recorded loops play instead
    const scene = new T.Scene();
    scene.environment = S.studio(r);
    S.lights(scene, 6, innerWidth > 900 ? 2048 : 1024);
    const sim = S.buildSim();
    sim.root.rotation.y = Math.PI * 0.98;
    const pad = S.cyl(4.1, 4.2, 0.2, S.M.floor, 0, -0.1, 0, 80);
    scene.add(sim.root, pad);
    const cam = new T.PerspectiveCamera(30, 1, 0.1, 80);
    function size() {
      const w = stage.clientWidth, h = stage.clientHeight, wide = innerWidth > 900;
      r.setPixelRatio(Math.min(devicePixelRatio, 1.75));
      r.setSize(w, h, false);
      // Fit an 11 m wide view into the simulator's part of the stage
      const part = wide ? 0.47 : 1, tan = Math.tan(15 * Math.PI / 180);
      const d = Math.max(9.6 / (2 * tan * (w * part / h)), (wide ? 7.9 / 0.78 : 8.7) / (2 * tan));
      cam.aspect = w / h;
      cam.position.set(-0.49 * d, 2.9 + 0.1 * d, 0.86 * d);
      cam.lookAt(0, 2.75, 0);
      if (wide) cam.setViewOffset(w, h, -w * 0.245, h * 0.035, w, h); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
    new ResizeObserver(() => { size(); draw(); }).observe(stage);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); root.classList.remove('live'); showLoop(); });
    canvas.addEventListener('webglcontextrestored', () => { root.classList.add('live'); scene.environment = S.studio(r); size(); });
    view = { draw: () => { sim.pose(pose); r.render(scene, cam); sim.legs.forEach((l, i) => bars[i].style.setProperty('--e', l.ext.toFixed(3))); } };
    size();
    root.classList.add('live');
  }

  const LONG = { takeoff: 8, turbulence: 7, landing: 7 };
  function target(t) {
    if (mode !== 'idle' && t - modeAt > LONG[mode]) setMode('idle');
    const p = window.simMotion(mode, t - modeAt, t);
    p.pitch = clamp(p.pitch + stick.y * 13, -15, 18); p.roll = clamp(p.roll + stick.x * 17, -19, 19);
    return p;
  }

  const modeBtns = $$('[data-mode]');
  function setMode(m) {
    mode = m; modeAt = clock;
    modeBtns.forEach(b => b.classList.toggle('on', b.dataset.mode === m));
    showLoop();
  }
  modeBtns.forEach(b => b.addEventListener('click', () => { setPaused(false); setMode(b.dataset.mode); }));
  // Dragging needs the live 3D simulator, so the hint is empty when recorded loops play
  function hint() { $('#hint').textContent = calm.matches ? 'Your device asks for less motion. Press Play to turn it on.' : root.classList.contains('live') ? HINT : ''; }
  function showLoop() {
    if (root.classList.contains('live')) return;
    $$('.loop').forEach(l => l.classList.toggle('on', l.dataset.loop === mode && !paused));
  }
  const pauseBtn = $('#pause'), HINT = 'Drag the simulator to fly it';
  function setPaused(p) {
    paused = p;
    if (!p && calm.matches) { root.classList.add('motion'); hint(); onScroll(); }
    pauseBtn.setAttribute('aria-pressed', p);
    pauseBtn.textContent = p ? 'Play' : 'Pause';
    showLoop();
    if (!p) run();
  }
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  let from = null;
  canvas.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY }; stick.held = true; canvas.setPointerCapture(e.pointerId); if (paused) setPaused(false); });
  canvas.addEventListener('pointermove', e => {
    if (stick.held) { stick.tx = clamp((e.clientX - from.x) / 170, -1, 1); stick.ty = clamp((e.clientY - from.y) / 170, -1, 1); }
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { stick.held = false; stick.tx = stick.ty = 0; });

  function show() {
    root.style.setProperty('--tilt', (pose.roll * 0.62).toFixed(2) + 'deg');
    root.style.setProperty('--rise', (pose.pitch * 4.2 - 18).toFixed(1) + 'px');
  }
  function draw() {
    if (view) view.draw();
    if (letters[0]) for (const l of letters) {
      const w = 90 + (15 + Math.abs(pose.roll)) * Math.sin(l.at * 6.283 + clock * 1.1);
      l.el.style.setProperty('--w', w.toFixed(1));
    }
  }

  /* ---------- Scroll-driven parts ---------- */
  const tape = $('#tape'), strip = tape.firstElementChild;
  for (let i = 0; i < 2; i++) { const c = strip.cloneNode(true); c.setAttribute('aria-hidden', 'true'); tape.append(c); }
  const reel = $('#reel'), shots = [...reel.children];
  for (const s of shots) { const c = s.cloneNode(); c.alt = ''; reel.append(c); }
  let reelX = 0, tapeX = 0, lastY = scrollY, push = 0;

  const lead = $('#lead');
  lead.innerHTML = lead.textContent.trim().split(/\s+/).map(w => `<span>${w}</span>`).join(' ');
  const leadWords = [...lead.children], pics = $$('.pic img'), map = $('#map'), flown = $('#flown'), plane = $('#plane');
  const pathLen = flown.getTotalLength();
  // How far along the route each stop is (0 to 1)
  const stops = $$('.stop').map((el, i) => {
    let best = i ? 1 : 0, near = Infinity;
    for (let k = 0; k <= 400; k++) {
      const p = flown.getPointAtLength(pathLen * k / 400), d = Math.hypot(p.x - el.cx.baseVal.value, p.y - el.cy.baseVal.value);
      if (d < near) { near = d; best = k / 400; }
    }
    return { el, best };
  });

  function onScroll() {
    const vh = innerHeight, y = scrollY;
    nav.classList.toggle('solid', y > 40);
    push = clamp(push + (y - lastY) * 0.05, -26, 26);
    lastY = y;
    if (calm.matches) return;
    const b = lead.getBoundingClientRect(), n = clamp((vh * 0.86 - b.top) / (vh * 0.42 + b.height * 0.5), 0, 1) * leadWords.length;
    leadWords.forEach((w, i) => w.classList.toggle('on', i < n));
    for (const p of pics) {
      const q = p.parentNode.getBoundingClientRect();
      if (q.bottom > 0 && q.top < vh) p.style.setProperty('--py', (((q.top + q.height / 2) / vh - 0.5) * -7).toFixed(2) + '%');
    }
    const m = map.getBoundingClientRect();
    fly(clamp((vh * 0.82 - m.top) / (vh * 0.42 + m.height * 0.55), 0, 1));
  }
  function fly(f) {
    flown.style.setProperty('--f', f);
    for (const s of stops) s.el.classList.toggle('on', f >= s.best - 0.004);
    const s = clamp(f, 0.012, 0.988) * pathLen, a = flown.getPointAtLength(s - 4), c = flown.getPointAtLength(s + 4);
    plane.setAttribute('transform', `translate(${(a.x + c.x) / 2} ${(a.y + c.y) / 2}) rotate(${Math.atan2(c.y - a.y, c.x - a.x) * 57.296})`);
  }
  fly(1);
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);

  $$('.facts p,.three>div,.grid article,.jobs article,dl>div').forEach(el => {
    el.classList.add('up');
    const o = new IntersectionObserver(e => { if (e[0].isIntersecting) { el.classList.add('in-view'); o.disconnect(); } }, { rootMargin: '0px 0px -6% 0px' });
    o.observe(el);
  });

  $$('[data-count]').forEach(el => {
    const end = +el.dataset.count;
    const o = new IntersectionObserver(e => {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      if (calm.matches) return;
      const t0 = performance.now();
      (function tick(t) { const k = clamp((t - t0) / 1100, 0, 1); el.textContent = Math.round(end * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(tick); })(t0);
    }, { threshold: 0.4 });
    o.observe(el);
  });

  /* ---------- Systems picture ---------- */
  const sys = $$('#sysList button');
  function pick(name) {
    sys.forEach(b => { const on = b.dataset.hot === name; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $$('.dot').forEach(d => d.classList.toggle('on', d.dataset.dot === name));
  }
  sys.forEach(b => ['pointerenter', 'focus', 'click'].forEach(e => b.addEventListener(e, () => pick(b.dataset.hot))));
  pick('visual');

  /* ---------- Copy email ---------- */
  $('#copy').addEventListener('click', async () => {
    const mail = $('#email').textContent;
    try { await navigator.clipboard.writeText(mail); $('#copied').textContent = 'Copied.'; }
    catch (e) { getSelection().selectAllChildren($('#email')); $('#copied').textContent = 'Selected. Press Ctrl+C or Cmd+C to copy.'; }
  });

  /* ---------- One clock for everything ---------- */
  let raf = 0, last = 0;
  let tapeOn = true, endOn = false, reelOn = true;
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    clock += dt;
    if (heroOn || endOn) {
      stick.x += (stick.tx - stick.x) * dt * 7; stick.y += (stick.ty - stick.y) * dt * 7;
      const goal = target(clock), k = 1 - Math.exp(-dt * 9);
      for (const n in pose) pose[n] += (goal[n] - pose[n]) * k;
      show();
      if (heroOn) draw();
    }
    if (tapeOn) {
      push *= Math.exp(-dt * 3);
      const w = strip.offsetWidth;
      tapeX = (tapeX - (70 + push * 40) * dt) % w;
      if (tapeX > 0) tapeX -= w;
      tape.style.transform = `translateX(${tapeX}px)`;
    }
    if (reelOn) {
      const w = reel.children[shots.length].offsetLeft - reel.firstElementChild.offsetLeft;
      reelX = (reelX + (48 + Math.abs(push) * 14) * dt) % w;
      reel.style.transform = `translateX(${reelX - w}px)`;
    }
    run();
  }
  function run() { if (!raf && !paused && !calm.matches && (heroOn || tapeOn || endOn || reelOn) && !document.hidden) raf = requestAnimationFrame(frame); }
  seen(hero, v => { heroOn = v; run(); });
  seen($('.tape'), v => { tapeOn = v; run(); });
  seen($('.reel'), v => { reelOn = v; run(); });
  seen($('#contact'), v => { endOn = v; run(); });
  document.addEventListener('visibilitychange', () => { last = performance.now(); run(); });
  less.addEventListener('change', () => { still(); run(); });
  function still() { if (calm.matches) { fly(1); setPaused(true); } hint(); }

  build(); showLoop(); still(); show(); draw(); onScroll(); run();
  if (!calm.matches) setTimeout(() => { if (mode === 'idle') setMode('takeoff'); }, 900);
})();
