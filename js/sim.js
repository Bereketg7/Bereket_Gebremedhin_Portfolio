/* sim.js: the full-flight simulator model.
   A classic script (no modules), so the site also works when index.html is
   opened by double-clicking it. Needs js/vendor/three.min.js first.

   The six legs are solved with real inverse kinematics: the cab's position and
   attitude come first, then each leg is stretched to reach its platform joint. */
window.Sim = (function () {
  'use strict';
  const T = window.THREE;
  if (!T) return null;

  const C = { sky: 0x1673cf, deep: 0x0a4a94, earth: 0x6b3a17, yellow: 0xffd21f, white: 0xf6f7f8, steel: 0x8d969f, dark: 0x23272c };
  const mat = (color, rough = 0.5, metal = 0, more) => new T.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, more));
  const M = {
    shell: mat(C.white, 0.38), blue: mat(C.sky, 0.4), deep: mat(C.deep, 0.45), yellow: mat(C.yellow, 0.45),
    steel: mat(C.steel, 0.32, 0.75), chrome: mat(0xe6ebf0, 0.14, 1), dark: mat(C.dark, 0.6, 0.25),
    grey: mat(0xb9c0c7, 0.6), floor: mat(0x3a2413, 0.85), rubber: mat(0x16181b, 0.85)
  };

  const mesh = (geo, m, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    return o;
  };
  const cyl = (r1, r2, h, m, x, y, z, seg = 28) => mesh(new T.CylinderGeometry(r1, r2, h, seg), m, x, y, z);
  const ball = (r, m, x, y, z) => mesh(new T.SphereGeometry(r, 24, 16), m, x, y, z);

  // A box with softened edges
  function rbox(w, h, d, r, m, x, y, z) {
    const s = new T.Shape(), a = w / 2 - r, b = d / 2 - r;
    s.moveTo(-a, -b - r); s.lineTo(a, -b - r); s.quadraticCurveTo(a + r, -b - r, a + r, -b);
    s.lineTo(a + r, b); s.quadraticCurveTo(a + r, b + r, a, b + r);
    s.lineTo(-a, b + r); s.quadraticCurveTo(-a - r, b + r, -a - r, b);
    s.lineTo(-a - r, -b); s.quadraticCurveTo(-a - r, -b - r, -a, -b - r);
    return slab(s, h, Math.min(r * 0.6, h * 0.2), m, x, y, z);
  }
  // Extrude a plan-view shape upwards, centred on y
  function slab(shape, h, bevel, m, x = 0, y = 0, z = 0) {
    const g = new T.ExtrudeGeometry(shape, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 40 });
    g.translate(0, 0, -(h - bevel * 2) / 2);
    g.rotateX(-Math.PI / 2);
    return mesh(g, m, x, y, z);
  }
  // A straight round bar between two points
  function bar(a, b, r, m) {
    const o = cyl(r, r, 1, m, 0, 0, 0, 14);
    stretch(o, a, b);
    return o;
  }
  const UP = new T.Vector3(0, 1, 0), tmp = new T.Vector3();
  function stretch(o, a, b) {
    tmp.subVectors(b, a);
    const len = tmp.length();
    o.position.copy(a).addScaledVector(tmp, 0.5);
    o.scale.y = len;
    o.quaternion.setFromUnitVectors(UP, tmp.divideScalar(len));
  }
  const V = (x, y, z) => new T.Vector3(x, y, z);

  // Plan view of the visual display: a wide drum at the nose (+x), narrowing aft
  function drum(grow = 0) {
    const s = new T.Shape(), R = 2.15 + grow, a0 = 1.95;
    s.moveTo(-1.35 - grow, -1.2 - grow);
    s.lineTo(Math.cos(a0) * R + 0.35, -Math.sin(a0) * R);
    s.absarc(0.35, 0, R, -a0, a0, false);
    s.lineTo(-1.35 - grow, 1.2 + grow);
    s.closePath();
    return s;
  }

  function buildCab() {
    const g = new T.Group();
    // Steel frame under the cab
    g.add(rbox(5.7, 0.2, 2.5, 0.12, M.dark, -0.35, 0.1, 0));
    for (const z of [-0.95, 0, 0.95]) g.add(rbox(5.5, 0.22, 0.2, 0.04, M.steel, -0.3, -0.06, z));
    for (const x of [-2.2, -0.6, 1.1]) g.add(rbox(0.2, 0.2, 2.6, 0.04, M.steel, x, -0.08, 0));
    // Visual display drum
    g.add(slab(drum(), 2.75, 0.3, M.shell, 0.45, 1.68, 0));
    g.add(slab(drum(0.025), 0.34, 0.05, M.blue, 0.45, 0.98, 0));
    g.add(slab(drum(0.03), 0.07, 0.01, M.yellow, 0.45, 0.72, 0));
    g.add(slab(drum(0.012), 0.022, 0, M.grey, 0.45, 2.42, 0));
    // Projector hood on top
    g.add(rbox(1.9, 0.62, 2.2, 0.3, M.shell, -0.2, 3.28, 0));
    g.add(rbox(1.5, 0.12, 1.7, 0.2, M.grey, -0.2, 3.63, 0));
    for (const z of [-0.62, 0, 0.62]) g.add(rbox(0.06, 0.2, 0.42, 0.02, M.dark, 0.76, 3.28, z));
    // Instructor cabin, aft
    g.add(rbox(2.2, 2.45, 2.35, 0.18, M.shell, -2.15, 1.42, 0));
    g.add(rbox(2.22, 0.34, 2.38, 0.18, M.blue, -2.15, 0.98, 0));
    g.add(rbox(2.23, 0.07, 2.39, 0.18, M.yellow, -2.15, 0.72, 0));
    g.add(rbox(1.3, 0.34, 1.5, 0.1, M.grey, -2.2, 2.78, 0));
    for (const s of [-1, 1]) {
      g.add(rbox(0.86, 1.72, 0.05, 0.02, M.grey, -2.3, 1.22, s * 1.19));       // door
      g.add(rbox(0.3, 0.4, 0.06, 0.02, M.dark, -2.3, 1.72, s * 1.2));           // its window
      g.add(rbox(0.05, 0.22, 0.07, 0.015, M.yellow, -1.97, 1.18, s * 1.22));
      for (let i = 0; i < 6; i++) g.add(rbox(0.34, 0.03, 0.04, 0.01, M.dark, -1.4, 2.0 + i * 0.075, s * 1.19));
      // Walkway and handrail beside the door
      g.add(rbox(1.5, 0.07, 0.62, 0.03, M.steel, -2.3, 0.2, s * 1.52));
      const z = s * 1.8;
      for (const x of [-3.0, -2.3, -1.6]) g.add(bar(V(x, 0.2, z), V(x, 1.12, z), 0.024, M.yellow));
      for (const y of [0.66, 1.12]) g.add(bar(V(-3.0, y, z), V(-1.6, y, z), 0.024, M.yellow));
    }
    g.add(cyl(0.09, 0.1, 0.16, M.yellow, -2.75, 3.0, 0.5));
    return g;
  }

  // Six legs in three pairs, as on a real motion base
  const deg = Math.PI / 180;
  const ring = (r, angles, y) => angles.map(a => V(Math.cos(a * deg) * r, y, Math.sin(a * deg) * r));
  const BASE = ring(2.75, [-9, 9, 111, 129, 231, 249], 0.42);
  const PLAT = ring(1.95, [-51, 51, 69, 171, 189, 291], -0.24);
  const REST = 2.62, LMIN = 2.35, LMAX = 4.15;

  function buildSim() {
    const root = new T.Group(), cab = buildCab(), legs = [];
    root.add(cab);
    for (const p of PLAT) { cab.add(ball(0.17, M.dark, p.x, p.y, p.z)); cab.add(rbox(0.42, 0.16, 0.42, 0.06, M.steel, p.x, p.y + 0.14, p.z)); }
    for (let i = 0; i < 6; i++) {
      const b = BASE[i];
      root.add(rbox(0.62, 0.3, 0.62, 0.08, M.dark, b.x, 0.15, b.z), ball(0.2, M.steel, b.x, b.y, b.z));
      const leg = {
        body: cyl(0.155, 0.17, 1, M.shell, 0, 0, 0), collar: cyl(0.2, 0.2, 1, M.blue, 0, 0, 0),
        rod: cyl(0.078, 0.078, 1, M.chrome, 0, 0, 0), foot: cyl(0.19, 0.19, 1, M.yellow, 0, 0, 0), ext: 0.5
      };
      root.add(leg.body, leg.collar, leg.rod, leg.foot);
      legs.push(leg);
    }
    const a = V(0, 0, 0), dir = V(0, 0, 0), p1 = V(0, 0, 0), p2 = V(0, 0, 0);
    const at = d => p2.copy(a).addScaledVector(dir, d).clone();
    // pitch, roll, yaw in degrees; heave, surge, sway in metres
    function pose(s) {
      cab.position.set(s.surge || 0, REST + (s.heave || 0), s.sway || 0);
      cab.rotation.set((s.roll || 0) * deg, (s.yaw || 0) * deg, (s.pitch || 0) * deg, 'YZX');
      cab.updateMatrix();
      legs.forEach((leg, i) => {
        a.copy(BASE[i]);
        p1.copy(PLAT[i]).applyMatrix4(cab.matrix);
        dir.subVectors(p1, a);
        const len = dir.length();
        dir.divideScalar(len);
        const body = 1.62;
        stretch(leg.foot, at(0.16), at(0.34));
        stretch(leg.body, at(0.3), at(body));
        stretch(leg.collar, at(body - 0.14), at(body + 0.04));
        stretch(leg.rod, at(body - 0.2), p1);
        leg.ext = Math.min(1, Math.max(0, (len - LMIN) / (LMAX - LMIN)));
      });
    }
    pose({});
    return { root, cab, legs, pose };
  }

  // A small light studio, so the metal has something to reflect
  function studio(renderer) {
    const s = new T.Scene(), box = new T.BoxGeometry();
    s.background = new T.Color(0x9fc4e8);
    const panel = (c, k, x, y, z, w, h, d) => {
      const o = new T.Mesh(box, new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k) }));
      o.position.set(x, y, z); o.scale.set(w, h, d); s.add(o);
    };
    panel(0xffffff, 5, 0, 9, 0, 9, 0.2, 9);
    panel(0xffffff, 3, -9, 3, 5, 0.2, 7, 6);
    panel(0xffe0b0, 2, 9, 2, -4, 0.2, 5, 6);
    panel(0x5a3218, 0.8, 0, -5, 0, 30, 0.2, 30);
    const p = new T.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture;
    p.dispose();
    return t;
  }

  function lights(scene, size = 7, map = 2048) {
    const sun = new T.DirectionalLight(0xfff2dc, 2.3);
    sun.position.set(5, 11, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(map, map);
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 40 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5;
    scene.add(sun, sun.target, new T.HemisphereLight(0xd8ebff, 0x6b4a30, 0.5));
    return sun;
  }

  function makeRenderer(canvas, alpha = true) {
    const r = new T.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.toneMapping = T.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    return r;
  }

  return { T, C, M, mat, mesh, cyl, ball, rbox, slab, bar, V, drum, buildCab, buildSim, studio, lights, makeRenderer };
})();

