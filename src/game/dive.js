// Project Deep Blue — spearfishing: diver controller, oxygen/depth, speargun + drag ballistics, reef fish AI, schools, sharks, jellyfish,
// things to gather (urchins, shells, crabs), the octopus, and the animals you only meet (turtles, pyjama sharks, seadragons, nudibranchs,
// a whale shark, mantas, the hammerhead school round the wreck).
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M, G = DB.G;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const YAX = V3(0, 1, 0), _a = V3(), _b = V3(), _c = V3(), _d = V3(), _e = new T.Euler(0, 0, 0, 'YZX'), _q = new T.Quaternion(), _m = new T.Matrix4(), _s = V3();
  const f0 = V3(), f1 = V3(), s0 = V3(), s1 = V3();      // segment end points handed to segDist (which owns _a.._d)
  // sharks: height of the line between back and belly, its softness, how dark the back and how pale the belly
  const COAT = { shark: { tone: [-0.012, 0.016, 0.92, 1.35] }, greatWhite: { tone: [-0.022, 0.010, 0.50, 1.55] } };
  const SILVER = { jack: 1.0, amberjack: 0.9, tuna: 1.0, marlin: 0.85, sailfish: 0.8, mahi: 0.7, seabream: 0.5, parrotfish: 0.3, grouper: 0.14, giantGrouper: 0.12, shark: 0.10, greatWhite: 0.06, pyjama: 0.1, mullet: 0.9, seadragon: 0.03, whaleShark: 0.1, hammerhead: 0.26, manta: 0.05 };
  // behaviour: shy = flee radius (m), cruise / burst speed (m/s), hp, hover height above the seabed, roam radius
  const AI = {
    grouper: { shy: 2.6, cruise: 0.45, burst: 3.6, hp: 95, hover: 0.9, roam: 5 }, giantGrouper: { shy: 2.0, cruise: 0.35, burst: 3.0, hp: 210, hover: 1.4, roam: 6 },
    seabream: { shy: 3.8, cruise: 0.8, burst: 4.6, hp: 45, hover: 1.6, roam: 9 }, parrotfish: { shy: 3.2, cruise: 0.7, burst: 4.2, hp: 30, hover: 0.8, roam: 7 },
    amberjack: { shy: 4.6, cruise: 1.9, burst: 6.5, hp: 70, hover: 4.5, roam: 26 },
  };

  // closest distance between segments p0p1 and q0q1
  function segDist(p0, p1, q0, q1) {
    const u = _a.subVectors(p1, p0), v = _b.subVectors(q1, q0), w = _c.subVectors(p0, q0);
    const a = u.dot(u), b = u.dot(v), c = v.dot(v), d = u.dot(w), e = v.dot(w), D = a * c - b * b;
    let sN, sD = D, tN, tD = D;
    if (D < 1e-9) { sN = 0; sD = 1; tN = e; tD = c; } else { sN = b * e - c * d; tN = a * e - b * d; if (sN < 0) { sN = 0; tN = e; tD = c; } else if (sN > sD) { sN = sD; tN = e + b; tD = c; } }
    if (tN < 0) { tN = 0; if (-d < 0) sN = 0; else if (-d > a) sN = sD; else { sN = -d; sD = a; } }
    else if (tN > tD) { tN = tD; if (-d + b < 0) sN = 0; else if (-d + b > a) sN = sD; else { sN = -d + b; sD = a; } }
    const sc = Math.abs(sN) < 1e-9 ? 0 : sN / sD, tc = Math.abs(tN) < 1e-9 ? 0 : tN / (tD || 1);
    return _d.copy(w).addScaledVector(u, sc).addScaledVector(v, -tc).length();
  }
  const yawOf = (vx, vz) => Math.atan2(vx, vz) - Math.PI / 2;
  DB.segDist = segDist;

  // distance from point p to segment ab
  function segPoint(a, b, p) {
    const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z, l2 = abx * abx + aby * aby + abz * abz;
    const t = l2 > 1e-9 ? M.sat(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / l2) : 0;
    return Math.hypot(a.x + abx * t - p.x, a.y + aby * t - p.y, a.z + abz * t - p.z);
  }

  // sea urchin: a flattened test bristling with spines (about 2 units across; instances are scaled to ~15 cm)
  let _urchin = null;
  function urchinGeo() {
    if (_urchin) return _urchin;
    const r = M.rng(77), q = new T.Quaternion(), up = V3(0, 1, 0), d = V3();
    const test = new T.SphereGeometry(0.4, 12, 8); test.scale(1, 0.7, 1); test.translate(0, 0.28, 0);
    const parts = [test];
    for (let i = 0; i < 120; i++) {
      const y = -0.15 + r() * 1.15, th = r() * 6.2832, rr = Math.sqrt(Math.max(1 - y * y, 0)), len = 0.42 + r() * 0.3;
      d.set(Math.cos(th) * rr, y, Math.sin(th) * rr).normalize();
      const g = new T.CylinderGeometry(0.002, 0.022, len, 4, 1, true); g.translate(0, len / 2, 0);
      g.applyQuaternion(q.setFromUnitVectors(up, d)); g.translate(d.x * 0.36, 0.28 + d.y * 0.25, d.z * 0.36);
      parts.push(g);
    }
    return (_urchin = G.merge(parts));
  }

  // octopus, resting pose: mantle toward +x (it leads when the animal jets), eight arms splayed on the ground.
  // aArm = (distance along the arm, phase) drives the writhing / trailing in the submerged material's vertex shader.
  let _octo = null;
  function octopusGeo() {
    if (_octo) return _octo;
    const pos = [], col = [], arm = [], idx = [], skin = [0.36, 0.13, 0.075], pale = [0.6, 0.42, 0.36];
    const add = (g, c) => {      // a body part (not on an arm)
      const p = g.attributes.position, off = pos.length / 3;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.4 * M.noise2(p.getX(i) * 31 + 3, p.getZ(i) * 31 + p.getY(i) * 17); pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(c[0] * k, c[1] * k, c[2] * k); arm.push(0, 0); }
      for (let i = 0; i < g.index.count; i++) idx.push(off + g.index.getX(i));
    };
    const mantle = new T.SphereGeometry(1, 20, 14); mantle.scale(0.21, 0.125, 0.135); mantle.rotateZ(0.32); mantle.translate(0.2, 0.125, 0);
    const head = new T.SphereGeometry(0.1, 16, 12); head.scale(1.05, 0.85, 1); head.translate(0.01, 0.075, 0);
    add(mantle, skin); add(head, skin);
    for (const s of [-1, 1]) {
      const eye = new T.SphereGeometry(0.03, 10, 8); eye.translate(0.035, 0.135, s * 0.07); add(eye, [0.85, 0.7, 0.3]);
      const pupil = new T.SphereGeometry(0.014, 8, 6); pupil.scale(1.5, 0.45, 1.3); pupil.translate(0.04, 0.138, s * 0.09); add(pupil, [0.02, 0.02, 0.02]);
    }
    const NA = 8, NS = 18, NR = 6;
    for (let a = 0; a < NA; a++) {
      const ang = ((a + 0.5) / NA) * 6.2832, dx = Math.cos(ang), dz = Math.sin(ang), ph = a * 1.7 + 0.4, len = 0.5 + 0.08 * Math.sin(a * 2.3), off = pos.length / 3;
      for (let s = 0; s <= NS; s++) {
        const t = s / NS, r = 0.04 * Math.pow(1 - t, 1.15) + 0.004, d = 0.05 + t * len, curl = Math.sin(t * 5 + ph) * 0.07 * t;
        const cx = dx * d - dz * curl, cz = dz * d + dx * curl, cy = 0.03 + r * 0.9 + 0.035 * Math.sin(t * 3.14) * (a % 2 ? 1 : 0.4);
        for (let k = 0; k < NR; k++) {
          const th = (k / NR) * 6.2832, ox = Math.cos(th) * r, oy = Math.sin(th) * r, c = oy < -r * 0.3 ? pale : skin, n = 0.8 + 0.4 * M.noise2(a * 7 + t * 23, k * 3 + t * 11);
          pos.push(cx - dz * ox, cy + oy, cz + dx * ox); col.push(c[0] * n, c[1] * n, c[2] * n); arm.push(t, ph);
        }
      }
      for (let s = 0; s < NS; s++) for (let k = 0; k < NR; k++) { const a0 = off + s * NR + k, a1 = off + s * NR + ((k + 1) % NR); idx.push(a0, a0 + NR, a1, a1, a0 + NR, a1 + NR); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('aArm', new T.Float32BufferAttribute(arm, 2)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return (_octo = g);
  }

  // the turtle's painted shell, with more between its lights and darks and warmer, so the plates still show in green water
  function shell(g0) {
    const g = g0.clone(), c = g.attributes.color, a = new Float32Array(c.count * 3), m = [0, 0, 0]; for (let i = 0; i < c.count; i++) { m[0] += c.getX(i); m[1] += c.getY(i); m[2] += c.getZ(i); }
    const l0 = (m[0] + m[1] + m[2]) / c.count / 3;
    for (let i = 0; i < c.count; i++) { const l = (c.getX(i) + c.getY(i) + c.getZ(i)) / 3, k = Math.pow(l / l0, 0.45) * 2.3; a[i * 3] = c.getX(i) * k * 1.35; a[i * 3 + 1] = c.getY(i) * k; a[i * 3 + 2] = c.getZ(i) * k * 0.95; }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); return g;
  }
  const Dive = (DB.Dive = {
    active: false, pos: V3(), vel: V3(), o2: 1, depth: 0, maxDepth: 40, bag: [], torch: false, loaded: true, sprint: false,
    targets: [], sharks: [], warn: '', sharkNear: 0, danger: 0, prompt: '', t: 0, breathT: 0, blackout: 0, hurt: 0, marker: null, spear: { state: 'loaded', pos: V3(), vel: V3(), prev: V3(), t: 0, fish: null },
    items: [], crabs: [], octos: [], meets: [], seen: new Set(), chest: null, chestOpen: false, lock: null, pick: null, _lk: { pos: null, vel: null, dist: 0, name: '' },

    init(scene, camera) {
      this.scene = scene; this.camera = camera;
      const UW = DB.UW, A = DB.Assets;
      const eye = (this.eye = new T.Group()); scene.add(eye);      // where she looks from: the camera is there too, except in the third-person view
      const rig = (this.rig = new T.Group()); rig.visible = false; eye.add(rig); DB.Diver.init(scene);
      const gun = (this.gun = new T.Group()); rig.add(gun);
      // --- speargun (gun space: barrel along -Z, origin at the top of the grip; built by tools/blender/speargun.py)
      const gt = A.maps('rig_speargun'), gunMat = UW.material({ map: gt.map, normalMap: gt.normalMap, normalFlip: -1, emis: 0.12, gloss: 0.55 });
      const body = new T.Mesh(A.geo('rig_speargun', 0), gunMat); body.frustumCulled = false; gun.add(body);
      // the rubbers: drawn back to the shaft, or hanging slack from the muzzle once it has flown
      this.bands = [2, 3].map((i) => { const m = new T.Mesh(A.geo('rig_speargun', i), gunMat); m.frustumCulled = false; if (i === 3) m.position.set(0, 0, -0.985); gun.add(m); return m; }); this.slackT = 9;
      // shaft (detaches when fired)
      this.shaftGeo = A.geo('rig_speargun', 1);
      this.shaft = new T.Mesh(this.shaftGeo, gunMat); this.shaft.position.set(0, 0.029, 0.04); this.shaft.frustumCulled = false; gun.add(this.shaft);
      this.flying = new T.Mesh(this.shaftGeo, gunMat); this.flying.visible = false; this.flying.frustumCulled = false; scene.add(this.flying);
      this.line = new DB.Line(14, 0.004, new T.Vector3(0.9, 1.0, 1.0), 0.8); this.line.mesh.visible = false; scene.add(this.line.mesh);
      const am = DB.Rig.armMaterials(true);
      this.armR = new DB.Rig.Arm(false, DB.Rig.GRIPS.trigger, am); this.armL = new DB.Rig.Arm(true, DB.Rig.GRIPS.barrel, am);
      this.armR.learn('pull', Object.assign({}, DB.Rig.GRIPS.trigger, { open: { 0: [24, 62, 40] } })); this.trig = 0; this.oR = [0, 0, 0, 0, 0]; this.oL = [0, 0, 0, 0, 0];
      gun.add(this.armR.group, this.armL.group);
      // dive computer on the left wrist: depth, time and air, read off the arm rather than the HUD
      {
        const cv = document.createElement('canvas'); cv.width = 128; cv.height = 96; const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace;
        const g = new T.Group(), cs = [G.tint(G.rbox(0.05, 0.015, 0.041, 0.006, 2), 0x15191e), G.tint(G.xf(G.torus(0.0305, 0.0052, 8, 30), [-0.0305, 0, 0], [0, 0, 0], [1, 1, 1]), 0x101418), G.tint(G.xf(G.cyl(0.0035, 0.0035, 0.008, 10), [0.0, 0.0, 0.023], [Math.PI / 2, 0, 0]), 0x3f9d9b)];
        const body = new T.Mesh(G.merge([cs[0], cs[2]]), UW.material({ vertexColors: true })), scr = new T.Mesh(new T.PlaneGeometry(0.041, 0.031).rotateX(-Math.PI / 2).translate(0, 0.0079, 0), UW.material({ map: tex, emis: 0.9 }));
        const band = new T.Mesh(G.merge([G.tint(G.xf(G.torus(0.034, 0.0042, 8, 34), null, [Math.PI / 2, 0, 0], [0.77, 0.95, 2.2]), 0x101418)]), UW.material({ vertexColors: true }));
        for (const m of [body, scr, band]) m.frustumCulled = false;
        g.add(body, scr); this.wrist = { cv, tex, g, t: 0 }; band.position.y = 0.046; this.armL.fore.add(band, g);
      }
      this.elR = V3(0.46, -0.6, 0.12); this.elL = V3(-0.3, -0.66, -0.02);
      this.kick = 0; this.reloadT = 0; this.swayX = 0; this.swayY = 0;

      this.buildCreatures();
      this.buildExtras();
    },

    // ---------------------------------------------------------------- creatures
    makeFish(key, L) {
      const f = DB.Fish.get(key), sp = DB.Species[key];
      const mat = DB.UW.material({ map: f.tex, normalMap: f.nor, normalFlip: f.up ? 1 : -1, vertexColors: f.col, swim: !sp.wing, swimV: sp.swimV, wing: sp.wing, silver: SILVER[key] || 0.5, side: T.DoubleSide, coat: COAT[key] });
      const mesh = new T.Mesh(f.geo, mat); mesh.scale.setScalar(L); mesh.rotation.order = 'YZX'; mesh.frustumCulled = false;
      return mesh;
    },
    addTarget(key, x, z, opts = {}) {
      const ind = DB.Fish.roll(key, this.rnd, opts.bias || 1.5), ai = AI[key] || AI.seabream, W = DB.World;
      const mesh = this.makeFish(key, ind.L); DB.Reef.group.add(mesh);
      const y = Math.min(W.height(x, z) + ai.hover + ind.L * 0.3 + (opts.dy || 0), -1.5);
      const f = Object.assign(ind, { ai, mesh, home: V3(x, y, z), pos: V3(x, y, z), vel: V3(), goal: V3(x, y, z), head: this.rnd() * 6.28, pitch: 0, state: 'idle', timer: this.rnd() * 3, hp: ai.hp * (0.6 + 0.8 * (ind.L - ind.sp.L[0]) / (ind.sp.L[1] - ind.sp.L[0])), phase: this.rnd() * 9, alive: true, bleed: 0, radius: Math.max(ind.sp.prof.reduce((m, p) => Math.max(m, p[1], p[2]), 0) * ind.L, 0.07) });
      this.targets.push(f); return f;
    },
    buildCreatures() {
      const W = DB.World, R = DB.Reef, rnd = (this.rnd = M.rng(2024));
      const near = (b, r) => { const a = rnd() * 6.283; return [b.x + Math.cos(a) * (b.r + r), b.z + Math.sin(a) * (b.r + r)]; };
      const bom = W.bommies.filter((b) => Math.hypot(b.x, b.z) < 60 && W.height(b.x, b.z) > -30);
      for (let i = 0; i < 6; i++) { const b = bom[(i * 3) % bom.length], [x, z] = near(b, 1.5); this.addTarget('grouper', x, z); }
      for (let i = 0; i < 9; i++) { const b = bom[(i * 2 + 1) % bom.length], [x, z] = near(b, 2.5); this.addTarget('parrotfish', x, z); }
      for (let i = 0; i < 7; i++) { const a = rnd() * 6.283, d = 8 + rnd() * 34; this.addTarget('seabream', Math.cos(a) * d, Math.sin(a) * d); }
      for (let i = 0; i < 3; i++) { const t = this.addTarget('amberjack', -22 + rnd() * 10, 14 + rnd() * 10, { dy: 2 }); t.home.set(-26, -9, 20); }
      this.addTarget('grouper', R.wreck.x + 6, R.wreck.z - 5); this.addTarget('grouper', R.wreck.x - 7, R.wreck.z + 6);
      this.giant = this.addTarget('giantGrouper', R.wreck.x + 2, R.wreck.z + 3, { bias: 1 });
      // schools (one instanced mesh per species): striped jacks over the reef, grey mullet just under the surface
      const SCH = [{ key: 'jack', n: 120, c: V3(10, -6, -14), r: 4.5 }, { key: 'jack', n: 100, c: V3(-20, -8, 12), r: 4 }, { key: 'mullet', n: 90, c: V3(22, -3, 18), r: 5, top: true }].filter((s) => DB.Fish.has(s.key));
      this.schools = []; this.sfish = []; this.schoolMeshes = [];
      for (const key of new Set(SCH.map((s) => s.key))) {
        const mine = SCH.filter((s) => s.key === key), total = mine.reduce((a, s) => a + s.n, 0), f = DB.Fish.get(key, true), sp = DB.Species[key];
        const ph = new Float32Array(total * 4); for (let i = 0; i < total; i++) { ph[i * 4] = rnd() * 6.28; ph[i * 4 + 1] = 9 + rnd() * 5; }
        const g = f.geo.clone(); g.setAttribute('aPhase', new T.InstancedBufferAttribute(ph, 4));
        const im = new T.InstancedMesh(g, DB.UW.material({ map: f.tex, swim: true, instPhase: true, silver: SILVER[key], side: T.DoubleSide }), total);
        im.frustumCulled = false; R.group.add(im); this.schoolMeshes.push(im);
        let k = 0;
        for (const s of mine) {
          Object.assign(s, { sp, im, v: V3(1, 0, 0), goal: V3(), timer: 0, scare: 0 }); this.schools.push(s);
          for (let i = 0; i < s.n; i++) {
            const a = rnd() * 6.283, b = Math.acos(rnd() * 2 - 1), rr = Math.cbrt(rnd());
            this.sfish.push({ s, i: k++, o: V3(Math.sin(b) * Math.cos(a) * rr, Math.cos(b) * rr * (s.top ? 0.22 : 0.55), Math.sin(b) * Math.sin(a) * rr), w: 0.3 + rnd() * 0.5, p: rnd() * 6.28, L: sp.L[0] + rnd() * (sp.L[1] - sp.L[0]), pos: V3(), alive: true });
          }
        }
      }
      // sharks: two bull sharks, and a great white that turns up late (or to a lot of blood) and takes two shafts to turn away
      [['shark', 2.5, V3(-50, -14, 40)], ['shark', 3.0, V3(-70, -19, -20)], ['greatWhite', 4.4, V3(64, -20, -66)]].forEach(([key, L, pos], i) => {
        if (!DB.Fish.has(key)) return;
        const mesh = this.makeFish(key, L); R.group.add(mesh);
        this.sharks.push({ key, mesh, L, pos, vel: V3(), head: 0, pitch: 0, state: 'patrol', timer: 70 + i * 80, ang: i * 3, phase: 0, orbit: 9, radius: 0.34, hits: 0, big: key === 'greatWhite' });
      });
      // hammerheads circle the wreck in a loose school. The first of them is also in `sharks`: linger near it and it peels off after you
      if (DB.Fish.has('hammerhead')) {
        const hs = (this.hammers = { ang: 0, cx: R.wreck.x, cz: R.wreck.z, list: [] });
        for (let i = 0; i < 7; i++) {
          const L = 2.4 + rnd() * 0.7, mesh = this.makeFish('hammerhead', L); R.group.add(mesh);
          hs.list.push({ mesh, L, a: i * 0.27 + rnd() * 0.1, r: 16 + (i % 3) * 2.6 + rnd(), up: 3.5 + (i % 4) * 1.5 + rnd(), phase: rnd() * 6, pos: V3(), goal: V3() });
        }
        const lead = hs.list[0];
        this.sharks.push({ key: 'hammerhead', mesh: lead.mesh, L: lead.L, pos: lead.pos, vel: V3(), head: 0, pitch: 0, state: 'patrol', timer: 5, ang: 0, phase: 0, orbit: 9, radius: 0.3, hits: 0, slot: lead });
      }
      // jellyfish
      const bell = new T.LatheGeometry([[0.0, 0.26], [0.1, 0.25], [0.2, 0.2], [0.27, 0.1], [0.29, 0.0], [0.25, -0.04], [0.2, -0.02]].map((p) => new T.Vector2(p[0], p[1])), 16), parts = [bell];
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283, r0 = 0.16 + (i % 3) * 0.035; parts.push(G.tube([V3(Math.cos(a) * r0, -0.02, Math.sin(a) * r0), V3(Math.cos(a) * r0 * 0.9, -0.4, Math.sin(a) * r0 * 0.9), V3(Math.cos(a + 0.4) * r0 * 0.7, -0.85, Math.sin(a + 0.4) * r0 * 0.7), V3(Math.cos(a + 0.2) * r0 * 0.6, -1.3, Math.sin(a + 0.2) * r0 * 0.6)], 0.006, 4, false, 10)); }
      const jg = G.merge(parts), NJ = 12, jp = new Float32Array(NJ); for (let i = 0; i < NJ; i++) jp[i] = rnd() * 6.28;
      jg.setAttribute('aJ', new T.InstancedBufferAttribute(jp, 1));
      this.jelly = new T.InstancedMesh(jg, new T.ShaderMaterial({
        vertexShader: `attribute float aJ; uniform float uWTime; varying vec3 vW; varying vec3 vN; varying float vY;
          void main(){ vec3 p = position; float pulse = sin(uWTime * 1.7 + aJ); float k = smoothstep(-0.1, 0.26, p.y);
            p.xz *= 1.0 + pulse * 0.16 * (1.0 - k) * step(-0.05, p.y) ; p.y += pulse * 0.03;
            if (p.y < -0.05) { p.x += sin(uWTime * 1.3 + p.y * 5.0 + aJ) * 0.05 * -p.y; p.z += cos(uWTime * 1.1 + p.y * 4.0 + aJ) * 0.05 * -p.y; }
            vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vY = position.y; gl_Position = projectionMatrix * viewMatrix * wp; }`,
        fragmentShader: `varying vec3 vW; varying vec3 vN; varying float vY;\n${DB.GLSL.common}\n${DB.GLSL.water}\n void main(){ vec3 toP = vW - cameraPosition; float d = length(toP); vec3 rd = toP / d;
            float rim = pow(1.0 - abs(dot(normalize(vN), -rd)), 1.6); float depth = max(-vW.y, 0.0);
            vec3 c = (vec3(0.95, 0.55, 0.85) * (0.25 + rim * 1.3) + vec3(0.3, 0.6, 1.0) * 0.12) * (sunAtDepth(depth) * 0.3 + ambAtDepth(depth) * 0.6 + 0.02);
            c = waterFog(c, rd, d, max(-cameraPosition.y, 0.0)); gl_FragColor = vec4(c, (0.18 + rim * 0.75) * (vY < -0.05 ? 0.6 : 1.0)); }`,
        uniforms: DB.Ocean.water, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false,
      }), NJ);
      this.jelly.frustumCulled = false; this.jelly.renderOrder = 12; R.group.add(this.jelly);
      this.jellies = [];
      for (let i = 0; i < NJ; i++) { const a = rnd() * 6.283, d = 14 + rnd() * 46; this.jellies.push({ pos: V3(Math.cos(a) * d - 8, -3 - rnd() * 9, Math.sin(a) * d + 6), ph: rnd() * 6, s: 0.7 + rnd() * 0.9, cd: 0 }); }
    },

    // ---------------------------------------------------------------- things to gather, the octopus, turtles, the chest
    buildExtras() {
      const W = DB.World, R = DB.Reef, A = DB.Assets, UW = DB.UW, rnd = this.rnd, items = (this.items = []);
      const spot = (rocky, rmax) => {      // somewhere on the reef: rocky ground or open sand, clear of the wreck
        for (let i = 0; i < 80; i++) {
          const a = rnd() * 6.283, d = 6 + Math.sqrt(rnd()) * (rmax - 6), x = Math.cos(a) * d, z = Math.sin(a) * d, rk = W.rockiness(x, z), h = W.height(x, z);
          if ((rocky ? rk > 0.6 : rk < 0.25) && h > -26 && Math.hypot(x - R.wreck.x, z - R.wreck.z) > 12) return { x, z, y: h };
        }
        return null;
      };
      const mapped = (name) => { const m = A.maps(name, A.parts(name)[0].mat); return UW.material({ map: m.map, normalMap: m.normalMap, normalFlip: -1 }); };
      const kinds = [
        { key: 'urchin', geo: urchinGeo(), mat: UW.material({ color: 0x2a1238, detail: R.detailTex, detailScale: 9 }), n: 18, rocky: true, size: [0.07, 0.1], lift: 0 },
        A.has('lambis_shell') && { key: 'conch', geo: A.geo('lambis_shell', 0), mat: mapped('lambis_shell'), n: 12, rocky: false, size: [1.7, 2.8], lift: 0.01 },
        A.has('fab_starfish') && { key: 'starfish', geo: A.geo('fab_starfish', 0), mat: mapped('fab_starfish'), n: 16, rocky: false, size: [2.0, 3.4], lift: 0.005 },
        // these two are packed centred, one unit long: liftK raises them by a share of their size. watch: looked at (E), not taken
        A.has('fab_crab') && { key: 'crab', geo: A.geo('fab_crab', 0), mat: mapped('fab_crab'), n: 9, rocky: false, size: DB.Species.crab.L, lift: 0, liftK: 0.15 },
        A.has('fab_seaslug') && { key: 'nudibranch', geo: A.geo('fab_seaslug', 0), mat: mapped('fab_seaslug'), n: 8, rocky: true, size: DB.Species.nudibranch.L, lift: 0, liftK: 0.19, watch: true },
      ].filter(Boolean);
      for (const k of kinds) {
        const im = new T.InstancedMesh(k.geo, k.mat, k.n); im.frustumCulled = false; R.group.add(im);
        k.geo.computeBoundingBox(); const dim = k.geo.boundingBox.getSize(_a), native = Math.max(dim.x, dim.y, dim.z);
        for (let i = 0; i < k.n; i++) {
          const p = spot(k.rocky, 52); if (!p) { im.count = i; break; }
          const s = k.size[0] + rnd() * (k.size[1] - k.size[0]), lift = k.lift + (k.liftK || 0) * s;
          items.push({ key: k.key, im, i, pos: V3(p.x, p.y + lift, p.z), s, lift, rot: rnd() * 6.283, tx: (rnd() - 0.5) * 0.3, tz: (rnd() - 0.5) * 0.3, L: native * s, alive: true, watch: !!k.watch, seen: false });
        }
      }
      this.crabs = items.filter((it) => it.key === 'crab');
      for (const it of this.crabs) { it.home = it.pos.clone(); it.run = 0; it.dir = 0; it.tx = it.tz = 0; }
      // two octopuses, each with a den on rock
      this.octos = [];
      for (let i = 0; i < 2; i++) {
        const mesh = new T.Mesh(octopusGeo(), UW.material({ vertexColors: true, octo: true, detail: R.detailTex, detailScale: 5, side: T.DoubleSide }));
        mesh.rotation.order = 'YZX'; mesh.frustumCulled = false; R.group.add(mesh);
        const L = 0.5 + rnd() * 0.4, den = spot(true, 38) || { x: 8 + i * 9, z: -6, y: W.height(8 + i * 9, -6) }, sp = DB.Species.octopus;
        this.octos.push({ key: 'octopus', sp, mesh, L, kg: sp.wK * L * L * L, den: V3(den.x, den.y + 0.03 * L, den.z), pos: V3(), vel: V3(), goal: V3(), head: rnd() * 6.28, state: 'sit', jets: 0, calm: 0, jet: 0, flush: 0, timer: 0, alive: true, radius: 0.16 * L, t: rnd() * 9 });
      }
      // animals you only meet: green turtles over the reef, pyjama sharks nosing along the bottom, weedy seadragons hanging by the rocks.
      // v: cruise / startled speed, alt: height above the seabed, roam: how far from home (0 = the whole reef), see: how close counts as a sighting
      const MEET = [
        { key: 'turtle', n: 2, v: [0.62, 1.9], alt: [2.5, 8.5], floor: 0.9, turn: 1.6, roam: 0, see: 4, rad: 0.3, has: A.has('fab_turtle') },
        { key: 'pyjama', n: 2, v: [0.32, 1.6], alt: [0.3, 0.8], floor: 0.24, turn: 1.4, roam: 0, see: 3, rad: 0.18, has: DB.Fish.has('pyjama') },
        { key: 'seadragon', n: 3, v: [0.1, 0.4], alt: [0.5, 1.5], floor: 0.35, turn: 0.9, roam: 4, see: 2.2, rad: 0.12, has: DB.Fish.has('seadragon') },
        // glide: steered by heading in wide arcs (big animals do not turn on the spot). top: how close to the surface. at: where each one starts
        { key: 'whaleShark', n: 1, v: [0.75, 1.2], alt: [5, 9], floor: 2.8, top: -3.4, turn: 0.3, glide: true, see: 9, rad: 0.075, has: true, at: [[30, -26]] },
        { key: 'manta', n: 2, v: [0.95, 2.3], alt: [3, 7], floor: 1.3, top: -1.8, turn: 0.6, glide: true, see: 6, rad: 0.22, has: true, at: [[-26, -22], [14, 36]] },
      ];
      this.meets = [];
      for (const k of MEET) if (k.has) for (let i = 0; i < k.n; i++) {
        const sp = DB.Species[k.key], L = sp.L[0] + rnd() * (sp.L[1] - sp.L[0]);
        const mesh = k.key === 'turtle' ? new T.Mesh(shell(A.geo('fab_turtle', 0)), UW.material({ vertexColors: true, flap: true, emis: 0.05, detail: R.detailTex, detailScale: 3.5 })) : this.makeFish(k.key, L);
        mesh.rotation.order = 'YZX'; mesh.frustumCulled = false; mesh.scale.setScalar(L); R.group.add(mesh);
        const h = k.at ? { x: k.at[i][0], z: k.at[i][1] } : k.roam ? spot(false, 40) || { x: 6 + i * 7, z: 9 } : { x: -8 + i * 26 + (k.key === 'pyjama' ? 15 : 0), z: 8 - i * 24 };
        const y = Math.min(W.height(h.x, h.z) + k.alt[0] + rnd() * (k.alt[1] - k.alt[0]), (k.top || -1.4) - 0.4);
        this.meets.push({ key: k.key, k, sp, mesh, L, kg: sp.wK * L * L * L, home: V3(h.x, y, h.z), pos: V3(h.x, y, h.z), vel: V3(), goal: V3(h.x, y, h.z), head: rnd() * 6.28, dir: rnd() * 6.28, pitch: 0, timer: 0, phase: rnd() * 6, scare: 0, radius: k.rad * L });
      }
      // the pirates' chest, half sunk in the sand beside the wreck
      if (A.has('fab_chest')) {
        const mats = window.DBA.models.fab_chest.mats, x = R.wreck.x + 7.5, z = R.wreck.z - 6.5, y = W.height(x, z);
        const chest = (gold) => {
          const g = new T.Group();
          A.parts('fab_chest').forEach((p, i) => { const m = A.maps('fab_chest', p.mat), mesh = new T.Mesh(A.geo('fab_chest', i), UW.material({ map: m.map, normalMap: m.normalMap, normalFlip: -1, emis: /gold/i.test(mats[p.mat].name) ? gold : 0.02 })); mesh.frustumCulled = false; g.add(mesh); });
          g.scale.setScalar(0.62); R.group.add(g); return g;
        };
        this.chest = chest(0.22); this.chest.position.set(x, y - 0.06, z); this.chest.rotation.set(0.1, 2.2, -0.07);
        this.chestPos = V3(x, y + 0.3, z);
        this.digMesh = chest(0.35); this.digMesh.visible = false;      // the treasure map's chest: see setDig
      }
    },
    resetExtras() {
      const ims = new Set();
      for (const it of this.items) {
        it.alive = true; it.seen = false; if (it.home) { it.pos.copy(it.home); it.run = 0; }
        _m.compose(it.pos, _q.setFromEuler(_e.set(it.tx, it.rot, it.tz)), _s.set(it.s, it.s, it.s)); it.im.setMatrixAt(it.i, _m); ims.add(it.im);
      }
      for (const im of ims) im.instanceMatrix.needsUpdate = true;
      for (const o of this.octos) { o.alive = true; o.mesh.visible = true; o.state = 'sit'; o.jets = 0; o.jet = 0; o.flush = 0; o.pos.copy(o.den); o.vel.set(0, 0, 0); }
      for (const t of this.meets) t.scare = 0;
      this.seen.clear(); this.chestOpen = false; this.pick = null; this.lock = null;
    },
    // the treasure map's chest lies buried here until it is dug up (events.js picks the place)
    setDig(x, z) {
      if (!this.digMesh) return;
      const y = DB.World.height(x, z);
      this.dig = { pos: V3(x, y + 0.2, z), done: false };
      this.digMesh.position.set(x, y - 0.3, z); this.digMesh.rotation.set(0.25, Math.random() * 6.28, -0.15); this.digMesh.visible = true;
    },

    // what the spear would be pulled onto: the target nearest the crosshair, within the line's reach
    findLock(fw) {
      const cam = this.camera.position, lk = this._lk; let best = null, bs = 1e9;
      const test = (pos, vel, radius, name) => {
        const dx = pos.x - cam.x, dy = pos.y - cam.y, dz = pos.z - cam.z, along = dx * fw.x + dy * fw.y + dz * fw.z;
        if (along < 0.6 || along > 9.2) return;
        const lat = Math.sqrt(Math.max(dx * dx + dy * dy + dz * dz - along * along, 0)), tol = Math.max(0.22 + along * 0.06, radius * 1.2), sc = lat / tol + along * 0.03;
        if (lat < tol && sc < bs) { bs = sc; best = lk; lk.pos = pos; lk.vel = vel; lk.dist = along; lk.name = name; }
      };
      if (this.spear.state === 'loaded' && this.blackout === 0) {
        for (const f of this.targets) if (f.alive && f.state !== 'speared') test(f.pos, f.vel, f.radius, f.sp.name);
        for (const o of this.octos) if (o.alive) test(o.pos, o.vel, o.radius, o.sp.name);
        for (const s of this.sharks) if (s.state === 'approach' || s.state === 'charge') test(s.pos, s.vel, 0.4, DB.Species[s.key].name);
        if (!best) for (const sf of this.sfish) if (sf.alive) test(sf.pos, sf.s.v, 0.08, sf.s.sp.name);
      }
      this.lock = best && this.clearShot(best.pos) ? best : null;
    },
    // is the straight line from the eye to p clear of the seabed and the big rocks?
    clearShot(p) {
      const c = this.camera.position, W = DB.World, d = c.distanceTo(p);
      for (let i = 1; i <= 6; i++) { const t = i / 7, x = c.x + (p.x - c.x) * t, z = c.z + (p.z - c.z) * t; if (c.y + (p.y - c.y) * t < W.height(x, z) + 0.05) return false; }
      for (const k of DB.Reef.colliders) if (Math.hypot(k.x - c.x, k.y - c.y, k.z - c.z) < d && segPoint(c, p, k) < k.r * 0.85) return false;
      return true;
    },

    // octopus or a protected animal in the spear's path? true when it took the shot
    spearExtras(tail, tip) {
      const S = this.spear;
      for (const o of this.octos) if (o.alive && segPoint(tail, tip, o.pos) < o.radius * 1.4 + 0.12) {
        o.alive = false; o.state = 'speared'; S.fish = o;
        DB.FX.cloud(o.pos.x, o.pos.y, o.pos.z, 14, 0.012, 0.012, 0.02, 0.6, 6); DB.emit('ink'); DB.emit('spearHit', { kill: true });
        S.state = 'back'; S.t = -0.3; return true;
      }
      for (const t of this.meets) if (segPoint(tail, tip, t.pos) < t.radius + 0.1) {      // protected: the shaft is pulled (off a turtle's shell it would glance anyway)
        t.scare = 6; t.timer = 6; t.goal.copy(t.pos).addScaledVector(S.vel, 0.9); t.goal.y = Math.min(t.pos.y + 2, -2);
        DB.emit('thud'); DB.emit('protected', t.key); S.state = 'back'; S.t = -0.1; return true;
      }
      return false;
    },
    octoJet(o, from) {
      const W = DB.World;
      o.jets++; o.calm = 0; o.state = 'jet'; o.timer = 5;
      DB.FX.cloud(o.pos.x, o.pos.y + 0.15, o.pos.z, 26, 0.012, 0.012, 0.02, 0.75, 7);        // ink
      // away from the diver, to another patch of rock if there is one
      let a = Math.atan2(o.pos.z - from.z, o.pos.x - from.x) + (Math.random() - 0.5) * 1.2, best = null;
      for (let i = 0; i < 8; i++) { const d = 6 + Math.random() * 4, x = o.pos.x + Math.cos(a) * d, z = o.pos.z + Math.sin(a) * d; if (Math.hypot(x, z) < 55) { best = { x, z }; if (W.rockiness(x, z) > 0.5) break; } a += 0.5; }
      if (!best) best = { x: o.den.x, z: o.den.z };
      o.goal.set(best.x, W.height(best.x, best.z) + 0.03 * o.L, best.z);
      DB.emit('ink');
    },
    take(pk) {
      let rec;
      if (pk === 'chest') { this.chestOpen = true; rec = { key: 'treasure', L: 0.7, kg: DB.Species.treasure.wK * 0.343, method: 'hand' }; DB.FX.cloud(this.chestPos.x, this.chestPos.y, this.chestPos.z, 10, 0.75, 0.7, 0.6, 0.3, 2.5); }
      else if (pk === 'dig') {      // hauled out of the sand
        const d = this.dig; d.done = true; this.digMesh.position.y += 0.36; rec = { key: 'treasure', L: 1, kg: DB.Species.treasure.wK, method: 'hand', map: true };
        DB.FX.cloud(d.pos.x, d.pos.y, d.pos.z, 16, 0.75, 0.7, 0.6, 0.45, 3.5); DB.Events.found();
      }
      else if (pk.key === 'octopus') { pk.alive = false; pk.mesh.visible = false; rec = { key: 'octopus', L: pk.L, kg: pk.kg, method: 'hand' }; DB.FX.cloud(pk.pos.x, pk.pos.y + 0.1, pk.pos.z, 8, 0.012, 0.012, 0.02, 0.5, 5); }
      else if (pk.watch) { pk.seen = true; rec = { key: pk.key, L: pk.L, kg: DB.Species[pk.key].wK * pk.L * pk.L * pk.L, method: 'watch' }; }      // looked at, left where it is
      else {
        pk.alive = false; _m.makeScale(0, 0, 0); pk.im.setMatrixAt(pk.i, _m); pk.im.instanceMatrix.needsUpdate = true;
        rec = { key: pk.key, L: pk.L, kg: DB.Species[pk.key].wK * pk.L * pk.L * pk.L, method: 'hand' }; DB.FX.cloud(pk.pos.x, pk.pos.y + 0.05, pk.pos.z, 5, 0.75, 0.7, 0.6, 0.22, 2);
      }
      if (rec.method !== 'watch') this.bag.push(rec);
      this.pick = null; DB.emit('catch', rec);
    },
    updateExtras(dt, inp, fw, pSpeed) {
      const P = this.pos, W = DB.World, cam = this.camera.position;
      // --- octopus: sits camouflaged; jets off in a cloud of ink when crowded, and is spent after two bursts
      for (const o of this.octos) {
        if (!o.alive) continue;
        o.t += dt;
        const u = o.mesh.material.uniforms;
        if (o.state === 'sit') {
          o.calm += dt; if (o.calm > 22) o.jets = 0;
          if (o.jets < 2 && o.pos.distanceToSquared(P) < 2.7 * 2.7) this.octoJet(o, P);
        } else {
          const to = _a.subVectors(o.goal, o.pos), tl = to.length(); o.timer -= dt;
          if (tl < 0.35 || o.timer <= 0) { o.state = 'sit'; o.pos.copy(o.goal); o.vel.set(0, 0, 0); o.calm = 0; }
          else {
            o.vel.lerp(to.multiplyScalar(Math.min(3.4, 0.8 + tl * 1.4) / tl), 1 - Math.exp(-4 * dt)); o.pos.addScaledVector(o.vel, dt);
            const fl = W.height(o.pos.x, o.pos.z) + 0.25; if (o.pos.y < fl) o.pos.y = fl;
            o.head = M.dampAngle(o.head, yawOf(o.vel.x, o.vel.z), 8, dt);
          }
        }
        o.jet = M.damp(o.jet, o.state === 'jet' ? 1 : 0, o.state === 'jet' ? 9 : 2.5, dt);
        u.uOcto.value.set(o.t, o.state === 'sit' ? 0.05 : 0.02, o.jet, 0);
        o.flush = M.damp(o.flush, o.jets >= 2 || o.state === 'jet' ? 1 : 0, 2, dt);      // mottled like the rock while it hides, flushed pale once alarmed
        u.uTint.value.setRGB(1 + o.flush * 0.9, 1 + o.flush * 0.45, 1 + o.flush * 0.35);
        o.mesh.position.copy(o.pos); o.mesh.rotation.set(0, o.head, o.jet * 0.15); o.mesh.scale.setScalar(o.L);
      }
      // --- the ones you only meet: unhurried, protected. Swimming up close logs the sighting.
      for (const t of this.meets) {
        const k = t.k;
        t.timer -= dt; t.scare = Math.max(t.scare - dt, 0);
        const top = k.top || -1.4;
        if (t.timer <= 0 || t.pos.distanceToSquared(t.goal) < (k.glide ? 36 : k.roam ? 0.3 : 2)) {
          if (k.glide) {      // on roughly as it is heading, or back over the reef once it has strayed
            const a = Math.hypot(t.pos.x, t.pos.z) > 40 ? Math.atan2(-t.pos.z, -t.pos.x) + (Math.random() - 0.5) * 1.3 : t.dir + (Math.random() - 0.5) * 2.2, d = 22 + Math.random() * 20;
            t.goal.set(t.pos.x + Math.cos(a) * d, 0, t.pos.z + Math.sin(a) * d);
          } else {
            const a = Math.random() * 6.283, d = k.roam ? Math.random() * k.roam : 8 + Math.random() * 38;
            t.goal.set((k.roam ? t.home.x : 0) + Math.cos(a) * d, 0, (k.roam ? t.home.z : 0) + Math.sin(a) * d);
          }
          t.goal.y = Math.min(W.height(t.goal.x, t.goal.z) + k.alt[0] + Math.random() * (k.alt[1] - k.alt[0]), top - 0.4); t.timer = 14 + Math.random() * 14;
        }
        const to = _a.subVectors(t.goal, t.pos), tl = to.length() || 1, spd = k.v[t.scare > 0 ? 1 : 0];
        if (k.glide) { t.dir = M.dampAngle(t.dir, Math.atan2(to.z, to.x), k.turn, dt); t.vel.set(Math.cos(t.dir) * spd, M.clamp(to.y * 0.25, -0.35, 0.35), Math.sin(t.dir) * spd); }
        else t.vel.lerp(to.multiplyScalar(spd / tl), 1 - Math.exp(-0.8 * dt));
        t.pos.addScaledVector(t.vel, dt);
        const fl = W.height(t.pos.x, t.pos.z) + k.floor; if (t.pos.y < fl) t.pos.y = fl; if (t.pos.y > top) t.pos.y = top;
        for (const c of DB.Reef.colliders) { const dx = t.pos.x - c.x, dy = t.pos.y - c.y, dz = t.pos.z - c.z, d2 = dx * dx + dy * dy + dz * dz, rr = c.r + t.radius; if (d2 < rr * rr && d2 > 1e-6) { const q = rr / Math.sqrt(d2) - 1; t.pos.x += dx * q; t.pos.y += dy * q; t.pos.z += dz * q; } }      // round the boulders, not through them
        const hs = Math.hypot(t.vel.x, t.vel.z);
        if (hs > 0.03) t.head = M.dampAngle(t.head, yawOf(t.vel.x, t.vel.z), k.glide ? 3 : k.turn, dt);
        t.pitch = M.damp(t.pitch, Math.atan2(t.vel.y, Math.max(hs, 0.2)) * 0.7, 2, dt);
        t.mesh.position.copy(t.pos);
        const u = t.mesh.material.uniforms;
        if (t.key === 'turtle') { t.phase += dt * (1.5 + t.vel.length() * 1.6); t.mesh.rotation.set(Math.sin(t.phase * 0.5) * 0.06, t.head, t.pitch); u.uFlap.value.set(t.phase, 0.34, 0, 0); }
        else if (t.key === 'manta') { t.phase += dt * (1.1 + t.vel.length() * 0.9); t.mesh.rotation.set(0, t.head, t.pitch); u.uFlap.value.set(t.phase, 0.3, 0, 0); }
        else { t.phase += dt * (t.L > 3 ? 1.3 : 1.2 + t.vel.length() * 6); t.mesh.rotation.set(0, t.head, t.pitch); u.uSwim.value.set(t.phase, t.key === 'seadragon' ? 0.22 : t.L > 3 ? 0.5 : 0.75, 0, 0); }
        if (t.L > 3) this.bump(t.pos, t.head, t.L, t.L * 0.075);
        if (!this.seen.has(t) && t.pos.distanceToSquared(P) < k.see * k.see) { this.seen.add(t); DB.emit('catch', { key: t.key, L: t.L, kg: t.kg, method: 'watch' }); }
      }
      // --- crabs sidle off when rushed; drift in slowly and they hold still
      for (const it of this.crabs) {
        if (!it.alive) continue;
        const fr = 1.1 * (0.6 + pSpeed * 0.9);
        if (it.run <= 0 && it.pos.distanceToSquared(P) < fr * fr) { it.run = 1 + Math.random(); it.dir = Math.atan2(it.pos.z - P.z, it.pos.x - P.x) + (Math.random() - 0.5) * 1.2; }
        if (it.run <= 0) continue;
        it.run -= dt;
        const x = it.pos.x + Math.cos(it.dir) * 1.6 * dt, z = it.pos.z + Math.sin(it.dir) * 1.6 * dt;
        if (x * x + z * z < 54 * 54) it.pos.set(x, W.height(x, z) + it.lift, z); else it.dir += Math.PI;
        it.rot = -it.dir;      // sideways on: the long axis of the model is the width of the shell
        _m.compose(it.pos, _q.setFromEuler(_e.set(Math.sin(this.t * 30) * 0.08, it.rot, 0)), _s.set(it.s, it.s, it.s)); it.im.setMatrixAt(it.i, _m); it.im.instanceMatrix.needsUpdate = true;
      }
      // --- within arm's reach under the crosshair?
      let pk = null, bd = 2.3;
      const reach = (pos, slack) => { const dx = pos.x - cam.x, dy = pos.y - cam.y, dz = pos.z - cam.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); return d < bd && (dx * fw.x + dy * fw.y + dz * fw.z) / (d || 1) > 0.62 - slack ? d : 0; };
      for (const it of this.items) if (it.alive && !it.seen) { const d = reach(it.pos, 0); if (d) { bd = d; pk = it; } }
      for (const o of this.octos) if (o.alive && o.state === 'sit') { const d = reach(o.pos, 0.1); if (d) { bd = d; pk = o; } }
      if (this.chest && !this.chestOpen) { const d = reach(this.chestPos, 0.15); if (d) { bd = d; pk = 'chest'; } }
      if (this.dig && !this.dig.done) { const d = reach(this.dig.pos, 0.2); if (d) { bd = d; pk = 'dig'; } }
      this.pick = !pk ? null : pk === 'dig' ? { name: '지도의 보물상자', verb: '파내기' }
        : { name: DB.Species[pk === 'chest' ? 'treasure' : pk.key].name, verb: pk === 'chest' ? '열기' : pk.watch ? '관찰' : pk.key === 'octopus' || pk.key === 'crab' ? '잡기' : '채집' };
      if (pk && inp.pressed('KeyE') && this.blackout === 0) this.take(pk);
    },

    // plain-PBR copies of the things above, for the field-guide portraits
    model(key) {
      const A = DB.Assets, std = (o) => new T.MeshStandardMaterial(Object.assign({ roughness: 0.6, metalness: 0 }, o));
      if (key === 'octopus') { const m = new T.Mesh(octopusGeo(), std({ vertexColors: true, side: T.DoubleSide })); m.rotation.y = 2.3; return m; }
      if (key === 'turtle' && A.has('fab_turtle')) { const m = new T.Mesh(A.geo('fab_turtle', 0), std({ vertexColors: true })); m.rotation.y = 0.55; return m; }
      if (key === 'urchin') return new T.Mesh(urchinGeo(), std({ color: 0x3a1c4e, roughness: 0.45 }));
      if (key === 'conch' && A.has('lambis_shell')) return A.object('lambis_shell');
      if (key === 'starfish' && A.has('fab_starfish')) { const o = A.object('fab_starfish'); o.rotation.x = 0.8; return o; }
      if (key === 'treasure' && A.has('fab_chest')) { const o = A.object('fab_chest'); o.rotation.y = 2.3; return o; }
      if (key === 'crab' && A.has('fab_crab')) { const o = A.object('fab_crab'); o.rotation.y = 0.5; return o; }
      if (key === 'nudibranch' && A.has('fab_seaslug')) { const o = A.object('fab_seaslug'); o.rotation.y = -0.6; return o; }
      return null;
    },
    // big bodies are solid: push the diver out of a capsule laid along the animal (whoever owns it calls this every frame)
    bump(pos, head, L, r) {
      const P = this.pos, fx = Math.cos(head), fz = -Math.sin(head), ax = pos.x - fx * L * 0.42, az = pos.z - fz * L * 0.42, bx = fx * L * 0.87, bz = fz * L * 0.87;
      const t = M.sat(((P.x - ax) * bx + (P.z - az) * bz) / (bx * bx + bz * bz)), dx = P.x - (ax + bx * t), dy = P.y - pos.y, dz = P.z - (az + bz * t), d = Math.hypot(dx, dy, dz);
      const rr = r * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(t * 1.2, 1))) + 0.4;      // slimmer toward the tail
      if (d < rr && d > 1e-4) { const k = rr / d - 1; P.x += dx * k; P.y += dy * k; P.z += dz * k; }
    },
    // where the boarding ladder is
    ladder(out) { return out.set(0, 0, 4.7).applyMatrix4(DB.Boat.group.matrixWorld); },

    // ---------------------------------------------------------------- enter / leave
    enter(opts = {}) {
      const B = DB.Boat;
      this.active = true; this.rig.visible = DB.Diver.group.visible = true; this.o2 = 1; this.bag = []; this.blackout = 0; this.hurt = 0; this.t = 0; this.breathT = 1.5; this.marker = null; this.maxDepth = 40 + 4 * DB.Voyage.lvl('tank');
      this.pos.set(-2.7, 0, 2.4).applyMatrix4(B.group.matrixWorld); this.pos.y = -1.4; this.vel.set(0, -1.6, 0);
      this.spear.state = 'loaded'; this.shaft.visible = true; this.flying.visible = false; this.line.mesh.visible = false; this.loaded = true;
      // everyone back to their posts
      for (const f of this.targets) if (!f.escapee) { f.alive = true; f.mesh.visible = true; f.pos.copy(f.home); f.vel.set(0, 0, 0); f.state = 'idle'; f.hp = f.ai.hp; f.bleed = 0; }
      for (const s of this.sfish) s.alive = true;
      this.resetExtras();
      this.sharks.forEach((s, i) => { s.state = 'patrol'; s.hits = 0; s.timer = 65 + i * 70 + Math.random() * 30; });      // time to hunt before the first one turns up
      this.danger = 0;
      this.updateHammers(0); for (const s of this.sharks) if (s.slot) s.pos.copy(s.slot.goal);      // the hammerhead that can turn on you starts in its place in the school
      this.targets = this.targets.filter((f) => { if (f.escapee) { DB.Reef.group.remove(f.mesh); return false; } return true; });
      if (opts.chase) this.spawnEscapee(opts.chase);
      DB.FX.clear(); DB.FX.bubbles(this.pos.x, this.pos.y + 0.6, this.pos.z, 170, 1.6, 0.05, 1.2);
    },
    leave() { this.active = false; this.rig.visible = DB.Diver.group.visible = false; this.flying.visible = false; this.line.mesh.visible = false; DB.UW.torch.uTorch.value.x = 0; this.torch = false; },

    // the fish that just broke the line: tired, trailing the leader, slowly making for open water
    spawnEscapee(e) {
      const ind = { key: e.key, sp: DB.Species[e.key], L: e.L, kg: e.kg }, mesh = this.makeFish(e.key, e.L); DB.Reef.group.add(mesh);
      const dir = _a.set(e.x - this.pos.x, 0, e.z - this.pos.z); if (dir.lengthSq() < 1) dir.set(DB.World.deepDir.x, 0, DB.World.deepDir.z); dir.normalize();
      const x = this.pos.x + dir.x * 19, z = this.pos.z + dir.z * 19, y = Math.max(DB.World.height(x, z) + 3, -9);
      const f = Object.assign(ind, { ai: { shy: 0, cruise: 0.5 + 2.4 * e.S, burst: 0.9 + 3.2 * e.S, hp: 60 + 140 * e.S, hover: 3, roam: 0 }, mesh, home: V3(x, y, z), pos: V3(x, y, z), vel: V3(dir.x, 0, dir.z), goal: V3(), head: 0, pitch: 0, state: 'escapee', timer: 75, hp: 60 + 140 * e.S, phase: 0, alive: true, bleed: 0, escapee: true, dir: V3(dir.x, 0, dir.z), radius: Math.max(ind.sp.prof.reduce((m, p) => Math.max(m, p[1], p[2]), 0) * e.L, 0.1) });
      this.targets.push(f); this.marker = f;
    },

    canBoard() { this.ladder(_a); return this.depth < 4 && Math.hypot(this.pos.x - _a.x, this.pos.z - _a.z) < 7; },

    // ---------------------------------------------------------------- per-frame
    update(dt, inp, look) {
      if (!this.active) return;
      this.t += dt;
      const W = DB.World, O = DB.Ocean, cam = this.camera, P = this.pos, V = this.vel;
      // --- swim
      const fw = (this._fw || (this._fw = V3())).set(0, 0, -1).applyQuaternion(cam.quaternion), rt = (this._rt || (this._rt = V3())).set(1, 0, 0).applyQuaternion(cam.quaternion);
      const ctl = this.blackout > 0 ? 0 : 1;
      const f = (inp.down('KeyW') ? 1 : 0) - (inp.down('KeyS') ? 1 : 0), s = (inp.down('KeyD') ? 1 : 0) - (inp.down('KeyA') ? 1 : 0), u = (inp.down('Space') ? 1 : 0) - (inp.down('KeyC') ? 1 : 0);      // not Ctrl: Ctrl+W would close the tab mid-dive
      this.sprint = inp.down('ShiftLeft') && (f || s || u) && ctl;
      const fins = 1 + 0.1 * DB.Voyage.lvl('spear'), acc = (this.sprint ? 6.2 : 3.4) * fins * ctl;
      V.x += (fw.x * f + rt.x * s) * acc * dt; V.y += (fw.y * f + u * 0.9) * acc * dt; V.z += (fw.z * f + rt.z * s) * acc * dt;
      const drag = Math.exp(-1.7 * dt); V.multiplyScalar(drag);
      const vmax = (this.sprint ? 3.3 : 1.9) * fins, sp = V.length(); if (sp > vmax) V.multiplyScalar(vmax / sp);
      V.y += Math.sin(this.t * 1.55) * 0.02 * dt + (this.blackout > 0 ? 0.5 * dt : 0);
      // current pushes back toward the reef when straying off the site (the reef is centred on the world origin; the boat may lie anywhere over it)
      const far = Math.hypot(P.x, P.z);
      this.warn = '';
      if (far > DB.Reef.radius - 6) { const k = M.sat((far - DB.Reef.radius + 6) / 8); V.x -= (P.x / far) * k * 6 * dt; V.z -= (P.z / far) * k * 6 * dt; this.warn = 'far'; }
      P.addScaledVector(V, dt);
      // collisions: seabed, surface, big rocks, wreck hull
      const floor = W.height(P.x, P.z) + 0.55; if (P.y < floor) { P.y = floor; if (V.y < 0) V.y = 0; }
      const top = O.height(P.x, P.z) - 0.45; if (P.y > top) { P.y = top; if (V.y > 0) V.y = 0; }
      for (const c of DB.Reef.colliders) { const dx = P.x - c.x, dy = P.y - c.y, dz = P.z - c.z, d2 = dx * dx + dy * dy + dz * dz, rr = c.r + 0.35; if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2), k = (rr - d) / d; P.x += dx * k; P.y += dy * k; P.z += dz * k; } }
      this.depth = Math.max(-P.y, 0);
      if (this.depth > this.maxDepth) this.warn = 'deep';
      // --- air
      const use = (0.00165 / (1 + [0, 0.35, 0.7, 1][DB.Voyage.lvl('tank')])) * (1 + this.depth / 10) * (this.sprint ? 2.1 : 1) * (this.hurt > 0 ? 1.6 : 1) * (this.depth > this.maxDepth ? 2.2 : 1);
      this.o2 = Math.max(this.o2 - use * dt, 0); this.hurt = Math.max(this.hurt - dt, 0);
      this.breathT -= dt * (this.sprint ? 1.7 : 1) * (this.o2 < 0.2 ? 1.5 : 1);
      if (this.breathT <= 0 && this.blackout === 0) {
        this.breathT = 4.4; DB.emit('exhale');
        const m = _c.copy(P).addScaledVector(fw, 0.25); DB.FX.bubbles(m.x, m.y - 0.14, m.z, 14, 0.12, 0.035, 0.7);
      }
      if (this.o2 <= 0) { if (this.blackout === 0) DB.emit('blackoutStart'); this.blackout += dt; if (this.blackout > 3.2) { this.blackout = -1; DB.emit('blackout'); return; } }
      // --- look + torch
      if (inp.pressed('KeyL')) { this.torch = !this.torch; DB.emit('torch', this.torch); }
      const tu = DB.UW.torch; tu.uTorch.value.x = M.damp(tu.uTorch.value.x, this.torch ? 2.6 : 0, 12, dt); tu.uTorchPos.value.copy(P).addScaledVector(rt, 0.18).addScaledVector(fw, 0.3); tu.uTorchDir.value.copy(fw);
      // --- gun pose (lags behind the view a little, kicks on fire, dips while reloading)
      this.swayX = M.damp(this.swayX, M.clamp(look.dYaw || 0, -0.5, 0.5), 9, dt); this.swayY = M.damp(this.swayY, M.clamp(look.dPitch || 0, -0.5, 0.5), 9, dt);
      this.kick = M.damp(this.kick, 0, 7, dt);
      const rl = this.spear.state === 'reload' ? Math.sin(Math.PI * M.sat(this.reloadT / 0.9)) : 0, aim = inp.mouse(2) ? 1 : 0;
      this.aimK = M.damp(this.aimK || 0, aim, 10, dt);
      const bob = Math.sin(this.t * 1.55) * 0.006;
      const tp = this.third ? 1 : 0;      // seen from behind, the gun is held in where both arms really reach it
      this.gun.position.set(0.165 - tp * 0.065 - this.aimK * 0.06 + this.swayX * 0.05, -0.175 - tp * 0.05 + this.aimK * 0.045 + bob - rl * 0.1 + this.swayY * 0.04, -0.47 + tp * 0.16 + this.kick * 0.09 - this.aimK * 0.03);
      this.gun.rotation.set(0.075 - this.aimK * 0.02 + this.kick * 0.12 - rl * 0.5 - this.swayY * 0.12, 0.09 - this.aimK * 0.05 + this.swayX * 0.14, rl * 0.25, 'YXZ');
      this.gun.updateMatrix();
      this.eye.updateMatrixWorld(true); DB.Diver.update(dt, this.eye.position, look, V, this.sprint, !!this.third);
      const iv = _m.copy(this.gun.matrix).invert(), wv = (this._wv || (this._wv = new T.Matrix4())).copy(this.gun.matrixWorld).invert();
      this.armR.pose(_s.set(0, -0.075, 0.037), _d.set(0, 0.955, -0.295), _c.copy(this.elR).applyMatrix4(iv), DB.Diver.shoulder(1, _a).applyMatrix4(wv));
      const lz = -0.145 - rl * 0.16;
      // fingers: the index takes up the trigger's slack when aiming and squeezes to fire, and stays off it while loading; the fore hand lets the barrel slide through
      this.trig = M.damp(this.trig, this.aimK * 0.35, 9, dt); const ru = rl ? M.sat(this.reloadT / 0.9) : 0, slide = Math.sin(2 * Math.PI * ru) ** 2 * 0.55;
      for (let i = 0; i < 5; i++) { this.oR[i] = i ? 0.05 + 0.05 * Math.sin(this.t * 0.8 + i) : rl * 0.7; this.oL[i] = slide + 0.07 + 0.06 * Math.sin(this.t * 0.7 + i * 0.9); }
      this.armR.shape('grip', 'pull', this.trig, this.oR); this.armL.shape('grip', 'grip', 0, this.oL);
      this.rubber(dt, ru);
      this.armL.pose(_s.set(0, 0, lz), _d.set(0, 0, 1), _c.copy(this.elL).applyMatrix4(iv), DB.Diver.shoulder(0, _a).applyMatrix4(wv));
      this.gun.updateMatrixWorld(true);
      this.wristComputer(dt);
      // --- spear
      this.findLock(fw);
      this.updateSpear(dt, inp, fw);
      // --- life
      this.updateTargets(dt, sp); this.updateSchools(dt); this.updateHammers(dt); this.updateSharks(dt); this.updateJellies(dt); this.updateExtras(dt, inp, fw, sp);
      this.prompt = this.canBoard() ? 'board' : '';
    },

    // the bands snap forward when the shaft goes, tremble, hang and stir in the water, and are drawn out again by the reload
    rubber(dt, ru) {
      const [tight, slack] = this.bands, on = this.spear.state === 'loaded'; tight.visible = on; slack.visible = !on; this.shaft.position.z = 0.04;
      if (on) { this.slackT = 0; return; }
      const t = (this.slackT += dt), pull = M.smooth(0.42, 0.98, ru), k = Math.max(pull, Math.exp(-t * 26)), free = 1 - pull;
      slack.scale.set(1 - 0.12 * k, 1 - 0.12 * k, 1 + 1.6 * k);
      slack.rotation.set(free * (Math.sin(t * 24) * 0.3 * Math.exp(-t * 4.5) + Math.sin(this.t * 1.3) * 0.05 + this.swayY * 0.3), free * (Math.sin(t * 19) * 0.14 * Math.exp(-t * 4) + Math.sin(this.t * 0.9) * 0.04 + this.swayX * 0.4), 0);
      this.shaft.visible = ru > 0; this.shaft.position.z = 0.04 - (1 - M.smooth(0, 0.42, ru)) * 0.9;      // the shaft slides home first
    },

    // the wrist unit sits on whichever side of the forearm faces the mask, and redraws a few times a second
    wristComputer(dt) {
      const w = this.wrist, fore = this.armL.fore, g = w.g;
      _a.copy(this.camera.position); fore.worldToLocal(_a); const a = Math.atan2(_a.z, _a.x);
      g.position.set(Math.cos(a) * 0.028, 0.046, Math.sin(a) * 0.034); g.scale.setScalar(1.2);
      _b.set(Math.cos(a), 0, Math.sin(a)); _c.set(-Math.sin(a), 0, Math.cos(a)); g.quaternion.setFromRotationMatrix(_m.makeBasis(_c, _b, _d.set(0, 1, 0)));
      w.t -= dt; if (w.t > 0) return; w.t = 0.25;
      const c = w.cv.getContext('2d'), low = this.o2 < 0.22, s = Math.floor(this.t);
      c.fillStyle = low ? '#3a0c08' : '#07222b'; c.fillRect(0, 0, 128, 96); c.fillStyle = low ? '#ff9a84' : '#bff7ef'; c.textAlign = 'left';
      c.font = '700 40px Bahnschrift, Arial'; c.fillText(this.depth.toFixed(1), 8, 40); c.font = '600 14px Bahnschrift, Arial'; c.fillText('m', 100, 40);
      c.font = '600 20px Bahnschrift, Arial'; c.fillText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 8, 64); c.textAlign = 'right'; c.fillText(Math.round(this.o2 * 100) + '%', 120, 64);
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(8, 74, 112, 12); c.fillStyle = low ? '#ff5a45' : '#5bc0be'; c.fillRect(8, 74, 112 * this.o2, 12); w.tex.needsUpdate = true;
    },

    muzzle(out) { return out.set(0, 0.029, -1.02).applyMatrix4(this.gun.matrixWorld); },

    updateSpear(dt, inp, fw) {
      const S = this.spear, W = DB.World;
      if (S.state === 'loaded') {
        if (inp.mouseDown(0) && this.blackout === 0) {
          this.muzzle(S.pos); S.prev.copy(S.pos);
          // aim assist: a target near the crosshair pulls the shot onto where it will be when the shaft arrives (drag included);
          // otherwise converge on what the crosshair is looking at
          const lk = this.lock, aimP = _c;
          if (lk) { const tt = (Math.exp(0.115 * lk.dist) - 1) / (0.115 * 27); aimP.copy(lk.pos).addScaledVector(lk.vel, tt); aimP.y += tt * tt; }
          else aimP.copy(this.camera.position).addScaledVector(fw, 9);
          S.vel.subVectors(aimP, S.pos).normalize().multiplyScalar(27);
          S.state = 'fly'; S.t = 0; S.fish = null; this.loaded = false; this.kick = 1; this.trig = 1;
          this.shaft.visible = false; this.flying.visible = true; this.line.mesh.visible = true;
          DB.FX.bubbles(S.pos.x, S.pos.y, S.pos.z, 12, 0.08, 0.02, 0.4); DB.emit('shoot');
        }
      } else if (S.state === 'fly') {
        S.t += dt; S.prev.copy(S.pos);
        const v = S.vel.length(); S.vel.multiplyScalar(1 / (1 + 0.115 * v * dt)); S.vel.y -= 2.0 * dt;      // quadratic water drag
        S.pos.addScaledVector(S.vel, dt);
        this.muzzle(_c);
        const out = S.pos.distanceTo(_c);
        if (Math.random() < dt * 40) DB.FX.bubbles(S.pos.x, S.pos.y, S.pos.z, 1, 0.03, 0.012, 0.2);
        // hits
        const tipP = S.pos, tailP = S.prev;
        let hit = null;
        for (const f of this.targets) { if (!f.alive || f.state === 'speared') continue; if (Math.abs(f.pos.x - tipP.x) + Math.abs(f.pos.z - tipP.z) > 8) continue; if (this.fishSeg(f, tailP, tipP) < f.radius * 1.35 + 0.09) { hit = f; break; } }
        if (!hit) for (const sf of this.sfish) { if (sf.alive && sf.pos.distanceToSquared(tipP) < 0.09) { hit = sf; break; } }
        let shark = null;
        if (!hit) for (const sh of this.sharks) {
          const hx = Math.cos(sh.head) * sh.L * 0.4, hz = -Math.sin(sh.head) * sh.L * 0.4;
          if (segDist(tailP, tipP, s0.set(sh.pos.x - hx, sh.pos.y, sh.pos.z - hz), s1.set(sh.pos.x + hx, sh.pos.y, sh.pos.z + hz)) < sh.radius * sh.L * 0.3 + 0.12) { shark = sh; break; }
        }
        if (hit) this.onHit(hit, v);
        else if (shark) {
          DB.FX.cloud(S.pos.x, S.pos.y, S.pos.z, 6, 0.5, 0.02, 0.02, 0.35, 4);
          if (shark.big && ++shark.hits < 2) { shark.state = 'approach'; shark.timer = 9; shark.orbit = 10; shark.vel.addScaledVector(S.vel, 0.15); DB.emit('sharkFlinch', shark); }      // the first shaft only makes a great white think again
          else { shark.hits = 0; shark.state = 'retreat'; shark.timer = 45; DB.emit('sharkHit', shark); }
          S.state = 'back'; S.t = 0;
        }
        else if (this.spearExtras(tailP, tipP)) { /* an octopus is on the shaft, or it glanced off a turtle */ }
        else if (DB.Reef.colliders.some((k) => (tipP.x - k.x) * (tipP.x - k.x) + (tipP.y - k.y) * (tipP.y - k.y) + (tipP.z - k.z) * (tipP.z - k.z) < k.r * k.r * 0.72)) { DB.emit('thud'); S.state = 'back'; S.t = -0.2; }      // struck a boulder
        else if (S.pos.y < W.height(S.pos.x, S.pos.z) + 0.03) { S.pos.y = W.height(S.pos.x, S.pos.z) + 0.03; DB.FX.cloud(S.pos.x, S.pos.y + 0.1, S.pos.z, 7, 0.75, 0.7, 0.6, 0.3, 2.5); DB.emit('thud'); S.state = 'back'; S.t = -0.25; }
        else if (out > 9.5 || v < 2.2 || S.t > 1.6) { S.state = 'back'; S.t = -0.1; }
      } else if (S.state === 'back') {      // reel the shaft (and anything on it) back to the muzzle
        S.t += dt;
        if (S.t > 0) {
          this.muzzle(_c); const d = _c.sub(S.pos), len = d.length(), step = (S.fish && S.fish.kg > 15 ? 5 : 10) * dt;
          if (len < step + 0.05) {
            if (S.fish) this.bagFish(S.fish);
            S.state = 'reload'; this.reloadT = 0; this.flying.visible = false; this.line.mesh.visible = false; DB.emit('reload');
          } else { S.pos.addScaledVector(d, step / len); S.vel.copy(d).multiplyScalar(-1); }
          if (S.fish) { const f = S.fish; f.pos.copy(S.pos); if (f.mesh) { f.phase += dt * 24; f.mesh.position.copy(f.pos); f.mesh.material.uniforms.uSwim.value.set(f.phase, 1.5, 0, 0.6); } if (Math.random() < dt * 14) DB.FX.cloud(S.pos.x, S.pos.y, S.pos.z, 1, 0.35, 0.01, 0.01, 0.25, 4); }
        }
      } else if (S.state === 'reload') {
        this.reloadT += dt;
        if (this.reloadT > 0.9) { S.state = 'loaded'; this.loaded = true; this.shaft.visible = true; }
      }
      if (this.flying.visible) {
        const dir = _a.copy(S.vel); if (dir.lengthSq() < 1e-6) dir.copy(fw); dir.normalize();
        this.flying.quaternion.setFromUnitVectors(_b.set(0, 0, -1), dir);        // S.pos tracks the tip; the mesh origin sits 1.31 m behind it
        this.flying.position.copy(S.pos); this.flying.translateZ(1.31);
        // line: muzzle → shaft tail
        this.muzzle(_c); const tail = _d.copy(S.pos).addScaledVector(dir, -1.28), n = 12;
        for (let i = 0; i < n; i++) { const t = i / (n - 1), sag = Math.sin(t * Math.PI) * 0.15 * (S.state === 'back' ? 0.3 : 1); this.line.set(i, M.lerp(_c.x, tail.x, t), M.lerp(_c.y, tail.y, t) - sag, M.lerp(_c.z, tail.z, t)); }
        this.line.commit(n);
      }
    },
    fishSeg(f, p0, p1) {
      const hx = Math.cos(f.head) * Math.cos(f.pitch), hz = -Math.sin(f.head) * Math.cos(f.pitch), hy = Math.sin(f.pitch);
      return segDist(p0, p1, f0.set(f.pos.x - hx * f.L * 0.36, f.pos.y - hy * f.L * 0.36, f.pos.z - hz * f.L * 0.36), f1.set(f.pos.x + hx * f.L * 0.4, f.pos.y + hy * f.L * 0.4, f.pos.z + hz * f.L * 0.4));
    },
    onHit(f, speed) {
      const S = this.spear, dmg = (55 + speed * 5) * (1 + [0, 0.35, 0.7, 1][DB.Voyage.lvl('spear')]);
      DB.FX.cloud(S.pos.x, S.pos.y, S.pos.z, 9, 0.45, 0.015, 0.015, 0.3, 6);
      if (f.s) {       // school fish: always a clean kill
        f.alive = false; S.fish = { key: f.s.key, sp: f.s.sp, L: f.L, kg: f.s.sp.wK * f.L * f.L * f.L, pos: V3().copy(S.pos), school: f };
        f.s.scare = 2.5; DB.emit('spearHit', { kill: true });
      } else {
        f.hp -= dmg; f.bleed = 8;
        if (f.hp <= 0) { f.state = 'speared'; S.fish = f; DB.emit('spearHit', { kill: true }); }
        else { f.state = 'flee'; f.timer = 4; f.vel.copy(S.vel).setLength(f.ai.burst); DB.emit('spearHit', { kill: false, key: f.key }); }
      }
      // blood draws sharks
      for (const sh of this.sharks) if (sh.state === 'patrol' && (!sh.slot || sh.pos.distanceToSquared(this.pos) < 1600) && Math.random() < (sh.big ? 0.18 : 0.55)) { sh.state = 'approach'; sh.timer = 26 + Math.random() * 12; sh.orbit = 10; DB.emit('sharkNear', sh); }
      S.state = 'back'; S.t = -0.3;
    },
    bagFish(f) {
      const rec = { key: f.key, L: f.L, kg: f.kg, method: f.escapee ? 'chase' : 'spear' };
      this.bag.push(rec);
      if (f.mesh) { f.alive = false; f.mesh.visible = false; if (f.escapee) this.marker = null; }
      else if (f.school) { /* instance already hidden */ }
      DB.emit('catch', rec);
    },

    updateTargets(dt, pSpeed) {
      const P = this.pos, W = DB.World;
      for (const f of this.targets) {
        if (!f.alive || f.state === 'speared') continue;
        const ai = f.ai, dx = f.pos.x - P.x, dy = f.pos.y - P.y, dz = f.pos.z - P.z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
        const fleeR = ai.shy * (0.6 + pSpeed * 0.45);      // creep up and they let you close; charge in and they are gone
        f.timer -= dt; let speed = ai.cruise;
        if (f.state === 'escapee') {
          speed = dist < 7 ? ai.burst : ai.cruise;
          f.dir.applyAxisAngle(YAX, Math.sin(this.t * 0.3) * 0.25 * dt);
          f.goal.copy(f.pos).addScaledVector(f.dir, 6); f.goal.y = Math.max(W.height(f.goal.x, f.goal.z) + 3, -11);
          if (f.timer <= 0 || Math.hypot(f.pos.x, f.pos.z) > DB.Reef.radius + 12) { f.alive = false; f.mesh.visible = false; this.marker = null; DB.emit('escaped'); continue; }
        } else if (f.state === 'flee') {
          speed = ai.burst * M.sat(f.timer / 2 + 0.3);
          if (f.timer <= 0) { f.state = 'idle'; f.timer = 0; }
        } else {
          if (dist < fleeR) {       // bolt away, biased toward home cover
            f.state = 'flee'; f.timer = 2 + Math.random() * 2;
            f.goal.set(f.pos.x + (dx / dist) * 14 + (Math.random() - 0.5) * 10, 0, f.pos.z + (dz / dist) * 14 + (Math.random() - 0.5) * 10);
            f.goal.y = Math.min(W.height(f.goal.x, f.goal.z) + ai.hover + 0.4, -1.5);
          } else if (dist < fleeR * 1.9) { f.state = 'alert'; speed = ai.cruise * 0.35; }
          else if (f.state === 'alert') f.state = 'idle';
          if (f.state !== 'flee' && (f.timer <= 0 || f.pos.distanceToSquared(f.goal) < 0.5)) {
            const a = Math.random() * 6.283, d = Math.random() * ai.roam;
            f.goal.set(f.home.x + Math.cos(a) * d, 0, f.home.z + Math.sin(a) * d); f.goal.y = Math.min(W.height(f.goal.x, f.goal.z) + ai.hover + f.L * 0.3 + Math.random() * ai.hover, -1.5);
            f.timer = 3 + Math.random() * 6;
          }
        }
        // steer
        const to = _a.subVectors(f.goal, f.pos), tl = to.length() || 1; to.multiplyScalar(speed / tl);
        f.vel.lerp(to, 1 - Math.exp(-(f.state === 'flee' ? 5 : 1.6) * dt));
        f.pos.addScaledVector(f.vel, dt);
        const fl = W.height(f.pos.x, f.pos.z) + f.L * 0.22 + 0.3; if (f.pos.y < fl) { f.pos.y = fl; f.vel.y = Math.max(f.vel.y, 0.2); } if (f.pos.y > -1.2) f.pos.y = -1.2;
        const hs = Math.hypot(f.vel.x, f.vel.z);
        if (hs > 0.03) f.head = M.dampAngle(f.head, yawOf(f.vel.x, f.vel.z), 5, dt);
        f.pitch = M.damp(f.pitch, Math.atan2(f.vel.y, Math.max(hs, 0.2)) * 0.8, 4, dt);
        f.phase += dt * (3 + f.vel.length() * 5.5) / Math.max(Math.sqrt(f.L), 0.5);
        if (f.bleed > 0) { f.bleed -= dt; if (Math.random() < dt * 8) DB.FX.cloud(f.pos.x, f.pos.y, f.pos.z, 1, 0.4, 0.012, 0.012, 0.22, 5); }
        f.mesh.position.copy(f.pos); f.mesh.rotation.set(0, f.head, f.pitch);
        f.mesh.material.uniforms.uSwim.value.set(f.phase, 0.55 + Math.min(f.vel.length() * 0.25, 0.9), 0, 0);
      }
    },

    updateSchools(dt) {
      const P = this.pos, W = DB.World;
      for (const s of this.schools) {
        s.timer -= dt; s.scare = Math.max(s.scare - dt, 0);
        const d = s.c.distanceTo(P);
        if (d < 6.5 && s.scare <= 0) { s.scare = 1.8; s.goal.copy(s.c).addScaledVector(_a.subVectors(s.c, P).setY(0).normalize(), 22); s.goal.y = s.c.y; s.timer = 4; }
        if (s.timer <= 0) { const a = Math.random() * 6.283, r = 10 + Math.random() * 38; s.goal.set(Math.cos(a) * r - 4, 0, Math.sin(a) * r + 2); s.goal.y = s.top ? -2 - Math.random() * 2 : Math.min(W.height(s.goal.x, s.goal.z) + 3 + Math.random() * 5, -2.5); s.timer = 9 + Math.random() * 10; }
        const to = _a.subVectors(s.goal, s.c), tl = to.length() || 1, spd = s.scare > 0 ? 5.5 : 1.3;
        s.v.lerp(to.multiplyScalar(spd / tl), 1 - Math.exp(-1.2 * dt)); s.c.addScaledVector(s.v, dt);
        const fl = W.height(s.c.x, s.c.z) + 2.5; if (s.c.y < fl) s.c.y = fl; if (s.c.y > -2) s.c.y = -2;
      }
      const t = this.t;
      for (const f of this.sfish) {
        const s = f.s, im = s.im, R = s.r * (1 + s.scare * 0.5);
        if (!f.alive) { _m.makeScale(0, 0, 0); im.setMatrixAt(f.i, _m); continue; }
        const a = t * f.w + f.p, ca = Math.cos(a * 0.4), sa = Math.sin(a * 0.4);
        f.pos.set(s.c.x + (f.o.x * ca - f.o.z * sa) * R + Math.sin(a * 1.7) * 0.25, s.c.y + f.o.y * R + Math.sin(a * 1.3 + f.p) * 0.2, s.c.z + (f.o.x * sa + f.o.z * ca) * R + Math.cos(a * 1.5) * 0.25);
        const hv = Math.hypot(s.v.x, s.v.z) || 1;
        _e.set(0, yawOf(s.v.x, s.v.z) + Math.sin(a) * 0.25, Math.atan2(s.v.y, hv) + Math.sin(a * 1.3) * 0.1);
        _m.compose(f.pos, _q.setFromEuler(_e), _s.set(f.L, f.L, f.L)); im.setMatrixAt(f.i, _m);
      }
      for (const im of this.schoolMeshes) im.instanceMatrix.needsUpdate = true;
    },

    // the school round the wreck: each keeps its place on a slow circle (the first one's place is only where it returns to — see updateSharks)
    updateHammers(dt) {
      const hs = this.hammers; if (!hs) return;
      const P = this.pos, W = DB.World; hs.ang += dt * 0.05; let near = 1e9;
      hs.list.forEach((m, i) => {
        const a = hs.ang + m.a, x = hs.cx + Math.cos(a) * m.r, z = hs.cz + Math.sin(a) * m.r;
        m.goal.set(x, Math.min(W.height(x, z) + m.up + Math.sin(this.t * 0.2 + i) * 0.7, -3), z);
        if (i > 0) {
          m.pos.copy(m.goal); m.phase += dt * 3.3;
          m.mesh.position.copy(m.pos); m.mesh.rotation.set(0, yawOf(-Math.sin(a), Math.cos(a)), 0); m.mesh.material.uniforms.uSwim.value.set(m.phase, 0.7, 0, 0);
        }
        near = Math.min(near, m.pos.distanceToSquared(P));
      });
      if (dt > 0 && !this.seen.has(hs) && near < 121) { this.seen.add(hs); const L = hs.list[1].L; DB.emit('catch', { key: 'hammerhead', L, kg: DB.Species.hammerhead.wK * L * L * L, method: 'watch' }); }
    },

    updateSharks(dt) {
      const P = this.pos, W = DB.World; let nearest = 99, danger = 0;
      for (const s of this.sharks) {
        s.timer -= dt; let speed = 1.5; const goal = _a;
        const dist = s.pos.distanceTo(P);
        if (s.state === 'patrol' && s.slot) {      // with the school; five seconds of company is all it tolerates
          goal.copy(s.slot.goal); if (dist > 13) s.timer = 5;
          if (s.timer <= 0) { s.state = 'approach'; s.timer = 16 + Math.random() * 8; s.orbit = 9; DB.emit('sharkNear', s); }
        } else if (s.state === 'patrol') {
          s.ang += dt * 0.022; goal.set(Math.cos(s.ang) * 62 - 16, -13 - 5 * Math.sin(s.ang * 3), Math.sin(s.ang) * 62 + 12);
          if (s.timer <= 0) { s.state = 'approach'; s.timer = 22 + Math.random() * 14; s.orbit = 11; DB.emit('sharkNear', s); }
        } else if (s.state === 'approach') {     // circle in, tightening
          s.ang += dt * (2.0 / Math.max(s.orbit, 4)); s.orbit = Math.max(s.orbit - dt * 0.22, 5.2); speed = 2.3;
          goal.set(P.x + Math.cos(s.ang) * s.orbit, P.y + Math.sin(s.ang * 0.7) * 1.2, P.z + Math.sin(s.ang) * s.orbit);
          if (s.timer <= 0) { s.state = 'charge'; s.timer = 4; DB.emit('sharkCharge'); }
        } else if (s.state === 'charge') {
          speed = 6.8; goal.copy(P);
          if (dist < 1.25) {
            s.state = 'retreat'; s.timer = 35; s.hits = 0; this.o2 = Math.max(this.o2 - (s.big ? 0.32 : 0.2), 0.02); this.hurt = 6;
            this.vel.addScaledVector(_b.subVectors(P, s.pos).normalize(), 4);
            const stolen = this.bag.pop(); DB.FX.cloud(P.x, P.y, P.z, 8, 0.5, 0.02, 0.02, 0.3, 4); DB.FX.bubbles(P.x, P.y, P.z, 40, 0.5, 0.04, 1);
            DB.emit('sharkBite', { stolen: stolen || null, L: s.L, key: s.key });
          } else if (s.timer <= 0) { s.state = 'approach'; s.timer = 10; s.orbit = 8; }
        } else {      // retreat
          speed = 4.5; goal.copy(s.pos).addScaledVector(_b.subVectors(s.pos, P).setY(0).normalize(), 20); goal.y = -16;
          if (s.timer <= 0) { s.state = 'patrol'; s.timer = 70 + Math.random() * 50; }
        }
        const to = _c.subVectors(goal, s.pos), tl = to.length() || 1; to.multiplyScalar(speed / tl);
        s.vel.lerp(to, 1 - Math.exp(-(s.state === 'charge' ? 3 : 1.1) * dt)); s.pos.addScaledVector(s.vel, dt);
        const fl = W.height(s.pos.x, s.pos.z) + 1.2; if (s.pos.y < fl) s.pos.y = fl; if (s.pos.y > -1.6) s.pos.y = -1.6;
        const hs = Math.hypot(s.vel.x, s.vel.z);
        if (hs > 0.05) s.head = M.dampAngle(s.head, yawOf(s.vel.x, s.vel.z), 3.5, dt);
        s.pitch = M.damp(s.pitch, Math.atan2(s.vel.y, Math.max(hs, 0.3)) * 0.7, 3, dt);
        s.phase += dt * (2.2 + s.vel.length() * 1.5);
        s.mesh.position.copy(s.pos); s.mesh.rotation.set(0, s.head, s.pitch); s.mesh.material.uniforms.uSwim.value.set(s.phase, 0.8, 0, 0);
        if (s.state !== 'patrol' && s.state !== 'retreat') nearest = Math.min(nearest, dist);
        if (s.state === 'approach' || s.state === 'charge') this.sharkDir = Math.atan2(s.pos.x - P.x, s.pos.z - P.z);
        // how red the edges of the mask go: rises as a circling shark closes in, pinned while one charges
        danger = Math.max(danger, s.state === 'charge' ? 1 : s.state === 'approach' ? 0.75 * M.sat(1 - (dist - 5) / 20) : 0);
      }
      this.sharkNear = nearest < 99 ? nearest : 0; this.danger = danger;
    },

    updateJellies(dt) {
      const P = this.pos, im = this.jelly;
      this.jellies.forEach((j, i) => {
        j.pos.x += Math.sin(this.t * 0.11 + j.ph) * 0.06 * dt; j.pos.z += Math.cos(this.t * 0.09 + j.ph) * 0.06 * dt; j.pos.y += Math.sin(this.t * 0.2 + j.ph) * 0.05 * dt;
        j.cd -= dt;
        const d2 = j.pos.distanceToSquared(_a.copy(P).setY(P.y + 0.3));
        if (d2 < 6.3) this.danger = Math.max(this.danger, 0.45 * M.sat(1.25 - Math.sqrt(d2) / 2));      // drifting into a jellyfish
        if (j.cd <= 0 && d2 < 0.6 * 0.6 * j.s * j.s + 0.2) { j.cd = 3; this.o2 = Math.max(this.o2 - 0.06, 0.02); this.hurt = 3; DB.emit('sting'); }
        _m.compose(j.pos, _q.setFromEuler(_e.set(Math.sin(this.t * 0.3 + j.ph) * 0.15, 0, Math.cos(this.t * 0.27 + j.ph) * 0.15)), _s.set(j.s, j.s, j.s)); im.setMatrixAt(i, _m);
      });
      im.instanceMatrix.needsUpdate = true;
    },
  });
})();
