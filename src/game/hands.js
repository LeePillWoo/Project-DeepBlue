// Project Deep Blue — first-person arms, shared by the fishing rod and the speargun.
// One scanned arm (assets/rig.js, built by tools/blender/hands.py), bare or in a dive glove and sleeve; the right one is its mirror image.
// The hand closes on whatever it holds: each finger joint bends until its bone meets the grip, so the same hand fits a cork handle, a crank knob and a gun.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M;
  const V3 = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion(), RAD = Math.PI / 180;
  const BASE = { upper: 0, fore: 1, twist: 2, hand: 3 }, PAD = [0.0079, 0.0083, 0.0079, 0.007], THUMB = 0.0092;      // finger radius at the pad

  // rest skeleton of one side, relative to the wrist
  const sides = {};
  function side(left) {
    const k = left ? 'l' : 'r'; if (sides[k]) return sides[k];
    const d = window.DBA.rig.hands, m = left ? 1 : -1, v = (a) => V3(a[0] * m, a[1], a[2]), W = v(d.joints.wrist), rel = (a) => v(a).sub(W);
    return (sides[k] = { W, shoulder: rel(d.joints.shoulder), elbow: rel(d.joints.elbow), F: d.joints.fingers.map((f) => f.map(rel)), lat: v(d.axes.lat), fwd: v(d.axes.fwd), dor: v(d.axes.dor), bones: d.bones, handed: m });
  }
  const geos = {};
  function geometry(left, model) {      // relative to the wrist; the right arm is mirrored (x and winding)
    const k = model + (left ? 'l' : 'r'); if (geos[k]) return geos[k];
    const S = side(left), g = DB.Assets.geo(model).clone(), p = g.attributes.position, n = g.attributes.normal;
    if (!left) { for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } const x = g.index.array; for (let i = 0; i < x.length; i += 3) { const t = x[i]; x[i] = x[i + 1]; x[i + 1] = t; } }
    g.translate(-S.W.x, -S.W.y, -S.W.z); return (geos[k] = g);
  }

  // ---- closing the hand
  const _a = V3(), _b = V3(), _c = V3(), _q = Q(), _t = Q();
  // nearest distance between the segment a→b and the pole (infinite line C + s·A)
  function reach(a, b, C, A, from = 1) { let m = 9; for (let i = from; i <= 6; i++) { _a.copy(a).lerp(b, i / 6).sub(C); _a.addScaledVector(A, -_a.dot(A)); m = Math.min(m, _a.length()); } return m; }

  // o: { r pole radius, tilt how far the pole runs diagonally across the palm (deg), sink how deep in the crook of the fingers it sits, open {finger: [deg, deg, deg]} fixed bends, thumb: {along, round} where the thumb lands }
  function solve(left, o) {
    const S = side(left), { lat, fwd, dor, F } = S, pad = o.pad || 0, R = o.r + pad;
    const tilt = (o.tilt === undefined ? 14 : o.tilt) * RAD, row = F[0][0].clone().sub(F[3][0]), A = lat.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(fwd, Math.sin(tilt)).addScaledVector(dor, row.dot(dor) / row.dot(lat)).normalize();      // (the pole lies along the row of knuckles, which is not level)
    const mid = V3(); for (let i = 0; i < 4; i++) mid.addScaledVector(F[i][0], 0.25);
    const out = A.clone().cross(fwd).cross(A).normalize(), palm = dor.clone().addScaledVector(A, -dor.dot(A)).normalize();      // across the pole: toward the fingers, toward the back of the hand
    const C = mid.clone().addScaledVector(out, o.sink === undefined ? 0.001 : o.sink).addScaledVector(palm, -(0.0112 + R));
    const rot = {};
    for (let i = 0; i < 4; i++) {
      const f = F[i], u = f[1].clone().sub(f[0]).normalize(), ax = u.clone().cross(dor).negate().normalize();      // bends toward the palm
      // fingers close up side by side
      const flat = u.clone().addScaledVector(dor, -u.dot(dor)).normalize(), goal = fwd.clone().addScaledVector(lat, flat.dot(lat) * 0.25).normalize(), q0 = Q().setFromUnitVectors(flat, goal);
      ax.applyQuaternion(q0); if (_a.copy(u).applyQuaternion(q0).cross(dor).dot(ax) > 0) ax.negate();
      const q = q0.clone(), p = f[0].clone(), fix = o.open && o.open[i];
      for (let k = 0; k < 3; k++) {
        const bone = f[k + 1].clone().sub(f[k]), lim = [92, 105, 72][k], end = V3(); let deg = k ? 0 : -14;
        const at = (dg) => { _q.setFromAxisAngle(ax, dg * RAD).multiply(q); return end.copy(bone).applyQuaternion(_q).add(p); };
        if (fix) deg = fix[k];
        else { const rr = R + PAD[i] * [0.98, 0.95, 0.88][k]; // (the middle joint leaves room for the last one, which always bends a little)
          const tip = V3(), next = k === 1 ? f[3].clone().sub(f[2]) : null, clear = (dg) => reach(p, at(dg), C, A, k ? 4 : 3) > rr && (!next || reach(end, tip.copy(next).applyQuaternion(_t.setFromAxisAngle(ax, (dg + 12) * RAD).multiply(q)).add(end), C, A, 4) > rr);
          while (deg < lim && clear(deg)) deg += 1.5; if (k === 2) deg = Math.max(deg, 12);
        }
        at(deg); q.copy(_q); rot[`f${i}${k}`] = q.clone(); p.copy(end);
      }
    }
    // thumb: a small search for bends that put its pad on the far side of the pole without passing through it
    {
      const f = F[4], th = Object.assign({ along: 0.012, round: 22 }, o.thumb), u = f[1].clone().sub(f[0]).normalize(), e1 = u.clone().cross(fwd.clone().addScaledVector(dor, 0.3)).normalize(), e2 = u.clone().cross(e1).normalize();
      const u2 = f[2].clone().sub(f[1]).normalize(), back = dor.clone().multiplyScalar(0.55).addScaledVector(lat, 0.8); back.addScaledVector(u2, -back.dot(u2)).normalize(); const hinge = u2.clone().cross(back).negate().normalize();
      const idx = F[0][0].clone().sub(C).dot(A), want = palm.clone().multiplyScalar(-Math.cos(th.round * RAD)).addScaledVector(out, -Math.sin(th.round * RAD)).multiplyScalar(R + THUMB * 0.95).add(C).addScaledVector(A, idx + th.along);
      const p = [V3(), V3(), V3(), V3()], q = [Q(), Q(), Q()], x = [0, 0, 0, 15, 20], lo = [-50, -50, -35, -8, -5], hi = [50, 50, 35, 55, 75];
      const cost = () => {
        q[0].setFromAxisAngle(e1, x[0] * RAD).premultiply(_q.setFromAxisAngle(e2, x[1] * RAD)).multiply(_q.setFromAxisAngle(u, x[2] * RAD));
        q[1].setFromAxisAngle(hinge, x[3] * RAD).premultiply(q[0]); q[2].setFromAxisAngle(hinge, x[4] * RAD).premultiply(q[1]);
        p[0].copy(f[0]); for (let k = 0; k < 3; k++) p[k + 1].copy(f[k + 1]).sub(f[k]).applyQuaternion(q[k]).add(p[k]);
        let c = p[3].distanceToSquared(want) * 1e6;      // mm²
        for (let k = 0; k < 3; k++) { const d = R + THUMB * [1.25, 1.05, 0.93][k] - reach(p[k], p[k + 1], C, A); if (d > 0) c += (d * 1000) ** 2 * 6; }
        _b.copy(p[3]).sub(C); _b.addScaledVector(A, -_b.dot(A)).normalize(); c += (1 - _c.copy(back).applyQuaternion(q[2]).dot(_b)) * 60;      // the pad faces the pole
        return c + (x[0] * x[0] + x[1] * x[1]) * 0.012 + x[2] * x[2] * 0.02 + (x[3] - 12) ** 2 * 0.004 + (x[4] - 20) ** 2 * 0.004;
      };
      let best = cost();
      for (let st = 16; st > 0.4; st *= 0.6) for (let it = 0; it < 6; it++) for (let j = 0; j < 5; j++) for (const s of [st, -st]) { const was = x[j]; x[j] = M.clamp(was + s, lo[j], hi[j]); const c = cost(); if (c < best - 1e-6) best = c; else x[j] = was; }
      cost(); for (let k = 0; k < 3; k++) rot[`f4${k}`] = q[k].clone();
    }
    // the frame the game places: grip point C, pole direction (toward the thumb), and the way to the wrist across it
    const B = C.clone().negate(); B.addScaledVector(A, -B.dot(A)).normalize();
    if (o.roll) B.applyAxisAngle(A, o.roll * RAD * S.handed);
    const inv = new T.Matrix4().makeBasis(A, B, A.clone().cross(B)).transpose();
    return { rot, C, inv };
  }

  // bare = the skipper's own arms on deck; dive = glove and sleeve, lit by the water
  function armMaterials(dive) {
    const model = dive ? 'rig_glove' : 'rig_bare', t = DB.Assets.maps(model);
    const mat = dive ? DB.UW.material({ map: t.map, normalMap: t.normalMap, normalFlip: -1, emis: 0.2, gloss: 0.22 })
      : new T.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, normalScale: new T.Vector2(1, -1), roughness: 0.52, emissive: 0x1c0805 });      // (a little warmth from inside the skin, so the shaded side does not go grey)
    return { model, mat };
  }

  // grip: a radius, or the options of solve()
  function Arm(left, grip, mats) {
    const S = (this.S = side(left)), o = typeof grip === 'number' ? { r: grip } : grip; this.left = left; this.r = o.r;
    this.pad = mats.model === 'rig_glove' ? 0.0016 : 0; this.kept = {}; this.grip = { C: V3(), inv: new T.Matrix4() };
    this.group = new T.Group(); this.bones = S.bones.map((n) => { const b = new T.Bone(); b.name = n; return b; });
    const rest = [S.shoulder, S.elbow, V3(), V3()]; this.rest = rest;
    S.bones.forEach((n, i) => {
      if (i < 4) this.group.add(this.bones[i]);
      else { const f = +n[1], k = +n[2]; (k ? this.bones[i - 1] : this.bones[BASE.hand]).add(this.bones[i]); }
    });
    const inv = S.bones.map((n, i) => { const j = i < 4 ? rest[i] : S.F[+n[1]][+n[2]]; return new T.Matrix4().makeTranslation(-j.x, -j.y, -j.z); });
    this.skeleton = new T.Skeleton(this.bones, inv);
    const mesh = (this.mesh = new T.SkinnedMesh(geometry(left, mats.model), mats.mat)); mesh.bind(this.skeleton, new T.Matrix4()); mesh.frustumCulled = false; mesh.castShadow = true; this.group.add(mesh);
    this.hand = this.bones[BASE.hand];
    this.fore = new T.Group(); this.group.add(this.fore);      // for things worn on the wrist: +Y runs up the forearm, X out of the back of the hand
    if (mats.model === 'rig_bare' && left) { const bangle = new T.Mesh(DB.G.torus(0.0275, 0.0019, 8, 40), new T.MeshStandardMaterial({ color: 0xd8b04a, metalness: 1, roughness: 0.25 })); bangle.rotation.set(Math.PI / 2 + 0.12, 0, 0); bangle.scale.set(0.96, 1.12, 1); bangle.position.set(-0.002, 0.034, 0); bangle.castShadow = true; this.fore.add(bangle); }
    this.shoulder = null; this.close(o);
  }
  // Grips are solved once and kept; every frame the hand is a blend of them. 'loose' is the same hand with the fingers let go a little.
  Arm.prototype.learn = function (name, o) {
    if (this.pad && o.pad === undefined) o.pad = this.pad;
    const g = solve(this.left, o), b = [], q = Q();
    for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const w = g.rot[`f${i}${k}`]; b.push(k ? q.copy(g.rot[`f${i}${k - 1}`]).invert().multiply(w).clone() : w.clone()); }
    return (this.kept[name] = { C: g.C, q: Q().setFromRotationMatrix(g.inv), b });
  };
  Arm.prototype.close = function (o) {
    this.learn('grip', o); this.learn('loose', Object.assign({}, o, { r: o.r + 0.013, open: null })); this.shape('grip', 'grip', 0);
    const F = this.S.F; for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) { const p = this.bones[4 + i * 3 + k].position.copy(F[i][k]); if (k) p.sub(F[i][k - 1]); }
  };
  // from grip a to grip b by t; open[i] lets finger i go (0 index … 3 little finger, 4 thumb)
  Arm.prototype.shape = function (a, b, t, open) {
    const A = this.kept[a], B = this.kept[b], L = this.kept.loose, g = this.grip;
    g.C.lerpVectors(A.C, B.C, t); g.inv.makeRotationFromQuaternion(_q.copy(A.q).slerp(B.q, t));
    for (let j = 0; j < 15; j++) { const q = this.bones[4 + j].quaternion.copy(A.b[j]); if (t) q.slerp(B.b[j], t); const w = open ? open[(j / 3) | 0] : 0; if (w) q.slerp(L.b[j], w); }
  };

  const ax = V3(), ay = V3(), az = V3(), wr = V3(), el = V3(), sh = V3(), dv = V3(), nr = V3(), qh = Q(), qf = Q(), qt = Q(), m1 = new T.Matrix4(), m2 = new T.Matrix4();      // private: callers may pass the shared temporaries
  // rotation that takes the frame (direction d0, bend normal n0) to (d1, n1)
  function frame(d, n, m) { ax.copy(d).normalize(); ay.copy(n).addScaledVector(ax, -n.dot(ax)).normalize(); az.crossVectors(ax, ay); return m.makeBasis(ax, ay, az); }
  // grip point, pole axis (right hand: the way the thumb points; left hand: the way the little finger points), the elbow's side, and the shoulder if there is one to reach from; all in the parent's space
  Arm.prototype.pose = function (grip, axis, elbow, shoulder) {
    const S = this.S, B = this.bones, g = this.grip, lf = S.elbow.length(), lu = S.shoulder.distanceTo(S.elbow);
    el.copy(elbow);
    for (let pass = 0; pass < (shoulder ? 3 : 1); pass++) {      // the hand lines up with the forearm, and the forearm starts at the hand: a few rounds settle it
      ax.copy(axis).normalize(); if (this.left) ax.negate();
      ay.copy(el).sub(grip); ay.addScaledVector(ax, -ay.dot(ax)).normalize(); if (this.flex) ay.applyAxisAngle(ax, this.flex); az.crossVectors(ax, ay);
      qh.setFromRotationMatrix(m1.makeBasis(ax, ay, az).multiply(g.inv)); wr.copy(g.C).negate().applyQuaternion(qh).add(grip);
      // forearm toward the elbow; with a shoulder, the elbow is where the two bones meet
      if (shoulder) {
        sh.copy(shoulder); dv.copy(wr).sub(sh); let d = dv.length(); const max = (lf + lu) * 0.985; this.slip = Math.max(d - max, 0);      // how far the shoulder has to come forward to reach
        if (d > max) { sh.copy(wr).addScaledVector(dv, -max / d); d = max; } dv.normalize();
        const a = (lu * lu - lf * lf + d * d) / (2 * d), h = Math.sqrt(Math.max(lu * lu - a * a, 0)); nr.copy(elbow).sub(sh); nr.addScaledVector(dv, -nr.dot(dv)).normalize(); el.copy(sh).addScaledVector(dv, a).addScaledVector(nr, h);
      } else { dv.copy(el).sub(wr).normalize(); el.copy(wr).addScaledVector(dv, lf); sh.copy(el).addScaledVector(dv, lu * 0.8); sh.y -= lu * 0.3; }
    }
    // forearm and upper arm share the elbow's hinge
    const bend = this._bend || (this._bend = { n: S.shoulder.clone().sub(S.elbow).cross(S.elbow).normalize(), f: S.elbow.clone().normalize(), u: S.elbow.clone().sub(S.shoulder).normalize() });
    nr.copy(sh).sub(el).cross(dv.copy(wr).sub(el)).normalize();
    dv.copy(el).sub(wr); qf.setFromRotationMatrix(frame(dv, nr, m1).multiply(frame(bend.f, bend.n, m2).transpose()));
    B[1].quaternion.copy(qf); B[1].position.copy(el);
    dv.copy(el).sub(sh); B[0].quaternion.setFromRotationMatrix(frame(dv, nr, m1).multiply(frame(bend.u, bend.n, m2).transpose())); B[0].position.copy(sh);
    // the hand's roll about the forearm is taken up along its length
    dv.copy(el).sub(wr).normalize(); qt.copy(qf).invert().premultiply(qh); const tw = (this.roll = M.wrapPi(2 * Math.atan2(qt.x * dv.x + qt.y * dv.y + qt.z * dv.z, qt.w)));
    // a forearm only turns so far: past that the whole arm rolls with it
    const roll = M.clamp(tw, -0.85, 0.85), rest_ = tw - roll; if (rest_) { B[1].quaternion.premultiply(qt.setFromAxisAngle(dv, rest_)); qf.copy(B[1].quaternion); B[0].quaternion.premultiply(qt.setFromAxisAngle(az.copy(sh).sub(el).normalize(), rest_)); }
    qt.setFromAxisAngle(dv, roll); B[2].quaternion.copy(qt).multiply(qf); B[2].position.copy(wr);
    B[3].quaternion.copy(qh); B[3].position.copy(wr);
    nr.copy(S.dor).applyQuaternion(B[2].quaternion); nr.addScaledVector(dv, -nr.dot(dv)).normalize();
    this.fore.position.copy(wr); this.fore.quaternion.setFromRotationMatrix(m1.makeBasis(nr, dv, ax.crossVectors(nr, dv)));
  };
  // what the hands hold: rod and crank knob on deck, barrel and pistol grip under water (the index finger lies on the trigger)
  const GRIPS = { rod: { r: 0.0172 }, crank: { r: 0.014, tilt: 16 }, butt: { r: 0.0188 }, barrel: { r: 0.018, tilt: 8 }, trigger: { r: 0.0195, tilt: 4, open: { 0: [22, 42, 26] }, thumb: { along: 0.002, round: 30 } } };
  DB.Rig = { Arm, armMaterials, solve, side, GRIPS };
})();
