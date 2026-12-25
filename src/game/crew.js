// Project Deep Blue — the skipper: a skinned, animated character (assets/chars.js). She is the player: unseen in first person
// (the camera is her eyes), seen with her hands on the rod in the third-person view, and at the wheel — hands on the rim —
// when the boat is under way. On the title screen she dances on the cabin top.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M;
  const V3 = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion();
  const S = V3(), E0 = V3(), H0 = V3(), E = V3(), dT = V3(), P = V3(), a0 = V3(), a1 = V3(), tg = V3(), tU = V3(), tB = V3(), tX = V3(), tP = V3(), q = Q(), pq = Q(), dq = Q(), UP = V3(0, 1, 0);
  // boat-local posts. yaw: 0 faces aft, PI faces the bow. deck = where the angler stands (under Boat.eyeLocal), turned to wherever she is looking
  const POST = { deck: { x: -0.3, z: 2.5, yaw: -0.3 }, helm: { x: 0.92, z: -0.33, yaw: Math.PI }, roof: { x: 0, y: 2.17, z: -2.85, yaw: Math.PI - 0.5 } };      // roof: on the cabin top, for the title screen

  // turn `bone` (in world space) so the direction `from` becomes `to`, blended by k
  function aim(bone, from, to, k) {
    q.setFromUnitVectors(from.normalize(), to.normalize());
    bone.parent.getWorldQuaternion(pq);
    dq.copy(pq).invert().multiply(q).multiply(pq).multiply(bone.quaternion);
    bone.quaternion.slerp(dq, k); bone.updateMatrixWorld(true);
  }
  // two-bone IK: put the hand on `target`, elbow toward `pole`
  function reach(arm, fore, hand, target, pole, k) {
    arm.getWorldPosition(S); fore.getWorldPosition(E0); hand.getWorldPosition(H0);
    const a = S.distanceTo(E0), b = E0.distanceTo(H0), d = M.clamp(dT.subVectors(target, S).length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
    dT.normalize();
    const x = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(Math.max(a * a - x * x, 0));
    P.copy(pole).addScaledVector(dT, -pole.dot(dT)).normalize();
    E.copy(S).addScaledVector(dT, x).addScaledVector(P, h);
    aim(arm, a0.subVectors(E0, S), a1.subVectors(E, S), k);
    fore.getWorldPosition(E0); hand.getWorldPosition(H0);
    aim(fore, a0.subVectors(H0, E0), a1.copy(S).addScaledVector(dT, d).sub(E0), k);
  }

  // ---- hands. After the arm has been placed, the hand itself is turned so the pole lies across the palm, and the fingers are closed on it.
  const f0 = V3(), l0 = V3(), n0 = V3(), f1 = V3(), l1 = V3(), n1 = V3(), W0 = V3(), mA = new T.Matrix4(), mB = new T.Matrix4(), qA = Q(), qB = Q();
  const turn = (bone, axis, ang, k) => { q.setFromAxisAngle(axis, ang * k); bone.parent.getWorldQuaternion(pq); bone.quaternion.premultiply(dq.copy(pq).invert().multiply(q).multiply(pq)); };
  // thumb: unit vector along the pole, the way the thumb points; back: unit vector from the grip toward the forearm (perpendicular to thumb)
  function palmTo(b, S_, thumb, back, k) {
    const hand = b[S_ + 'Hand']; hand.getWorldPosition(W0);
    f0.copy(b[S_ + 'HandMiddle1'].getWorldPosition(f0)).sub(W0).normalize();
    b[S_ + 'HandPinky1'].getWorldPosition(l0).sub(b[S_ + 'HandIndex1'].getWorldPosition(n0)); l0.addScaledVector(f0, -l0.dot(f0)).normalize(); n0.crossVectors(f0, l0);
    f1.copy(back).negate(); l1.copy(thumb).negate(); n1.crossVectors(f1, l1);
    qA.setFromRotationMatrix(mA.makeBasis(f0, l0, n0)); qB.setFromRotationMatrix(mB.makeBasis(f1, l1, n1));
    q.copy(qB).multiply(qA.invert()); hand.parent.getWorldQuaternion(pq); dq.copy(pq).invert().multiply(q).multiply(pq).multiply(hand.quaternion); hand.quaternion.slerp(dq, k); hand.updateMatrixWorld(true);
  }
  // close the fingers. Bones we turned are put back first: the mixer leaves a bone alone while its clip holds it still, so turns would pile up
  const CURL = [0.95, 1.15, 0.7], held = new Map();
  function release() { for (const [bone, h] of held) if (bone.quaternion.equals(h.set)) bone.quaternion.copy(h.rest); held.clear(); }
  // with a pole { c, a, r, out } (grip point, direction toward the thumb, radius, unit vector from the pole to the back of the hand) each joint bends until its bone meets it, and the thumb comes over the far side
  const FMAX = [1.5, 1.8, 1.25], jp = [V3(), V3(), V3(), V3()], r0 = V3(), r1 = V3();
  const toPole = (p, o) => { r0.copy(p).sub(o.c); return r0.addScaledVector(o.a, -r0.dot(o.a)).length(); };
  function joints(b, S_, F) {      // knuckle … fingertip, in the world; the tip is extrapolated where the skeleton stops at the last joint
    for (let j = 0; j < 3; j++) b[S_ + 'Hand' + F + (j + 1)].getWorldPosition(jp[j]);
    const t = b[S_ + 'Hand' + F + '4']; if (t) t.getWorldPosition(jp[3]); else jp[3].copy(jp[2]).sub(jp[1]).multiplyScalar(0.85).add(jp[2]);
  }
  function wrap(b, S_, k, o) {
    for (const F of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) {
      const B = [1, 2, 3].map((j) => b[S_ + 'Hand' + F + j]); if (!B[2]) continue;
      const rest = B.map((x) => x.quaternion.clone());
      if (F === 'Thumb') {
        for (let it = 0; it < 2; it++) for (let j = 0; j < 3; j++) {
          joints(b, S_, F); f0.copy(o.c).addScaledVector(o.out, -(o.r + 0.009)).addScaledVector(o.a, 0.03).sub(jp[j]).normalize(); n0.copy(jp[3]).sub(jp[j]).normalize();
          const g = Math.min(Math.acos(M.clamp(f0.dot(n0), -1, 1)), 0.45); r1.crossVectors(n0, f0); if (r1.lengthSq() > 1e-6) { turn(B[j], r1.normalize(), g, k); B[j].updateMatrixWorld(true); }
        }
      } else for (let j = 0; j < 3; j++) {
        joints(b, S_, F); f0.copy(jp[j + 1]).sub(jp[j]); let g = 0;
        for (; g < FMAX[j]; g += 0.06) { n0.copy(f0).applyAxisAngle(l1, g); if (Math.min(toPole(f1.copy(jp[j]).addScaledVector(n0, 0.6), o), toPole(f1.copy(jp[j]).add(n0), o)) < o.r + 0.0085) break; }
        turn(B[j], l1, g, k); B[j].updateMatrixWorld(true);
      }
      B.forEach((x, j) => held.set(x, { rest: rest[j], set: x.quaternion.clone() }));
    }
  }
  function grip(b, S_, k, pole) {
    const right = S_ === 'Right', hand = b[S_ + 'Hand']; hand.updateMatrixWorld(true);
    b[S_ + 'HandPinky1'].getWorldPosition(l1).sub(b[S_ + 'HandIndex1'].getWorldPosition(f1)).normalize(); if (right) l1.negate();
    if (pole) return wrap(b, S_, k, pole);
    for (const F of ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']) for (let j = 0; j < 3; j++) {
      const bone = b[S_ + 'Hand' + F + (j + 1)]; if (!bone) continue;
      const h = { rest: bone.quaternion.clone(), set: null };
      if (F === 'Thumb') turn(bone, l1, j ? 0.35 : 0.15, k); else turn(bone, l1, CURL[j], k);
      bone.updateMatrixWorld(true); h.set = bone.quaternion.clone(); held.set(bone, h);
    }
  }

  // turn a bone about an axis of the world, remembered like the fingers so the mixer finds it as it left it
  function lean(bone, axis, ang) { const rest = bone.quaternion.clone(); turn(bone, axis, ang, 1); bone.updateMatrixWorld(true); held.set(bone, { rest, set: bone.quaternion.clone() }); }
  const hold = { c: V3(), a: V3(), r: 0, out: V3() };
  // she comes with one flat photo texture; what it shows is told apart here so that knit, leather and skin catch the light differently.
  // The folds and seams in the photo also stand out in relief, and the knit shows its ribs up close. Colours stay as they are.
  function wear(m) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', `float gCloth, gShoe;
          float fold(vec2 p){ vec3 c = texture2D(map, p).rgb; return c.g + c.b * 0.6; }
          float hsh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
          float nse(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + 1.0), f.x), f.y); }
          float knit(vec2 p, float near){ return (sin(p.x * 5200.0) * 0.6 + sin(p.y * 5200.0 + step(0.0, sin(p.x * 5200.0)) * 3.14) * 0.4) * near * 0.012 + (nse(vec2(p.x * 9.0 + p.y * 14.0, p.y * 46.0 - p.x * 12.0)) + 0.5 * nse(vec2(p.x * 24.0, p.y * 95.0))) * 0.05; }
          void main() {`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 c = diffuseColor.rgb; gCloth = smoothstep(0.02, 0.10, c.b - max(c.r, c.g * 0.75)); vec2 p = vMapUv;
            gShoe = step(0.295, p.x) * step(p.x, 0.625) * step(p.y, 0.375) * smoothstep(0.62, 0.74, c.g / max(c.r, 0.01));
            float near = 1.0 - smoothstep(0.0002, 0.0007, fwidth(p.x) + fwidth(p.y)); diffuseColor.rgb *= 1.0 + gCloth * (knit(p, near) * 5.0 - 0.18); }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(0.62, 0.92, gCloth), 0.30, gShoe);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 p = vMapUv, dx = dFdx(p), dy = dFdy(p); float near = 1.0 - smoothstep(0.0002, 0.0007, fwidth(p.x) + fwidth(p.y)), k = mix(0.006, 0.030, gCloth) + 0.02 * gShoe, h = fold(p) + gCloth * knit(p, near);
            float hx = (fold(p + dx) + gCloth * knit(p + dx, near) - h) * k, hy = (fold(p + dy) + gCloth * knit(p + dy, near) - h) * k;
            vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); det *= float(gl_FrontFacing) * 2.0 - 1.0;
            normal = normalize(abs(det) * normal - clamp(vec3(sign(det) * (hx * r1 + hy * r2)), -0.6 * abs(det), 0.6 * abs(det))); }`)
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * gCloth * 0.35 * pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0) * (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse);      // fibres at the edge\n#include <opaque_fragment>');
    };
    m.needsUpdate = true;
  }
  const Crew = (DB.Crew = {
    ch: null, post: 'deck', k: 0, cheerT: 0, look: 0, w: { idle: 1, walk: 0, dance: 0 },

    init() {
      const ch = (this.ch = DB.Assets.character('crew')); if (!ch) return;
      ch.group.position.set(POST.deck.x, 0, POST.deck.z); ch.group.rotation.y = POST.deck.yaw;
      DB.Boat.group.add(ch.group);
      for (const k of ['idle', 'walk', 'dance']) { ch.actions[k].play(); ch.actions[k].setEffectiveWeight(this.w[k]); }
      this.b = ch.bones; ch.group.traverse((o) => { if (o.isSkinnedMesh) wear(o.material); });
    },
    setPost(p) { this.post = p; },
    cheer(sec = 5) { this.cheerT = Math.max(this.cheerT, sec); },

    // the rod is worked with the whole upper body: wound up over the right shoulder, thrown through, rocked back against a fish, a small roll with every turn of the crank
    torso(dt, rk) {
      const F = DB.Fishing, o = this.tw || (this.tw = { yaw: 0, bow: 0, side: 0, sh: 0 }), s = F.state, b = this.b, cast = s === 'cast' ? F.castT : 9;
      let yaw = 0, bow = 0.03, side = 0, sh = 0;      // yaw + to her left, bow + forward, side + to her right, sh: the right shoulder forward
      if (s === 'charge') { const p = Math.min(F.power, 1.1); yaw = -0.5 * p; bow = -0.16 * p; side = 0.08 * p; sh = -0.22 * p; }
      else if (cast < 0.9) { const p = 1 - M.smooth(0.3, 0.9, cast); yaw = 0.34 * p; bow = 0.24 * p; sh = 0.26 * p; }
      else if (s === 'fight' || s === 'landing') { bow = 0.1 - 0.3 * M.sat(F.pitch * 0.9 + 0.35); yaw = -0.12 - F.yaw * 0.25; side = -F.yaw * 0.12; }
      if (F.turning) { const c = F.crank; sh += Math.sin(c) * 0.07; yaw += Math.sin(c) * 0.035; bow += Math.cos(c) * 0.018; side += 0.03; }
      const r = cast < 0.3 ? 22 : 8; o.yaw = M.damp(o.yaw, yaw * rk, r, dt); o.bow = M.damp(o.bow, bow * rk, r, dt); o.side = M.damp(o.side, side * rk, r, dt); o.sh = M.damp(o.sh, sh * rk, r, dt);
      if (rk < 0.01 && Math.abs(o.yaw) + Math.abs(o.bow) + Math.abs(o.sh) < 0.004) return;
      this.ch.group.getWorldQuaternion(q); tU.copy(UP).applyQuaternion(q); tX.set(1, 0, 0).applyQuaternion(q); tB.set(0, 0, 1).applyQuaternion(q);      // up, her left, her front
      for (const [n, k] of [['Spine', 0.3], ['Spine1', 0.35], ['Spine2', 0.35]]) if (b[n]) { lean(b[n], tU, o.yaw * k); turn(b[n], tX, o.bow * k, 1); b[n].updateMatrixWorld(true); turn(b[n], tB, o.side * k, 1); b[n].updateMatrixWorld(true); held.get(b[n]).set.copy(b[n].quaternion); }
      lean(b.RightShoulder, tU, o.sh); lean(b.LeftShoulder, tU, o.sh * 0.5);
      lean(b.Neck, tU, -o.yaw * 0.8); turn(b.Neck, tX, -o.bow * 0.7, 1); b.Neck.updateMatrixWorld(true); held.get(b.Neck).set.copy(b.Neck.quaternion);      // her eyes stay on the water
    },

    // party: dance regardless (title screen). st: { show, yaw / pitch (of the view, boat-local), rod (0..1: hands on the fishing rod) }
    update(dt, camera, party, st) {
      const ch = this.ch; if (!ch) return;
      ch.group.visible = party || st.show;
      if (!ch.group.visible || dt <= 0) return;
      const B = DB.Boat, b = this.b, target = this.post === 'helm' ? 1 : 0, moving = Math.abs(target - this.k) > 0.02;
      this.k = M.clamp(this.k + Math.sign(target - this.k) * dt / 1.1, 0, 1);
      const e = this.k * this.k * (3 - 2 * this.k), A = POST.deck, H = POST.helm;
      A.yaw = M.dampAngle(A.yaw, st.yaw + Math.PI, 10, dt);      // she faces where the view faces
      const lean = (0.15 + 0.3 * Math.max(st.pitch, 0)) * st.rod;      // with the rod in her hands she stands a little forward of the eye point (more when the rod is held high), so both grips are within reach
      ch.group.position.set(M.lerp(A.x - Math.sin(st.yaw) * lean, H.x, e), 0, M.lerp(A.z - Math.cos(st.yaw) * lean, H.z, e));
      ch.group.rotation.y = moving ? M.lerp(A.yaw, H.yaw, e) : target ? H.yaw : A.yaw;
      if (party) { ch.group.position.set(POST.roof.x, POST.roof.y, POST.roof.z); ch.group.rotation.y = POST.roof.yaw; }      // dancing on the cabin top while the title is up
      // blend the three clips
      this.cheerT = Math.max(this.cheerT - dt, 0);
      const dance = !moving && !target && (party || this.cheerT > 0) ? 1 : 0, want = { walk: moving ? 1 : 0, dance, idle: moving || dance ? 0 : 1 };
      for (const k in want) { this.w[k] = M.damp(this.w[k], want[k], 7, dt); ch.actions[k].setEffectiveWeight(this.w[k]); }
      release();
      ch.mixer.update(dt);
      ch.group.updateMatrixWorld(true);
      // at the helm: hands on the wheel, which turns with the rudder
      const hk = M.sat((this.k - 0.75) * 4);
      if (hk > 0 && B.wheel) {
        const turn = M.clamp(B.wheel.rotation.z * 0.3, -0.5, 0.5);
        for (const [side, arm, fore, hand] of [[1, b.RightArm, b.RightForeArm, b.RightHand], [-1, b.LeftArm, b.LeftForeArm, b.LeftHand]]) {      // facing the bow, her right hand is to starboard (+x)
          const ang = side * 1.05 + turn;      // ten-to-two on the rim
          B.wheel.localToWorld(tg.set(Math.sin(ang) * 0.185, Math.cos(ang) * 0.185, 0.035));
          P.set(side * 0.9, -1, 0.25).transformDirection(B.group.matrixWorld);
          reach(arm, fore, hand, tg, a0.copy(P), hk);
          grip(b, side > 0 ? 'Right' : 'Left', hk);
        }
      }
      // fishing, seen from outside: both hands on the rod (left on the fore grip, right on the crank or, to cast, the butt), elbows down and out
      const rk = (1 - M.sat(this.k * 4)) * st.rod;
      this.torso(dt, rk);
      if (rk > 0.01) {
        const F = DB.Fishing;
        for (const [side, arm, fore, hand, which] of [[1, b.RightArm, b.RightForeArm, b.RightHand, 1], [-1, b.LeftArm, b.LeftForeArm, b.LeftHand, 0]]) {
          F.gripWorld(which, tg);
          P.set(side * 0.7, -1, -0.35).applyQuaternion(ch.group.getWorldQuaternion(q));
          // the wrist goes behind the pole, not on it: back along the forearm and out by the thickness of the palm
          const th = F.gripAxis(which, tU), Rg = F.gripRadius(which); arm.getWorldPosition(tB); tB.y -= 0.34; tB.sub(tg); tB.addScaledVector(th, -tB.dot(th)).normalize();
          tX.crossVectors(th, tB); if (side < 0) tX.negate();
          reach(arm, fore, hand, tP.copy(tg).addScaledVector(tX, Rg + 0.018).addScaledVector(tB, 0.078), a0.copy(P), rk);
          palmTo(b, side > 0 ? 'Right' : 'Left', th, tB, rk); hold.c.copy(tg); hold.a.copy(th); hold.r = Rg; hold.out.copy(tX); grip(b, side > 0 ? 'Right' : 'Left', rk, hold);
        }
      }
      // into the turn when driving
      let want2 = 0;
      if (target) want2 = B.rudder * 0.45;
      this.look = M.damp(this.look, want2, 3, dt);
      if (Math.abs(this.look) > 0.01) for (const [bone, part] of [[b.Neck, 0.4], [b.Head, 0.6]]) {
        a0.copy(UP).transformDirection(B.group.matrixWorld);
        q.setFromAxisAngle(a0, this.look * part); bone.parent.getWorldQuaternion(pq);
        bone.quaternion.premultiply(dq.copy(pq).invert().multiply(q).multiply(pq)); bone.updateMatrixWorld(true);
      }
    },
  });
})();
