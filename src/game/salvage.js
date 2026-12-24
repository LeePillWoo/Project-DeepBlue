// Project Deep Blue — salvage diving. Each mark the buyer shared is a lashed barrel on the seabed: find it, hold E to fill a lift bag
// from your own air, and it goes up by itself. Air is the whole question: deeper marks pay more and cost more of it.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M, G = DB.G;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);
  const FILL = 2.6, AIR = 0.045, REACH = 2.6;      // seconds to fill a bag, share of a tank it takes, how close (m)
  const DEPTH = { 1: [8, 14], 2: [16, 25], 3: [26, 38] }, STEEP = { 1: 1.5, 2: 3.3, 3: 3.5 };

  const Salvage = (DB.Salvage = {
    DEPTH, list: [], raisedNow: 0, tier: 0, pin: null, near: null, fill: 0,

    // n places on open ground in the depth band of the tier, apart from each other
    spots(n, tier, taken = []) {
      const W = DB.World, R = DB.Reef, out = [], [d0, d1] = DEPTH[tier];
      const free = (x, z, gap) => ![...taken, ...out].some((o) => Math.hypot(o.x - x, o.z - z) < gap);
      for (let i = 0; i < 3000 && out.length < n; i++) {
        const a = Math.random() * 6.283, r = 10 + Math.random() * 57, x = Math.cos(a) * r, z = Math.sin(a) * r, d = W.depth(x, z), slack = i > 2400 ? 4 : 0;
        if (d < d0 - slack || d > d1 + slack || Math.hypot(x - R.wreck.x, z - R.wreck.z) < 11 || !free(x, z, i > 2400 ? 8 : 16)) continue;
        if (Math.abs(W.height(x + 1, z) - W.height(x - 1, z)) + Math.abs(W.height(x, z + 1) - W.height(x, z - 1)) > STEEP[tier]) continue;      // the deeper bands lie on the reef wall
        if ((R.colliders || []).some((c) => Math.hypot(c.x - x, c.z - z) < c.r + 1.2)) continue;
        out.push({ x: +x.toFixed(1), z: +z.toFixed(1), tier });
      }
      while (out.length < n) { const a = out.length * 2.1; out.push({ x: +(Math.cos(a) * 20).toFixed(1), z: +(Math.sin(a) * 20).toFixed(1), tier }); }
      return out;
    },

    init() {
      const A = DB.Assets, UW = DB.UW;
      const m = A.has('barrel') ? A.maps('barrel', A.parts('barrel')[0].mat) : null, geo = m ? A.geo('barrel', 0).clone() : G.cyl(0.3, 0.3, 0.9, 20); geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(V3()), s = geo.boundingBox.getSize(V3()), k = 0.95 / Math.max(s.y, 0.01); geo.translate(-c.x, -c.y, -c.z); geo.scale(k, k, k);
      this.half = 0.475; const rad = Math.max(s.x, s.z) * k * 0.5;
      const wood = UW.material(m ? { map: m.map, normalMap: m.normalMap, normalFlip: -1 } : { color: 0x6b4a2c }), paint = UW.material({ vertexColors: true, side: T.DoubleSide, emis: 0.22 });
      const lash = []; for (const y of [-0.24, 0.24]) lash.push(G.tint(G.xf(G.torus(rad * 1.02, 0.018, 6, 26), [0, y, 0], [Math.PI / 2, 0, 0]), 0xe0b040));
      for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; lash.push(G.tint(G.tube([V3(Math.cos(a) * rad * 1.03, 0.24, Math.sin(a) * rad * 1.03), V3(Math.cos(a) * rad * 0.8, 0.55, Math.sin(a) * rad * 0.8), V3(0, 0.95, 0)], 0.012, 5), 0xe0b040)); }
      const net = G.merge(lash);
      // the bag: a tear-drop open at the bottom, with seams
      const prof = [[0.05, 0], [0.13, 0.03], [0.27, 0.22], [0.4, 0.5], [0.45, 0.78], [0.4, 1.02], [0.25, 1.2], [0.07, 1.27], [0, 1.28]].map((p) => new T.Vector2(p[0], p[1])), bag = new T.LatheGeometry(prof, 24), p = bag.attributes.position, col = new Float32Array(p.count * 3), o = new T.Color(0xf07a1c), y = new T.Color(0xf5d25a);
      for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), seam = Math.pow(Math.abs(Math.sin(a * 4)), 14), h = p.getY(i), q = h > 0.7 && h < 0.86 ? y : o, w = 1 - seam * 0.35; p.setX(i, p.getX(i) * (1 - seam * 0.05)); p.setZ(i, p.getZ(i) * (1 - seam * 0.05)); col.set([q.r * w, q.g * w, q.b * w], i * 3); }
      bag.setAttribute('color', new T.BufferAttribute(col, 3)); bag.computeVertexNormals();
      for (let i = 0; i < 5; i++) {
        const g = new T.Group(), b = new T.Mesh(geo, wood), l = new T.Mesh(net, paint), u = new T.Mesh(bag, paint); u.position.y = 0.93;
        for (const x of [b, l, u]) { x.frustumCulled = false; g.add(x); } g.visible = false; DB.Reef.group.add(g); this.list.push({ g, bag: u, mark: null, st: 'off', v: 0, pos: g.position, t: 0 });
      }
    },

    // the dive begins: put a barrel at every mark
    enter() {
      const V = DB.Voyage; this.raisedNow = 0; this.tier = 0; this.fill = 0; this.near = null;
      this.list.forEach((s, i) => {
        const m = V.d.marks[i]; s.mark = m || null; s.st = m ? 'down' : 'off'; s.g.visible = !!m; s.v = 0; s.t = Math.random() * 6; if (!m) return;
        s.g.position.set(m.x, DB.World.height(m.x, m.z) + 0.38, m.z); s.g.rotation.set(0.16, (m.x * 7.3) % 6.28, -0.1); s.bag.visible = false; s.bag.scale.set(0.2, 0.3, 0.2);
      });
    },
    leave() { this.pin = null; for (const s of this.list) { s.g.visible = false; s.st = 'off'; } },

    update(dt, inp) {
      const D = DB.Dive, P = D.pos; this.pin = null; this.near = null; let best = 1e9, nearest = null;
      for (const s of this.list) {
        if (s.st === 'off') continue; s.t += dt;
        if (s.st === 'up') {
          s.v = M.damp(s.v, 2.6, 0.5, dt); s.pos.y += s.v * dt; s.g.rotation.x = M.damp(s.g.rotation.x, Math.sin(s.t * 1.7) * 0.09, 2, dt); s.g.rotation.z = M.damp(s.g.rotation.z, Math.cos(s.t * 1.4) * 0.09, 2, dt); s.g.rotation.y += dt * 0.25;
          if (Math.random() < dt * 9) DB.FX.bubbles(s.pos.x, s.pos.y + 0.9, s.pos.z, 2, 0.4, 0.03, 0.6);
          if (s.pos.y > -1.6) { s.st = 'off'; s.g.visible = false; DB.FX.bubbles(s.pos.x, -1.8, s.pos.z, 40, 1.2, 0.05, 1); }
          continue;
        }
        const d = P.distanceTo(s.pos); if (d < best) { best = d; nearest = s; }
      }
      if (nearest) {
        const s = nearest; if (best > REACH + 0.6) this.pin = { pos: s.pos, text: `◈ 인양 화물 ${s.mark.tier > 1 ? `(부품 ${s.mark.tier}) ` : ''}${best.toFixed(0)} m · 수심 ${(-s.pos.y).toFixed(0)} m` };
        if (best < REACH) this.near = s;
      }
      const s = this.near, hold = s && inp.down('KeyE') && D.blackout === 0 && !D.pick;
      if (hold) {
        if (this.fill === 0) DB.emit('salvage', { phase: 'fill' });
        this.fill = Math.min(this.fill + dt / FILL, 1); D.o2 = Math.max(D.o2 - (AIR / FILL) * dt, 0.01); D.vel.multiplyScalar(Math.exp(-3 * dt));
        s.bag.visible = true; const f = this.fill; s.bag.scale.set(0.2 + 0.8 * f, 0.3 + 0.7 * M.smooth(0, 0.6, f), 0.2 + 0.8 * f); s.g.rotation.z = -0.1 * (1 - f);
        if (Math.random() < dt * 26) DB.FX.bubbles(s.pos.x, s.pos.y + 0.95, s.pos.z, 3, 0.16, 0.03, 0.5);
        if (this.fill >= 1) {
          this.fill = 0; s.st = 'up'; DB.FX.cloud(s.pos.x, s.pos.y - 0.3, s.pos.z, 10, 0.3, 0.28, 0.22, 0.45, 3);
          this.raisedNow++; this.tier = Math.max(this.tier, s.mark.tier); const parts = DB.Voyage.raised(s.mark);      // safe from here on, whatever happens to the diver
          DB.emit('salvage', { phase: 'raised', parts, left: DB.Voyage.d.marks.length });
        }
      } else if (this.fill > 0) { this.fill = Math.max(this.fill - dt * 0.8, 0); for (const q of this.list) if (q.st === 'down') { const f = this.fill; q.bag.visible = q.bag.visible && f > 0; if (q.bag.visible) q.bag.scale.set(0.2 + 0.8 * f, 0.3 + 0.7 * M.smooth(0, 0.6, f), 0.2 + 0.8 * f); } }
    },
    // what the prompt should say while a barrel is within reach
    prompt() {
      if (!this.near) return '';
      if (this.fill > 0) { let g = ''; for (let i = 0; i < 12; i++) g += `<span style="opacity:${this.fill > i / 12 ? 1 : 0.28}">▮</span>`; return `부양백 채우는 중 ${g}`; }
      return '<kbd>E</kbd>길게 눌러 부양백 달기 (공기 약 5% 사용)';
    },
  });
})();
