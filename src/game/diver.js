// Project Deep Blue — the diver herself under water: suit, vest, tank, mask and fins on the same scanned body the arms come from (assets/rig.js, built by tools/blender/diver.py).
// Look down and she is there; press V and the camera falls in behind her. She hangs upright when still, stretches out when she swims, and kicks from the hip.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M;
  const V3 = (x, y, z) => new T.Vector3(x, y, z), X = V3(1, 0, 0), Y = V3(0, 1, 0), HALF = new T.Quaternion().setFromAxisAngle(Y, Math.PI);
  const q = new T.Quaternion(), qh = new T.Quaternion(), a = V3(), b = V3(), e = new T.Euler();

  // the same body for the middle distance: corners within a few centimetres of each other, on the same bone and the same patch of texture, fall together.
  // Only the index is new, so it moves and wears exactly what the full one does
  function coarse(g, cell) {
    const P = g.attributes.position, U = g.attributes.uv, S = g.attributes.skinIndex, seen = new Map(), to = new Int32Array(P.count), idx = [];
    for (let i = 0; i < P.count; i++) { const k = [Math.round(P.getX(i) / cell), Math.round(P.getY(i) / cell), Math.round(P.getZ(i) / cell), S.getX(i), Math.floor(U.getX(i) * 10), Math.floor(U.getY(i) * 10)].join(); if (!seen.has(k)) seen.set(k, i); to[i] = seen.get(k); }
    for (let i = 0; i < g.index.count; i += 3) { const x = to[g.index.getX(i)], y = to[g.index.getX(i + 1)], z = to[g.index.getX(i + 2)]; if (x !== y && y !== z && z !== x) idx.push(x, y, z); }
    const o = new T.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(idx); return o;
  }

  const Diver = (DB.Diver = {
    lean: 0.3, ph: 0, kick: 0, twist: 0, tuck: 0,
    init(scene) {
      const d = window.DBA.rig.diver, A = DB.Assets, J = (this.J = {}); for (const k in d.joints) J[k] = V3().fromArray(d.joints[k]);
      this.eye = V3().fromArray(d.eye); this.sh = [V3().fromArray(d.shoulder), V3().fromArray(d.shoulder)]; this.sh[1].x *= -1;
      const parent = (n) => (n === 'hips' ? null : n === 'chest' ? 'hips' : n === 'head' ? 'chest' : n.startsWith('thigh') ? 'hips' : { shin: 'thigh', foot: 'shin', finA: 'foot', finB: 'finA' }[n.slice(0, -1)] + n.slice(-1));
      const B = (this.b = {}), list = d.bones.map((n) => { const o = new T.Bone(); o.name = n; return (B[n] = o); });
      const g = (this.group = new T.Group()); g.visible = false; scene.add(g);
      for (const n of d.bones) { const p = parent(n); B[n].position.copy(J[n]); if (p) { B[n].position.sub(J[p]); B[p].add(B[n]); } else g.add(B[n]); }
      const sk = new T.Skeleton(list, d.bones.map((n) => new T.Matrix4().makeTranslation(-J[n].x, -J[n].y, -J[n].z)));
      const mats = [0, 1].map((i) => { const t = A.maps('rig_diver', i); return DB.UW.material({ map: t.map, normalMap: t.normalMap, normalFlip: -1, emis: 0.1, gloss: i ? 0.4 : 0.2 }); });
      this.head = []; let tris = 0;
      A.parts('rig_diver').forEach((p, i) => { const m = new T.SkinnedMesh(A.geo('rig_diver', i), mats[p.mat]); m.bind(sk, new T.Matrix4()); m.frustumCulled = false; g.add(m); tris += p.tris; m.userData.near = m.geometry; m.userData.far = coarse(m.geometry, /gear/.test(p.name) ? 0.05 : 0.04); this.farTris = (this.farTris || 0) + m.userData.far.index.count / 3; (this.meshes = this.meshes || []).push(m); if (/head/.test(p.name)) this.head.push(m); });
      this.tris = tris;
    },

    // eye: where she looks from; look: { yaw, pitch }; third: seen from behind (else only what she can see of herself)
    update(dt, eye, look, vel, sprint, third) {
      const B = this.b, sp = vel.length(), k = M.sat(sp / 1.6), J = this.J;
      const own = third ? 0 : M.smooth(-0.45, -0.95, look.pitch);      // looking down at herself, she tucks her legs forward where she can see them
      this.lean = M.damp(this.lean, M.lerp(M.lerp(0.32, M.clamp(1.36 - look.pitch * 0.75, 0.5, 2.1), k), -0.12, own), own ? 5 : 2.2, dt); this.tuck = M.damp(this.tuck, own, 5, dt);
      this.kick = M.damp(this.kick, 0.16 + 0.24 * k + (sprint ? 0.1 : 0), 3, dt); this.ph += dt * (1.5 + 3.4 * k + (sprint ? 2.6 : 0));
      // the head goes with the eyes, the body hangs from the neck
      qh.setFromEuler(e.set(M.clamp(look.pitch, -1.1, 1.2), look.yaw, 0, 'YXZ')).multiply(HALF);
      this.twist = M.damp(this.twist, third ? -0.34 : -0.12, 5, dt);      // left shoulder forward, toward the hand on the barrel
      q.setFromAxisAngle(Y, look.yaw + this.twist).multiply(this.group.quaternion.setFromAxisAngle(X, -this.lean)).multiply(HALF);
      a.copy(eye).sub(b.copy(this.eye).sub(J.head).applyQuaternion(qh)); if (!third) { a.addScaledVector(b.set(Math.sin(look.yaw), 0, Math.cos(look.yaw)), 0.06 + this.tuck * 0.05); a.y -= this.tuck * 0.09; }      // (a little back, or the hoses on her chest fill the view)
      this.group.quaternion.copy(q); this.group.position.copy(a).sub(b.copy(J.head).applyQuaternion(q));
      B.head.quaternion.copy(q).invert().multiply(qh);
      B.chest.quaternion.setFromAxisAngle(X, -0.08 * k + Math.sin(this.ph * 0.5) * 0.015); B.hips.quaternion.setFromAxisAngle(Y, Math.sin(this.ph) * 0.05 * k);
      for (const [s, o] of [['L', 0], ['R', Math.PI]]) {
        const p = this.ph + o, up = Math.sin(p), v = Math.cos(p);      // v > 0: the leg is swinging forward (the power stroke)
        B['thigh' + s].quaternion.setFromAxisAngle(X, -(up * this.kick + 0.10 + 0.22 * (1 - k) + this.tuck * 0.42));
        B['shin' + s].quaternion.setFromAxisAngle(X, 0.24 + 0.32 * (1 - k) + this.kick * 0.75 * (1 - Math.sin(p + 0.9)));
        B['foot' + s].quaternion.setFromAxisAngle(X, 1.02 + 0.16 * v);
        B['finA' + s].quaternion.setFromAxisAngle(X, 0.1 + v * this.kick * 0.9); B['finB' + s].quaternion.setFromAxisAngle(X, Math.sin(p + 1.1) * this.kick * 1.3);
      }
      const cam = DB.camera, away = third && cam ? cam.getWorldPosition(b).distanceTo(eye) : 0, far = away > (this.far ? 6 : 7);      // (a metre of slack, so it does not flicker at the edge)
      if (far !== this.far) { this.far = far; for (const m of this.meshes) m.geometry = far ? m.userData.far : m.userData.near; }
      for (const m of this.head) m.visible = third;
      this.group.updateMatrixWorld(true);
    },
    // shoulder in the world; left = 0, right = 1
    shoulder(i, out) { return out.copy(this.sh[i]).sub(this.J.chest).applyMatrix4(this.b.chest.matrixWorld); },
  });
})();