/* Motion profiles. mode: idle, takeoff, turbulence or landing; m: seconds since
   that mode began; t: seconds overall. Returns degrees and metres. */
window.simMotion = (function () {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const ease = t => t * t * (3 - 2 * t), ramp = (t, a, b) => ease(clamp((t - a) / (b - a), 0, 1));
  const noise = (t, k) => Math.sin(t * 2.3 + k) * 0.5 + Math.sin(t * 5.1 + k * 2.7) * 0.3 + Math.sin(t * 11.7 + k * 5.3) * 0.2;
  return function (mode, m, t) {
    const p = { pitch: 3 + 3.2 * Math.sin(t * 0.55), roll: 7.5 * Math.sin(t * 0.42 + 3.6), heave: 0.22 + 0.13 * Math.sin(t * 0.8), surge: 0, sway: 0.12 * Math.sin(t * 0.42), yaw: 1.5 * Math.sin(t * 0.3) };
    if (mode === 'takeoff') {
      const up = ramp(m, 2.2, 3.8) * (1 - ramp(m, 6.4, 8)), run = ramp(m, 0, 0.6) * (1 - ramp(m, 2.4, 3));
      p.pitch = 1 + 15 * up; p.roll = 0.9 * noise(m * 2.4, 1) * run; p.heave = 0.15 + 0.3 * up + 0.03 * noise(m * 6, 2) * run; p.surge = 0.3 * ramp(m, 0, 1.4) * (1 - ramp(m, 5, 8));
    } else if (mode === 'turbulence') {
      const k = ramp(m, 0, 0.8) * (1 - ramp(m, 5.6, 7));
      p.pitch = 2 + 7 * k * noise(m, 1); p.roll = 13 * k * noise(m * 0.9, 4); p.heave = 0.25 + 0.38 * k * noise(m * 1.2, 7); p.sway = 0.2 * k * noise(m, 9);
    } else if (mode === 'landing') {
      const bump = m > 3.2 ? Math.exp(-(m - 3.2) * 2.6) * Math.cos((m - 3.2) * 13) : 0;
      p.pitch = 2 + 6 * ramp(m, 0.6, 2.8) * (1 - ramp(m, 3.4, 5)); p.roll = 5 * Math.sin(m * 1.5) * (1 - ramp(m, 1.4, 3));
      p.heave = 0.45 - 0.35 * ramp(m, 0, 3.2) - 0.24 * bump; p.surge = -0.28 * ramp(m, 3.4, 4.2) * (1 - ramp(m, 5.4, 7));
    }
    return p;
  };
})();
