// Project Deep Blue — first-person hands and forearms, shared by the fishing rod and the speargun.
// A hand is one continuous skin: rounded bones (knuckle → tip, palm, thumb) blended as a distance field and meshed once at load
// (surface nets), so there are no seams between the segments. No model files.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M, G = DB.G;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  // distance to a rounded cone a → b, radius ra → rb (close enough to exact for bones this slim)
  function bone(x, y, z, b) {
    const px = x - b[0], py = y - b[1], pz = z - b[2], t = M.sat((px * b[7] + py * b[8] + pz * b[9]) * b[10]);
    const dx = px - b[7] * t, dy = py - b[8] * t, dz = pz - b[9] * t;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (b[3] + (b[6] - b[3]) * t);
  }
  const mk = (a, ra, b, rb) => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; return [a.x, a.y, a.z, ra, 0, 0, rb, dx, dy, dz, 1 / Math.max(dx * dx + dy * dy + dz * dz, 1e-12)]; };
  const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - (h * h) / (4 * k) : Math.min(a, b); };

  // A right hand closed around a pole of radius Rg along +Y: thumb toward +Y, back of the hand on +X, wrist toward +Z.
  const WRIST_Z = 0.1;
  function skeleton(Rg, glove) {
    const f = glove ? 1.2 : 1, pad = glove ? 0.0016 : 0, fingers = [], polar = (deg, r, y) => V3(Math.cos((deg * Math.PI) / 180) * r, y, Math.sin((deg * Math.PI) / 180) * r);
    // y at the knuckle, y at the tip (the fingers close up a little), radius, how far round it reaches, knuckle set back
    for (const [y0, y1, r0, curl, back] of [[0.0305, 0.0275, 0.0083, -6, 0.0015], [0.0102, 0.0092, 0.0087, 0, 0], [-0.0102, -0.009, 0.0082, 3, 0.002], [-0.0292, -0.0262, 0.0071, 12, 0.007]]) {
      const r = r0 * f, R = Rg + pad;
      const a = polar(17, R + 0.0175, y0); a.z += back; a.x -= back * 0.5;
      const b = polar(-74 + curl * 0.6, R + r * 1.42, M.lerp(y0, y1, 0.5)), c = polar(-139 + curl, R + r * 1.05, M.lerp(y0, y1, 0.85)), d = polar(-184 + curl * 1.4, R + r * 0.9, y1);
      fingers.push({ r, j: [a, b, c, d], b: [mk(a, r * 1.1, b, r * 0.98), mk(b, r * 0.98, c, r * 0.88), mk(c, r * 0.88, d, r * 0.76)] });
    }
    const wrist = V3(Rg + 0.0165, 0, WRIST_Z), palm = [];
    fingers.forEach((g, i) => { const w = V3(wrist.x - 0.001, [0.0135, 0.0045, -0.0045, -0.0135][i], WRIST_Z - 0.004); palm.push(mk(g.j[0], g.r * 1.22, w, 0.0145 * f)); });
    // the fleshy side of the palm, resting on the pole
    palm.push(mk(V3(Rg + 0.0085, 0.02, 0.028), 0.0105 * f, V3(Rg + 0.012, 0.008, 0.078), 0.0135 * f), mk(V3(Rg + 0.0075, -0.021, 0.024), 0.0095 * f, V3(Rg + 0.012, -0.01, 0.078), 0.0135 * f));
    // the wrist runs on past the joint; the forearm starts inside it
    palm.push(mk(V3(wrist.x, 0.0085, WRIST_Z - 0.012), 0.0175 * f, V3(wrist.x, 0.0085, WRIST_Z + 0.014), 0.0172 * f), mk(V3(wrist.x, -0.0085, WRIST_Z - 0.012), 0.0175 * f, V3(wrist.x, -0.0085, WRIST_Z + 0.014), 0.0172 * f));
    // the thumb comes off the heel of the hand, over the top of the pole, and lies against its far side
    const tr = 0.0102 * f, t0 = V3(Rg + 0.0135, 0.021, 0.076), t1 = V3(Rg + 0.0105, 0.046, 0.043), t2 = V3(Rg * 0.42 + 0.002, 0.0605, Rg + tr * 0.98), t3 = V3(-(Rg + tr) * 0.66, 0.0685, (Rg + tr) * 0.7);
    const thumb = { r: tr, j: [t0, t1, t2, t3], b: [mk(t0, tr * 1.5, t1, tr * 1.18), mk(t1, tr * 1.16, t2, tr * 0.98), mk(t2, tr * 0.98, t3, tr * 0.76)] };
    return { fingers, palm, thumb, wrist };
  }

  function field(S, glove) {
    const kF = glove ? 0.0018 : 0.0012;
    return (x, y, z) => {
      let p = 1e3; for (const b of S.palm) p = smin(p, bone(x, y, z, b), 0.009);
      let d = 1e3;
      for (const f of S.fingers) {
        let q = smin(bone(x, y, z, f.b[0]), bone(x, y, z, f.b[1]), 0.0024); q = smin(q, bone(x, y, z, f.b[2]), 0.002);
        d = smin(d, q, kF);
      }
      let h = smin(bone(x, y, z, S.thumb.b[0]), bone(x, y, z, S.thumb.b[1]), 0.005); h = smin(h, bone(x, y, z, S.thumb.b[2]), 0.0025);
      p = smin(p, d, 0.0065);
      return smin(p, h, 0.0055);
    };
  }

  // surface nets over a box: one vertex in every cell the surface crosses. Blocks far from the surface are skipped.
  function mesh(F, lo, hi, h) {
    const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k), v = new Float32Array(nx * ny * nz), B = 5;
    for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
      const c = F(lo[0] + (i0 + B / 2) * h, lo[1] + (j0 + B / 2) * h, lo[2] + (k0 + B / 2) * h), far = Math.abs(c) > B * h * 1.25;
      for (let k = k0; k < Math.min(k0 + B, nz); k++) for (let j = j0; j < Math.min(j0 + B, ny); j++) for (let i = i0; i < Math.min(i0 + B, nx); i++) v[at(i, j, k)] = far ? c : F(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
    }
    const id = new Int32Array(v.length).fill(-1), pos = [], idx = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], g = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let m = 0; for (let c = 0; c < 8; c++) { g[c] = v[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (g[c] < 0) m |= 1 << c; }
      if (m === 0 || m === 255) continue;
      let sx = 0, sy = 0, sz = 0, q = 0;
      for (const [a, b] of E) if ((g[a] < 0) !== (g[b] < 0)) { const t = g[a] / (g[a] - g[b]); sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; q++; }
      id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + sx / q) * h, lo[1] + (j + sy / q) * h, lo[2] + (k + sz / q) * h);
    }
    const st = [1, nx, nx * ny];
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = at(i, j, k), s0 = v[o] < 0;
      for (let a = 0; a < 3; a++) {
        if (s0 === v[o + st[a]] < 0) continue;
        const u = st[(a + 1) % 3], w = st[(a + 2) % 3], A = id[o], P = id[o - u], C = id[o - u - w], D = id[o - w];
        if (A < 0 || P < 0 || C < 0 || D < 0) continue;
        if (s0) idx.push(A, P, C, A, C, D); else idx.push(A, C, P, A, D, C);
      }
    }
    return { pos, idx };
  }

  const cache = new Map();
  const SKIN = 0xd9a685, NAIL = 0xc23a4a;
  function handGeo(Rg, glove) {
    const key = Rg + (glove ? 'g' : 'b'); if (cache.has(key)) return cache.get(key);
    const S = skeleton(Rg, glove), F = field(S, glove), R = Rg + 0.028;
    const { pos, idx } = mesh(F, [-R, -0.048, -R - 0.002], [Rg + 0.047, 0.086, WRIST_Z + 0.036], 0.0025);
    const n = pos.length / 3, nor = new Float32Array(n * 3), col = new Float32Array(n * 3), e = 0.0007, c = new T.Color();
    const base = new T.Color(glove ? 0x3a454f : SKIN), warm = new T.Color(glove ? 0x6d7c88 : 0xc9806a), pale = new T.Color(glove ? 0x232a31 : 0xe6b99b), trim = new T.Color(0x3f9d9b), dark = new T.Color(glove ? 0x0d1115 : 0xa9694f);
    const all = [...S.fingers, S.thumb];
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      let gx = F(x + e, y, z) - F(x - e, y, z), gy = F(x, y + e, z) - F(x, y - e, z), gz = F(x, y, z + e) - F(x, y, z - e); const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
      // colour: blood under the knuckles and fingertips, paler where the hand presses on the grip, a crease across each joint
      c.copy(base);
      const inner = M.sat(-(gx * x + gz * Math.min(z, 0.02)) / (Math.hypot(x, Math.min(z, 0.02)) || 1)); c.lerp(pale, inner * 0.6);
      let kn = 0, cr = 0;
      for (const f of all) for (let q = 0; q < 4; q++) {
        const j = f.j[q], d = Math.hypot(x - j.x, y - j.y, z - j.z), w = q === 3 ? 0.6 : 1; kn = Math.max(kn, w * M.smooth(f.r * 2.1, f.r * 0.9, d));
        if (q === 1 || q === 2) { const a = f.j[q - 1], b = f.j[q + 1], tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z, tl = Math.hypot(tx, ty, tz), s = Math.abs(((x - j.x) * tx + (y - j.y) * ty + (z - j.z) * tz) / tl); if (d < f.r * 1.5) cr = Math.max(cr, M.smooth(0.0016, 0.0002, Math.abs(s - 0.0016))); }
      }
      c.lerp(warm, kn * (glove ? 0.75 : 0.42)); c.lerp(dark, cr * (glove ? 0.55 : 0.2));
      if (glove && z > WRIST_Z - 0.012 && z < WRIST_Z - 0.004) c.copy(trim);      // piping round the cuff
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    const skin = new T.BufferGeometry(), uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { uv[i * 2] = pos[i * 3 + 1] * 11; uv[i * 2 + 1] = (pos[i * 3 + 2] + pos[i * 3]) * 11; }
    skin.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); skin.setAttribute('normal', new T.BufferAttribute(nor, 3)); skin.setAttribute('uv', new T.BufferAttribute(uv, 2)); skin.setAttribute('color', new T.BufferAttribute(col, 3)); skin.setIndex(idx);
    const parts = [skin];
    if (!glove) for (const f of all) {      // nails: a shallow shield let into the back of each fingertip
      const a = f.j[2], b = f.j[3], ax = b.clone().sub(a).normalize(), up = f === S.thumb ? V3(b.x, 0.012, b.z) : V3(b.x, 0, b.z); up.addScaledVector(ax, -up.dot(ax)).normalize();
      const side = V3(0, 0, 0).crossVectors(up, ax), g = new T.SphereGeometry(1, 14, 10), p = b.clone().addScaledVector(up, f.r * 0.5).addScaledVector(ax, f.r * 0.12);
      g.scale(f.r * 0.6, f.r * 0.34, f.r * 0.86); g.applyMatrix4(new T.Matrix4().makeBasis(side, up, ax).setPosition(p)); parts.push(G.tint(g, NAIL));
    }
    const out = G.merge(parts); cache.set(key, out); return out;
  }
  function mirrorY(geo) {     // mirror + restore winding (non-indexed)
    const g = geo.clone(); g.scale(1, -1, 1);
    for (const name of ['position', 'normal', 'uv', 'color']) {
      const a = g.attributes[name]; if (!a) continue;
      const n = a.itemSize, arr = a.array;
      for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) { const t = arr[(i + 1) * n + c]; arr[(i + 1) * n + c] = arr[(i + 2) * n + c]; arr[(i + 2) * n + c] = t; }
    }
    return g;
  }

  // forearm along +Y from the wrist joint, wide across Z like the wrist; it starts as a rounded end inside the hand, so the joint can bend without opening
  const FORE = 0.62;
  function foreGeo(glove) {
    const key = 'fore' + (glove ? 'g' : 'b'); if (cache.has(key)) return cache.get(key);
    const NR = 44, NS = 28, pos = [], col = [], uv = [], idx = [], c = new T.Color(), base = new T.Color(glove ? 0x323c46 : SKIN), trim = new T.Color(0x3f9d9b), warm = new T.Color(glove ? 0x0e4a4e : 0xcf9273), f = glove ? 1.2 : 1;
    for (let i = 0; i <= NR; i++) {
      const y = i < 8 ? -0.017 * Math.cos((i / 8) * Math.PI * 0.5) : ((i - 8) / (NR - 8)) * FORE, cap = i < 8 ? Math.sin((i / 8) * Math.PI * 0.5) : 1, t = M.sat(y / 0.3);
      const swell = Math.sin(M.sat((y - 0.03) / 0.34) * Math.PI) * 0.0095, rx = (0.0172 + t * 0.017 + swell) * f * cap, rz = (0.0256 + t * 0.013 + swell) * f * cap;
      for (let j = 0; j <= NS; j++) {
        const a = (j / NS) * 6.28318; let k = 1;
        if (glove) k += y > 0.03 ? 0.022 * Math.sin(y * 95 + Math.sin(a * 2) * 1.3) * Math.pow(Math.sin(a + y * 9), 2) : 0; else k += 0.02 * Math.sin(a * 2 + 0.6) * t;      // folds in the sleeve / tendons
        pos.push(Math.cos(a) * rx * k, y, Math.sin(a) * rz * k); uv.push((j / NS) * 2, y * 9);
        c.copy(base).lerp(warm, glove ? (Math.abs(Math.sin(a)) > 0.95 && y > 0.1 ? 0.9 : 0) : 0.25 * (0.5 + 0.5 * Math.sin(a * 3 + y * 31)) * (1 - t * 0.6));
        if (glove && y > 0.055 && y < 0.068) c.copy(trim);
        col.push(c.r, c.g, c.b);
        if (i < NR && j < NS) { const o = i * (NS + 1) + j; idx.push(o, o + NS + 1, o + 1, o + 1, o + NS + 1, o + NS + 2); }
      }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    cache.set(key, g); return g;
  }

  // bare = the skipper's own arms on deck; anything else passes its own materials (the submerged ones)
  function armMaterials() { const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0x1c0805 }); return { sleeve: m, glove: m, bare: true }; }      // (a little warmth from inside the skin, so the shaded side does not go grey)

  function Arm(left, Rg, mats) {
    const hg = handGeo(Rg, !mats.bare);
    this.hand = new T.Mesh(left ? mirrorY(hg) : hg, mats.glove); this.fore = new T.Mesh(foreGeo(!mats.bare), mats.sleeve);
    if (mats.bare && left) { const bangle = new T.Mesh(G.xf(G.torus(0.0245, 0.0021, 8, 36), [0, 0.03, 0.003], [Math.PI / 2 + 0.12, 0, 0], [1, 1.28, 1]), new T.MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.25 })); bangle.castShadow = true; this.fore.add(bangle); }
    this.hand.castShadow = this.fore.castShadow = true;
    this.Rg = Rg; this.group = new T.Group(); this.group.add(this.hand, this.fore);
  }
  // grip point, pole axis (right hand: the way the thumb points; left hand: the way the little finger points) and elbow, all in the parent's space
  const ax = V3(), ay = V3(), az = V3(), aw = V3(), ad = V3(), ab = V3(), am4 = new T.Matrix4();      // private: callers may pass the shared temporaries
  Arm.prototype.pose = function (grip, axis, elbow) {
    ay.copy(axis).normalize(); az.copy(elbow).sub(grip); az.addScaledVector(ay, -az.dot(ay)).normalize(); ax.crossVectors(ay, az);
    this.hand.quaternion.setFromRotationMatrix(am4.makeBasis(ax, ay, az)); this.hand.position.copy(grip);
    aw.set(this.Rg + 0.0165, 0, WRIST_Z + 0.004).applyQuaternion(this.hand.quaternion).add(grip);
    ad.copy(elbow).sub(aw).normalize();
    // the forearm's wide side stays in line with the hand's
    ab.copy(ay).addScaledVector(ad, -ay.dot(ad)).normalize();
    this.fore.position.copy(aw); this.fore.quaternion.setFromRotationMatrix(am4.makeBasis(ax.crossVectors(ad, ab), ad, ab));
  };
  DB.Rig = { Arm, armMaterials, handGeo };
})();
