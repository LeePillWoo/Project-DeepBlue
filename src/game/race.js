// Project Deep Blue — the delivery race. Drive through a start gate with fish in the hold and the clock (and a rival) sets off.
// Gates are pairs of marks; clean gates and jumps off a wave charge the boost (Shift). The course ends beside the reef, where the
// buyer's boat lies and where the salvage dive begins.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M, G = DB.G;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const END = [22, 50];
  // par: seconds for gold / silver / bronze
  const COURSES = [
    { name: '리프 한 바퀴', par: [42, 49, 62], pts: [[70, -10], [78, -90], [20, -150], [-60, -140], [-110, -70], [-105, 10], [-62, 42], [-20, 75], END] },
    { name: '해적섬 돌기', par: [59, 68, 86], pts: [[40, 95], [-10, 125], [-40, 185], [-60, 240], [-105, 278], [-175, 272], [-233, 230], [-252, 165], [-218, 104], [-148, 72], [-82, 36], [-30, 38], END] },
    { name: '블루워터', par: [78, 90, 112], pts: [[-50, -55], [-120, -75], [-200, -80], [-270, -30], [-320, 50], [-310, 140], [-275, 225], [-240, 290], [-150, 300], [-60, 280], [5, 215], [25, 130], END] },
  ];
  const HALF = 9, MISS = 3;      // half the width of a gate (m), seconds for missing one
  for (const c of COURSES) {      // gate frames: position, unit direction of travel
    c.gates = c.pts.map((p, i) => { const a = c.pts[Math.max(i - 1, 0)], b = c.pts[Math.min(i + 1, c.pts.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { x: p[0], z: p[1], dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l }; });
    // the rival's line, by distance, slower where it bends
    const cv = new T.CatmullRomCurve3(c.pts.map((p) => V3(p[0], 0, p[1])), false, 'centripetal'), N = 240, P = cv.getSpacedPoints(N), t = [0];
    for (let i = 1; i <= N; i++) { const a = P[Math.max(i - 2, 0)], b = P[i], d = P[Math.min(i + 2, N)], turn = Math.abs(M.wrapPi(Math.atan2(d.x - b.x, d.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z))); t.push(t[i - 1] + 1 + turn * 2.2); }
    c.line = P; c.when = t.map((x) => x / t[N]); c.len = cv.getLength();
  }

  const Race = (DB.Race = {
    COURSES, HALF, on: false, c: 0, gate: 0, t: 0, pen: 0, spoil: 0, boost: 1, boosting: false, clean: 0, rivalT: 0, rivalK: 0, marks: [], pin: null, _pv: null, _air: false, wrong: 0,

    init(scene) {
      const n = 32, dark = 0x1b2026;
      // a racing mark: inflated drum with a cone on it, a mast and a pennant
      const parts = [G.tint(G.xf(G.cyl(0.62, 0.7, 1.0, 18), [0, 0.35, 0]), 0xffffff), G.tint(G.xf(G.cyl(0.16, 0.62, 1.5, 18), [0, 1.6, 0]), 0xffffff), G.tint(G.xf(G.cyl(0.72, 0.72, 0.12, 18), [0, -0.12, 0]), dark), G.tint(G.xf(G.cyl(0.635, 0.665, 0.2, 18), [0, 0.42, 0]), dark), G.tint(G.xf(G.cyl(0.03, 0.03, 1.5, 6), [0, 3.0, 0]), dark), G.tint(G.xf(G.box(0.72, 0.42, 0.02), [0.38, 3.5, 0]), 0xffffff)];
      this.group = new T.Group(); DB.Sea.group.add(this.group); void scene;
      this.im = new T.InstancedMesh(G.merge(parts), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), n); this.im.frustumCulled = false; this.im.count = 0; this.group.add(this.im);
      for (let i = 0; i < n; i++) this.im.setColorAt(i, new T.Color(1, 1, 1));
      // light strung across the gate to make for (additive, leaves the alpha channel to the ocean pass)
      const tex = DB.canvasTex(8, 64, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(120,255,240,0)'); g.addColorStop(0.55, 'rgba(120,255,240,0.32)'); g.addColorStop(1, 'rgba(160,255,245,0.85)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }, { repeat: false });
      this.veil = new T.Mesh(new T.PlaneGeometry(1, 3.4).translate(0, 1.5, 0), new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide, transparent: true, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, depthWrite: false, toneMapped: false, fog: false }));
      this.veil.visible = false; this.group.add(this.veil);
      this.rival = DB.Sea.addBoat({ id: 'rival', label: '라이벌', model: this.racer(), fix: 0, wl: 0, scale: 1.08, x: 0, z: 0, h: 0, L: 9.8, W: 2.6, w0: 2.8, r: 2.6, swing: 0 });
      DB.Sea.addCrew(this.rival, -0.39, 1.13, Math.PI);
      this._m = new T.Matrix4(); this._q = new T.Quaternion(); this._e = new T.Euler(); this._s = V3(1, 1, 1); this._p = V3(); this._c = new T.Color();
      this.reset();
    },
    // the rival's boat: red and white, number 7, twin outboards. Paint and gauges are drawn here; the shape comes from tools/blender/racer.py
    racer() {
      const A = DB.Assets, g = new T.Group(), ph = (o) => new T.MeshPhysicalMaterial(Object.assign({ clearcoat: 0.7, clearcoatRoughness: 0.12, roughness: 0.3, side: T.DoubleSide }, o)), st = (o) => new T.MeshStandardMaterial(o);
      const mats = {
        red: ph({ color: 0xb3140f }), white: ph({ color: 0xeeeeea }), dark: ph({ color: 0x14171b, roughness: 0.42, clearcoat: 0.2 }), steel: st({ color: 0xd4d9dc, metalness: 1, roughness: 0.24 }),
        vinyl: st({ color: 0xd9d4c6, roughness: 0.6 }), mat: st({ color: 0x2c3137, roughness: 0.95 }), lamp: st({ color: 0xfff4d6, emissive: 0xfff0c8, emissiveIntensity: 0.4, roughness: 0.3 }), gauge: st({ color: 0xe9ece6, emissive: 0x99a49a, emissiveIntensity: 0.25, roughness: 0.4 }),
        // the ocean pass keeps its own numbers in the alpha channel, so glass must not write there
        glass: ph({ color: 0x24343c, roughness: 0.06, transparent: true, opacity: 0.42, depthWrite: false, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }),
      };
      // number plates: UVs are (-z, y) in metres on both sides, so the port one is drawn the other way round
      const plate = (flip) => { const t = DB.canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#f4f4ee'; c.fillRect(0, 0, w, h); if (flip) { c.translate(w, 0); c.scale(-1, 1); } c.fillStyle = '#14171b'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `italic 900 ${h * 0.92}px Arial, sans-serif`; c.fillText('7', w / 2, h * 0.53); }, { repeat: false }); return t; };
      mats.plateS = ph({ map: plate(false) }); mats.plateP = ph({ map: plate(true) });
      const ao = A.maps('rig_racer').orm; ao.channel = 1;
      A.parts('rig_racer').forEach((p, i) => {
        const geo = A.geo('rig_racer', i), m = mats[p.name]; m.aoMap = ao;
        if (/^plate/.test(p.name)) { const q = geo.attributes.position, uv = new Float32Array(q.count * 2); geo.computeBoundingBox(); const b = geo.boundingBox; for (let k = 0; k < q.count; k++) uv.set([(b.max.z - q.getZ(k)) / (b.max.z - b.min.z), (q.getY(k) - b.min.y) / (b.max.y - b.min.y)], k * 2); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); }
        const o = new T.Mesh(geo, m); o.name = p.name; g.add(o);
      });
      return g;
    },
    // the rival runs at a pace between gold and silver; once beaten he goes a little quicker than your best
    pace(c) { const p = COURSES[c].par, b = DB.Voyage.d ? DB.Voyage.d.races[c].best : 0, base = p[0] * 0.55 + p[1] * 0.45; return b && b < base ? Math.max(b * 0.985, p[0] * 0.86) : base; },
    reset() {
      this.on = false; this.pin = null; this.boosting = false; this.boost = 1; this._pv = null; this.wrong = 0;
      this.c = DB.Voyage.course(); const g = COURSES[this.c].gates[0];
      if (this.rival) { const b = this.rival; b.x = g.x + g.dz * 15 - g.dx * 5; b.z = g.z - g.dx * 15 - g.dz * 5; b.h0 = b.h = Math.atan2(-g.dx, -g.dz); }
    },
    start(c) {
      this.on = true; this.c = c; this.gate = 1; this.t = 0; this.pen = 0; this.spoil = 0; this.clean = 0; this.boost = 1; this._pv = null; this.rivalT = this.pace(c); this.rivalK = 0; this.away = 0;
      DB.Voyage.hud(); DB.emit('race', { phase: 'start', c });
    },
    abort(why) { if (!this.on) return; this.reset(); DB.Voyage.hud(); DB.emit('race', { phase: 'abort', why }); },
    grade(t, c) { const p = COURSES[c].par; return t <= p[0] ? 0 : t <= p[1] ? 1 : t <= p[2] ? 2 : 3; },
    finish() {
      const V = DB.Voyage, c = this.c, time = this.t + this.pen, grade = this.grade(time, c), rec = V.d.races[c], won = time < this.rivalT, best = !rec.best || time < rec.best;
      const out = V.deliver(grade, c, this.spoil); rec.runs++; rec.grade = Math.min(rec.grade, grade); if (best) rec.best = +time.toFixed(2); V.save();
      const gates = COURSES[c].gates.length - 1, clean = this.clean;
      this.reset(); V.hud(); DB.emit('race', Object.assign(out, { phase: 'finish', c, time, won, best, clean, gates }));
    },
    // which side of the gate's line is (x, z) on, and how far along it
    side(g, x, z) { const rx = x - g.x, rz = z - g.z; return { a: rx * g.dx + rz * g.dz, l: Math.abs(rx * g.dz - rz * g.dx) }; },

    // ctx: { drive, playing, under, boostKey }. Called every frame, before the boat moves
    update(dt, ctx) {
      const B = DB.Boat, V = DB.Voyage, g = B.group.position, C = COURSES[this.c], marks = this.marks; marks.length = 0; this.pin = null; this.boosting = false;
      this.group.visible = !ctx.under;
      if (!V.d) return;
      const show = ctx.drive || this.on;
      if (this.on) {
        this.t += dt;
        if (!ctx.drive && B.mode === 'anchor') { this.abort('anchor'); return; }
        const G0 = C.gates[this.gate], s = this.side(G0, g.x, g.z), pv = this._pv;
        if (pv !== null && pv < 0 && s.a >= 0 && s.l < 60) {
          const ok = s.l < HALF, last = this.gate === C.gates.length - 1;
          if (ok) { this.clean++; this.boost = Math.min(this.boost + (s.l < 3.5 ? 0.45 : 0.28), 1); } else this.pen += MISS;
          this.gate++; this._pv = null;
          if (last) { this.finish(); return; }
          DB.emit('race', { phase: 'gate', ok, n: this.gate - 1, of: C.gates.length - 1, center: s.l < 3.5, gap: this.when(this.gate - 1) - this.t });
        } else this._pv = s.a;
        const d = Math.hypot(G0.x - g.x, G0.z - g.z); this.away = d > 230 ? this.away + dt : 0; if (this.away > 6) { this.abort('away'); return; }
        const G1 = C.gates[this.gate], last = this.gate === C.gates.length - 1;
        this.pin = { pos: this._p.set(G1.x, 2.5, G1.z), text: `${last ? '결승' : `게이트 ${this.gate}/${C.gates.length - 1}`}  ${d.toFixed(0)} m` };
        marks.push({ x: G1.x, z: G1.z, col: '#7ff5ec', label: last ? '결승' : String(this.gate) });
        // the rival
        this.rivalK = Math.min(this.t / this.rivalT, 1);
      } else if (ctx.drive) {
        // every open course has its own start gate; the newest one is pointed out
        for (let c = 0; c <= V.course(); c++) {
          const g0 = COURSES[c].gates[0], s = this.side(g0, g.x, g.z), key = 's' + c, pv = this[key];
          marks.push({ x: g0.x, z: g0.z, col: '#7ff5ec', label: `출발 ${c + 1}` });
          if (pv !== undefined && s.l < HALF && Math.abs(s.a) < 6) {
            if (pv < 0 && s.a >= 0 && B.u > 1) { this[key] = undefined; this.start(c); break; }
            if (pv > 0 && s.a <= 0) DB.emit('race', { phase: 'wrongway' });
          }
          this[key] = s.a;
        }
        if (!this.on && V.step() === 2) { const g0 = COURSES[V.course()].gates[0]; this.pin = { pos: this._p.set(g0.x, 2.5, g0.z), text: `배송 출발  ${Math.hypot(g0.x - g.x, g0.z - g.z).toFixed(0)} m` }; }
      } else this.s0 = this.s1 = this.s2 = undefined;
      // boost: Shift. A jump off a wave puts some back
      if (B.air > 0.3 && !this._air) { this._air = true; if (ctx.drive) { this.boost = Math.min(this.boost + 0.12, 1); if (this.on) DB.emit('race', { phase: 'jump' }); } } else if (B.air === 0) this._air = false;
      if (ctx.drive && ctx.boostKey && this.boost > 0.02 && B.throttle > 0.3) { this.boosting = true; this.boost = Math.max(this.boost - dt / (2.4 + V.lvl('engine') * 0.4), 0); }
      else if (!this.on) this.boost = Math.min(this.boost + dt * 0.08, 1);
      this.draw(dt, show);
    },
    // when the rival reaches gate n (seconds)
    when(n) { const c = COURSES[this.c], g = c.gates[n]; let bi = 0, bd = 1e9; c.line.forEach((p, i) => { const d = Math.hypot(p.x - g.x, p.z - g.z); if (d < bd) { bd = d; bi = i; } }); return c.when[bi] * this.rivalT; },
    draw(dt, show) {
      const O = DB.Ocean, im = this.im, open = DB.Voyage.course(); let n = 0;
      const put = (g, side, col) => {
        const x = g.x + g.dz * side * HALF, z = g.z - g.dx * side * HALF; if (n >= 32) return;
        const h = O.height(x, z, 3), hx = O.height(x + 1.2, z, 3), hz = O.height(x, z + 1.2, 3);
        this._q.setFromEuler(this._e.set((hz - h) * 0.6, Math.atan2(g.dx, g.dz), -(hx - h) * 0.6)); im.setMatrixAt(n, this._m.compose(this._p2 ? this._p2.set(x, h, z) : (this._p2 = V3(x, h, z)), this._q, this._s)); im.setColorAt(n++, this._c.set(col));
      };
      this.veil.visible = false;
      if (show) {
        const veil = (g) => { this.veil.visible = true; this.veil.position.set(g.x, O.height(g.x, g.z, 3), g.z); this.veil.rotation.y = Math.atan2(g.dx, g.dz); this.veil.scale.x = HALF * 2 - 1.2; };
        if (this.on) {
          const L = COURSES[this.c].gates;
          for (let i = this.gate; i < L.length; i++) { const col = i === this.gate ? 0x35d6cc : i === L.length - 1 ? 0xf2f2f2 : 0xff7a1f; put(L[i], -1, col); put(L[i], 1, col); }
          veil(L[this.gate]);
        } else {
          for (let c = 0; c <= open; c++) { const g = COURSES[c].gates[0], col = c === open ? 0x35d6cc : 0xff7a1f; put(g, -1, col); put(g, 1, col); }
          veil(COURSES[open].gates[0]);
        }
      }
      im.count = n; im.visible = n > 0; if (n) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
      const b = this.rival; if (!b) return;
      if (this.on) {
        const c = COURSES[this.c], w = c.when, k = this.rivalK; let i = 1; while (i < w.length - 1 && w[i] < k) i++;
        const f = M.sat((k - w[i - 1]) / Math.max(w[i] - w[i - 1], 1e-6)), p = c.line[i - 1], q = c.line[i], off = 4.5 * (1 - M.smooth(0.9, 1, k)), l = Math.hypot(q.x - p.x, q.z - p.z) || 1;
        // he holds a line a little to one side of yours, and moves over if you are on it
        const nx = (q.z - p.z) / l, nz = -(q.x - p.x) / l, B = DB.Boat.group.position, tx = p.x + (q.x - p.x) * f, tz = p.z + (q.z - p.z) * f, near = Math.hypot(tx - B.x, tz - B.z) < 11 ? Math.sign((tx - B.x) * nx + (tz - B.z) * nz) || 1 : 0;
        this.lane = M.damp(this.lane === undefined ? off : this.lane, near ? near * 7 : off, 1.2, dt);
        b.x = tx + nx * this.lane; b.z = tz + nz * this.lane; b.h0 = M.dampAngle(b.h0, Math.atan2(-(q.x - p.x), -(q.z - p.z)), 5, dt);
        this.foam = (this.foam || 0) - dt;
        if (this.foam <= 0 && k < 1 && Math.hypot(b.x - B.x, b.z - B.z) < 170) { this.foam = 0.1; const sx = b.x + Math.sin(b.h0) * 4.4, sz = b.z + Math.cos(b.h0) * 4.4; DB.FX.splash(sx, O.height(sx, sz, 3), sz, 0.16, Math.sin(b.h0) * 0.6, Math.cos(b.h0) * 0.6); O.addRipple(sx, sz, 0.7); }
      } else this.lane = undefined;
    },
  });
})();
